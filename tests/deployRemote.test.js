import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { deployRemote, hostFingerprint, selectHostKey, shellQuote } from '../scripts/deployRemote.js';

const keys = ['ssh-rsa', 'ecdsa-sha2-nistp256', 'ssh-ed25519'].map((type) => ({
  type, key: Buffer.from(`fixture-for-${type}`).toString('base64')
}));
const scan = '# server banner\n' + keys.map(({ type, key }) => `192.0.2.1 ${type} ${key}`).join('\n');
const environment = {
  EC2_HOST: '192.0.2.1', EC2_USER: 'ubuntu', EC2_SSH_KEY: 'TEST-PRIVATE-KEY',
  EC2_HOST_FINGERPRINT: hostFingerprint(keys[2].key),
  ENV_FILE: "PORT=5000\nSECRET=quote'and$dollar\n", DEPLOY_REPOSITORY: 'example/backend',
  DEPLOY_SHA: 'a'.repeat(40)
};

for (const candidate of keys) {
  test(`selects pinned ${candidate.type} regardless of server ordering`, () => {
    const selected = selectHostKey(scan, '  ' + hostFingerprint(candidate.key) + '\n');
    assert.equal(selected.type, candidate.type);
    assert.equal(selected.key, candidate.key);
    assert.equal(selected.algorithms, candidate.type === 'ssh-rsa' ? 'rsa-sha2-512,rsa-sha2-256' : candidate.type);
  });
}

test('mismatch reports observed public keys without accepting any', () => {
  assert.throws(() => selectHostKey(scan, hostFingerprint(Buffer.from('wrong').toString('base64'))), /No server key matches/);
});
test('empty scan distinguishes network/keyscan failure', () => {
  assert.throws(() => selectHostKey('', environment.EC2_HOST_FINGERPRINT), /No SSH host keys received/);
});
test('rejects full fingerprint output pasted as a secret', () => {
  assert.throws(() => selectHostKey(scan, '256 ' + environment.EC2_HOST_FINGERPRINT + ' (ED25519)'), /must contain only/);
});
test('shell quoting preserves apostrophes, dollars and newlines', () => {
  assert.equal(shellQuote("one'two\n$three"), "'one'\\''two\n$three'");
});

test('verified connection pins algorithm and transfers env only over stdin', () => {
  let temporaryDirectory;
  const commands = [];
  deployRemote(environment, (command, args, options) => {
    commands.push(command);
    if (command === 'ssh-keyscan') return { status: 0, stdout: scan };
    assert.equal(command, 'ssh');
    assert.ok(args.includes('HostKeyAlgorithms=ssh-ed25519'));
    assert.ok(args.includes('StrictHostKeyChecking=yes'));
    assert.ok(!args.join(' ').includes(environment.ENV_FILE));
    assert.ok(!args.join(' ').includes(environment.EC2_SSH_KEY));
    const keyFile = args[args.indexOf('-i') + 1];
    temporaryDirectory = path.dirname(keyFile);
    assert.equal(fs.readFileSync(keyFile, 'utf8'), environment.EC2_SSH_KEY + '\n');
    const knownHosts = fs.readFileSync(path.join(temporaryDirectory, 'known_hosts'), 'utf8');
    assert.equal(knownHosts, `192.0.2.1 ssh-ed25519 ${keys[2].key}\n`);
    assert.ok(options.input.includes('export ENV_FILE=' + shellQuote(environment.ENV_FILE)));
    assert.ok(options.input.includes('bash scripts/deploy.sh'));
    assert.ok(options.input.includes("printf '%s\\n'"));
    return { status: 0 };
  });
  assert.deepEqual(commands, ['ssh-keyscan', 'ssh']);
  assert.ok(!fs.existsSync(temporaryDirectory));
});

test('fingerprint mismatch never authenticates or transmits secrets', () => {
  const commands = [];
  assert.throws(() => deployRemote({ ...environment, EC2_HOST_FINGERPRINT: hostFingerprint(Buffer.from('wrong').toString('base64')) }, (command) => {
    commands.push(command);
    return { stdout: scan };
  }), /No server key matches/);
  assert.deepEqual(commands, ['ssh-keyscan']);
});

test('SSH failure fails deployment and cleans private key', () => {
  let temporaryDirectory;
  assert.throws(() => deployRemote(environment, (command, args) => {
    if (command === 'ssh-keyscan') return { stdout: scan };
    temporaryDirectory = path.dirname(args[args.indexOf('-i') + 1]);
    return { status: 255 };
  }), /exit 255/);
  assert.ok(!fs.existsSync(temporaryDirectory));
});

test('missing fingerprint fails before making network calls', () => {
  assert.throws(() => deployRemote({ ...environment, EC2_HOST_FINGERPRINT: '' }, () => assert.fail('Unexpected network call')), /EC2_HOST_FINGERPRINT is missing/);
});
