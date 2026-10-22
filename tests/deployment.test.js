import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const validator = path.join(root, 'scripts/validateDeploymentEnv.js');
const validEnv = {
  NODE_ENV: 'production', PORT: '5000',
  MONGODB_URI: 'mongodb+srv://test:password@cluster.example/school',
  JWT_ACCESS_SECRET: 'a'.repeat(64), JWT_REFRESH_SECRET: 'b'.repeat(64),
  CORS_ORIGIN: 'https://school.example,https://www.school.example',
  COOKIE_SECURE: 'true', COOKIE_SAME_SITE: 'lax'
};

test('production environment accepts Docker env-file values', () => {
  const result = spawnSync(process.execPath, [validator], { env: { ...process.env, ...validEnv }, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

for (const [name, overrides, message] of [
  ['port mismatch', { PORT: '8080' }, 'PORT must be 5000'],
  ['template URI', { MONGODB_URI: 'mongodb+srv://DB_USER:DB_PASSWORD@YOUR_CLUSTER/school' }, 'real production value'],
  ['quoted secrets', { JWT_ACCESS_SECRET: '"' + 'a'.repeat(64) + '"' }, 'surrounding quotes'],
  ['identical secrets', { JWT_REFRESH_SECRET: validEnv.JWT_ACCESS_SECRET }, 'must be different'],
  ['invalid origin', { CORS_ORIGIN: 'https://school.example/' }, 'without paths'],
  ['insecure cross-site cookie', { COOKIE_SAME_SITE: 'none', COOKIE_SECURE: 'false' }, 'requires COOKIE_SECURE=true']
]) {
  test(`rejects ${name} without exposing secrets`, () => {
    const result = spawnSync(process.execPath, [validator], { env: { ...process.env, ...validEnv, ...overrides }, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(message), result.stderr);
    assert.ok(!result.stderr.includes(validEnv.JWT_ACCESS_SECRET));
  });
}

const bash = process.env.BASH_PATH || (process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash');
const bashAvailable = spawnSync(bash, ['--version']).status === 0;

// Export mocks to the child Bash, so no Docker, sudo or network operations run.
const harness = String.raw`
sudo() {
  case "$1" in
    docker) shift; docker "$@" ;;
    systemctl|nginx|test) return 0 ;;
    *) echo "Unexpected sudo command: $*" >&2; return 1 ;;
  esac
}
docker() {
  printf '%s\n' "$*" >> "$MOCK_LOG"
  case "$1" in
    build) [[ "$MOCK_FAILURE" != build ]] ;;
    run)
      if [[ "$2" == --rm ]]; then
        [[ "$MOCK_FAILURE" != validation ]]
      else
        [[ "$MOCK_FAILURE" != run ]] || return 1
        touch "$MOCK_STATE/school-fee-backend"
      fi ;;
    container) [[ -f "$MOCK_STATE/$3" ]] ;;
    rename) mv "$MOCK_STATE/$2" "$MOCK_STATE/$3" ;;
    rm) local target; for target in "$@"; do :; done; rm -f "$MOCK_STATE/$target" ;;
    stop|start) return 0 ;;
    *) return 1 ;;
  esac
}
curl() { [[ "$MOCK_FAILURE" != health ]]; }
nginx() { return 0; }
sleep() { return 0; }
export -f sudo docker curl nginx sleep
bash scripts/deploy.sh
`;

for (const failure of ['', 'build', 'validation', 'run', 'health']) {
  test(`deployment ${failure ? `handles ${failure} failure` : 'succeeds and preserves uploads/TLS'}`, { skip: !bashAvailable }, () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'school-fee-deploy-test-'));
    try {
      fs.mkdirSync(path.join(directory, 'scripts'));
      fs.mkdirSync(path.join(directory, 'state'));
      fs.copyFileSync(path.join(root, 'scripts/deploy.sh'), path.join(directory, 'scripts/deploy.sh'));
      fs.writeFileSync(path.join(directory, '.env.production'), 'PORT=5000\n');
      fs.writeFileSync(path.join(directory, 'state/school-fee-backend'), 'old');
      // Git Bash needs POSIX paths for its filesystem utilities.
      const posix = (value) => value.replaceAll('\\', '/').replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`);
      const result = spawnSync(bash, ['--noprofile', '--norc', '-c', harness], {
        cwd: directory, encoding: 'utf8', timeout: 15000,
        env: { ...process.env, MOCK_FAILURE: failure, MOCK_LOG: posix(path.join(directory, 'commands.log')), MOCK_STATE: posix(path.join(directory, 'state')) }
      });
      const log = fs.readFileSync(path.join(directory, 'commands.log'), 'utf8');
      assert.equal(result.status, failure ? 1 : 0, result.stderr + result.stdout);
      if (['build', 'validation'].includes(failure)) {
        assert.ok(!log.includes('stop school-fee-backend'));
      } else if (failure) {
        assert.ok(log.includes('rename school-fee-backend-previous school-fee-backend'));
        assert.ok(log.includes('start school-fee-backend'));
      } else {
        assert.ok(log.includes('127.0.0.1:5000:5000'));
        assert.ok(log.includes('target=/app/public/uploads'));
        assert.ok(log.includes('rm school-fee-backend-previous'));
      }
    } finally {
      // This directory was created by this test, under the OS temporary folder.
      assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
      assert.ok(path.basename(directory).startsWith('school-fee-deploy-test-'));
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
}
