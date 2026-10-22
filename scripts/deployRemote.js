import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const hostAlgorithms = {
  'ssh-ed25519': 'ssh-ed25519',
  'ecdsa-sha2-nistp256': 'ecdsa-sha2-nistp256',
  'ecdsa-sha2-nistp384': 'ecdsa-sha2-nistp384',
  'ecdsa-sha2-nistp521': 'ecdsa-sha2-nistp521',
  'ssh-rsa': 'rsa-sha2-512,rsa-sha2-256'
};

export function hostFingerprint(key) {
  return `SHA256:${createHash('sha256').update(Buffer.from(key, 'base64')).digest('base64').replace(/=+$/, '')}`;
}

export function selectHostKey(scan, expectedFingerprint) {
  const expected = expectedFingerprint.trim();
  if (!/^SHA256:[A-Za-z0-9+/]{43}$/.test(expected)) {
    throw new Error('EC2_HOST_FINGERPRINT must contain only SHA256:... (no key size, comment or key type).');
  }
  const observed = [];
  for (const line of scan.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [, type, key] = line.trim().split(/\s+/);
    if (!hostAlgorithms[type] || !key) continue;
    const fingerprint = hostFingerprint(key);
    observed.push(`${type}: ${fingerprint}`);
    if (fingerprint === expected) return { type, key, algorithms: hostAlgorithms[type] };
  }
  if (!observed.length) throw new Error('No SSH host keys received. Check EC2_HOST, port 22 and runner access.');
  throw new Error(
    'No server key matches EC2_HOST_FINGERPRINT. Check EC2_HOST and the fingerprint from the trusted new instance. ' +
    'Also check whether a GitHub Environment secret overrides the repository secret.\n' +
    'Observed public fingerprints (verify on the instance before trusting):\n' + observed.join('\n')
  );
}

export function shellQuote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

export function deployRemote(env = process.env, run = spawnSync) {
  for (const name of ['EC2_HOST', 'EC2_USER', 'EC2_SSH_KEY', 'EC2_HOST_FINGERPRINT', 'ENV_FILE', 'DEPLOY_REPOSITORY', 'DEPLOY_SHA']) {
    if (!env[name]?.trim()) throw new Error(`${name} is missing.`);
  }
  const host = env.EC2_HOST.trim();
  const user = env.EC2_USER.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(host)) throw new Error('EC2_HOST must be a single hostname or IPv4 address.');
  if (!/^[a-z_][a-z0-9_-]*$/.test(user)) throw new Error('EC2_USER must be the Ubuntu login user, normally ubuntu.');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(env.DEPLOY_REPOSITORY)) throw new Error('Invalid repository name.');
  if (!/^[a-f0-9]{40}$/.test(env.DEPLOY_SHA)) throw new Error('Invalid deployment commit SHA.');

  // Scanned keys are untrusted until one matches the fingerprint saved from the instance.
  const scan = run('ssh-keyscan', ['-T', '10', '-p', '22', '-t', 'ed25519,ecdsa,rsa', host], { encoding: 'utf8', timeout: 30000 });
  if (scan.error) throw new Error(`Could not scan SSH host keys: ${scan.error.message}`);
  const verified = selectHostKey(scan.stdout || '', env.EC2_HOST_FINGERPRINT);

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'school-fee-ssh-'));
  try {
    const keyFile = path.join(directory, 'identity');
    const knownHosts = path.join(directory, 'known_hosts');
    fs.writeFileSync(keyFile, env.EC2_SSH_KEY.replaceAll('\r', '').trim() + '\n', { mode: 0o600 });
    fs.writeFileSync(knownHosts, `${host} ${verified.type} ${verified.key}\n`, { mode: 0o600 });

    const variables = {
      ENV_FILE: env.ENV_FILE,
      BACKEND_DOMAIN: env.BACKEND_DOMAIN || 'backend.aksharapublicschool.net',
      DEPLOY_REPOSITORY: env.DEPLOY_REPOSITORY,
      DEPLOY_SHA: env.DEPLOY_SHA
    };
    // Secrets travel through encrypted stdin, never command-line arguments or logs.
    const remoteScript = Object.entries(variables).map(([name, value]) => `export ${name}=${shellQuote(value)}`).join('\n') + `
set -eu
APP_DIR="$HOME/school-fee-backend"
command -v git >/dev/null || { echo 'Complete the Ubuntu setup guide first'; exit 1; }
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "git@github.com:$DEPLOY_REPOSITORY.git" "$APP_DIR"
fi
cd "$APP_DIR"
git fetch origin main
git checkout --detach "$DEPLOY_SHA"
umask 077
printf '%s\\n' "$ENV_FILE" | tr -d '\\r' > .env.production
bash scripts/deploy.sh
`;
    console.log(`Host fingerprint verified; connecting with ${verified.type}.`);
    const result = run('ssh', [
      '-F', '/dev/null', '-T', '-p', '22', '-i', keyFile,
      '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
      '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${knownHosts}`,
      '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no',
      '-o', `HostKeyAlgorithms=${verified.algorithms}`,
      '-o', 'ConnectTimeout=30', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=4',
      `${user}@${host}`, 'bash', '-se'
    ], { input: remoteScript, stdio: ['pipe', 'inherit', 'inherit'], timeout: 18 * 60 * 1000 });
    if (result.error) throw new Error(`SSH deployment failed: ${result.error.message}`);
    if (result.status !== 0) throw new Error(`SSH deployment failed (exit ${result.status}). See SSH/server output above.`);
  } finally {
    if (path.dirname(path.resolve(directory)) !== path.resolve(os.tmpdir()) || !path.basename(directory).startsWith('school-fee-ssh-')) {
      throw new Error('Refusing to clean an unexpected temporary directory.');
    }
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    deployRemote();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
