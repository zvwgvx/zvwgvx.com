import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { acquireLock, captureInputs, createSnapshot, removeSnapshot, SerialPublisher, DebounceState, parseArguments, sanitizedEnvironment, trustedConfig, redact } from '../dev-publish.mjs';

async function fixture(t) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-watcher-test-')));
  t.after(async () => {
    const resolved = await fs.realpath(root);
    assert.equal(path.dirname(resolved), await fs.realpath(os.tmpdir()));
    assert.match(path.basename(resolved), /^portfolio-watcher-test-/);
    await fs.rm(resolved, { recursive: true, force: true });
  });
  await fs.mkdir(path.join(root, 'src'));
  await fs.mkdir(path.join(root, 'public'));
  await fs.mkdir(path.join(root, 'node_modules'));
  await fs.writeFile(path.join(root, 'src', 'index.astro'), '<h1>Portfolio</h1>');
  await fs.writeFile(path.join(root, 'public', 'robots.txt'), 'User-agent: *');
  await fs.writeFile(path.join(root, 'astro.config.mjs'), 'export default {};');
  await fs.writeFile(path.join(root, 'tsconfig.json'), '{}');
  await fs.writeFile(path.join(root, 'package.json'), '{"type":"module"}');
  await fs.writeFile(path.join(root, 'package-lock.json'), '{}');
  return root;
}

async function output(cwd) {
  await fs.mkdir(path.join(cwd, 'dist'), { recursive: true });
  await fs.writeFile(path.join(cwd, 'dist', 'index.html'), '<h1>Built</h1>');
}

test('fingerprint is deterministic and detects bytes, paths and deletions', async t => {
  const root = await fixture(t);
  const original = await captureInputs(root);
  assert.equal((await captureInputs(root)).fingerprint, original.fingerprint);
  await fs.writeFile(path.join(root, 'src', 'index.astro'), '<h1>Changed</h1>');
  const changed = await captureInputs(root);
  assert.notEqual(changed.fingerprint, original.fingerprint);
  await fs.rename(path.join(root, 'src', 'index.astro'), path.join(root, 'src', 'other.astro'));
  const renamed = await captureInputs(root);
  assert.notEqual(renamed.fingerprint, changed.fingerprint);
  await fs.unlink(path.join(root, 'src', 'other.astro'));
  assert.notEqual((await captureInputs(root)).fingerprint, renamed.fingerprint);
});

test('generated, hidden, secret and non-input files do not change fingerprint', async t => {
  const root = await fixture(t);
  const original = await captureInputs(root);
  for (const relative of ['dist/index.html', '.portfolio-dev/state.json', 'node_modules/test.js', 'src/.env', 'src/.env.production', 'src/api-token.txt', 'public/credentials.json', 'public/private.key', 'src/dist/generated.js', 'src/node_modules/generated.js', '.env', 'README.md', 'wrangler.toml']) {
    await fs.mkdir(path.dirname(path.join(root, relative)), { recursive: true });
    await fs.writeFile(path.join(root, relative), 'must not be copied');
  }
  assert.equal((await captureInputs(root)).fingerprint, original.fingerprint);
});

test('source symlinks are not read, including parent directories and root config', async t => {
  const root = await fixture(t);
  const outside = path.join(root, 'outside');
  await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, 'secret.txt'), 'outside');
  const original = await captureInputs(root);
  await fs.symlink(path.join(outside, 'secret.txt'), path.join(root, 'src', 'linked.txt'));
  await fs.symlink(outside, path.join(root, 'public', 'linked-directory'), 'dir');
  assert.equal((await captureInputs(root)).fingerprint, original.fingerprint);
  await fs.writeFile(path.join(outside, 'secret.txt'), 'changed outside');
  assert.equal((await captureInputs(root)).fingerprint, original.fingerprint);
  await fs.unlink(path.join(root, 'astro.config.mjs'));
  await fs.symlink(path.join(outside, 'secret.txt'), path.join(root, 'astro.config.mjs'));
  assert.ok(!(await captureInputs(root)).files.some(file => file.path === 'astro.config.mjs'));
});

test('snapshot preserves captured bytes and writes trusted configuration only', async t => {
  const root = await fixture(t);
  const captured = await captureInputs(root);
  await fs.writeFile(path.join(root, 'src', 'index.astro'), 'newer');
  const snapshot = await createSnapshot(root, captured);
  assert.equal(await fs.readFile(path.join(snapshot, 'src', 'index.astro'), 'utf8'), '<h1>Portfolio</h1>');
  assert.ok((await fs.lstat(path.join(snapshot, 'node_modules'))).isSymbolicLink());
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(snapshot, 'wrangler.json'), 'utf8')), trustedConfig());
  await assert.rejects(fs.access(path.join(snapshot, 'wrangler.toml')));
  await removeSnapshot(root, snapshot);
  await assert.rejects(fs.access(snapshot));
});

test('missing or symlinked required configuration fails before running a CLI', async t => {
  const root = await fixture(t);
  const stages = [];
  const publisher = new SerialPublisher(root, { log() {}, runner: async stage => stages.push(stage) });
  await fs.unlink(path.join(root, 'astro.config.mjs'));
  await assert.rejects(publisher.run(await captureInputs(root)), /Required source input astro.config.mjs/);
  await fs.symlink(path.join(root, 'tsconfig.json'), path.join(root, 'astro.config.mjs'));
  await assert.rejects(publisher.run(await captureInputs(root)), /Required source input astro.config.mjs/);
  assert.deepEqual(stages, []);
  assert.deepEqual(await fs.readdir(path.join(root, '.portfolio-dev', 'builds')), []);
});

test('cleanup refuses unrelated directories and symlinked build outputs', async t => {
  const root = await fixture(t);
  await assert.rejects(removeSnapshot(root, root), /Refusing cleanup/);
  const captured = await captureInputs(root);
  const snapshot = await createSnapshot(root, captured);
  await removeSnapshot(root, snapshot);
  await fs.symlink(path.join(root, 'src'), snapshot, 'dir');
  await assert.rejects(removeSnapshot(root, snapshot), /Refusing cleanup/);
  assert.equal(await fs.readFile(path.join(root, 'src', 'index.astro'), 'utf8'), '<h1>Portfolio</h1>');
});

test('state directory symlinks are refused', async t => {
  const root = await fixture(t);
  await fs.symlink(path.join(root, 'src'), path.join(root, '.portfolio-dev'), 'dir');
  await assert.rejects(createSnapshot(root, await captureInputs(root)), /regular directory/);
});

test('validation or build failure never calls deploy and removes snapshot', async t => {
  for (const failure of ['check', 'build']) {
    const root = await fixture(t);
    const stages = [];
    const publisher = new SerialPublisher(root, { log() {}, runner: async stage => {
      stages.push(stage);
      if (stage === failure) throw new Error('test failure');
    } });
    await assert.rejects(publisher.run(await captureInputs(root)), /test failure/);
    assert.ok(!stages.includes('deploy'));
    assert.deepEqual(await fs.readdir(path.join(root, '.portfolio-dev', 'builds')), []);
  }
});

test('source changes during build skip obsolete publication', async t => {
  const root = await fixture(t);
  const stages = [];
  const publisher = new SerialPublisher(root, { log() {}, runner: async (stage, cwd) => {
    stages.push(stage);
    if (stage === 'build') {
      await output(cwd);
      await fs.writeFile(path.join(root, 'src', 'index.astro'), 'changed while building');
    }
  } });
  assert.equal((await publisher.run(await captureInputs(root))).status, 'stale');
  assert.deepEqual(stages, ['check', 'build']);
});

test('dry run validates and builds, never deploys', async t => {
  const root = await fixture(t);
  const stages = [];
  const publisher = new SerialPublisher(root, { dryRun: true, log() {}, runner: async (stage, cwd) => {
    stages.push(stage);
    if (stage === 'build') await output(cwd);
  } });
  assert.equal((await publisher.run(await captureInputs(root))).status, 'dry-run');
  assert.deepEqual(stages, ['check', 'build']);
});

test('successful pipeline uses safe public receipt before deploy', async t => {
  const root = await fixture(t);
  const captured = await captureInputs(root);
  let receipt;
  const stages = [];
  const publisher = new SerialPublisher(root, { log() {}, runner: async (stage, cwd) => {
    stages.push(stage);
    if (stage === 'build') await output(cwd);
    if (stage === 'deploy') receipt = JSON.parse(await fs.readFile(path.join(cwd, 'dist', '.well-known', 'portfolio-build.json'), 'utf8'));
  } });
  assert.equal((await publisher.run(captured)).status, 'published');
  assert.deepEqual(stages, ['check', 'build', 'deploy']);
  assert.equal(receipt.fingerprint, captured.fingerprint);
  assert.equal(receipt.schemaVersion, 1);
  assert.ok(Number.isFinite(Date.parse(receipt.builtAt)));
  assert.deepEqual(Object.keys(receipt).sort(), ['builtAt', 'fingerprint', 'schemaVersion']);
  assert.ok(!JSON.stringify(receipt).includes(root));
});

test('all requested pipelines are serialized, including failures', async t => {
  const root = await fixture(t);
  let active = 0;
  let maximum = 0;
  let checks = 0;
  const order = [];
  const publisher = new SerialPublisher(root, { log() {}, runner: async (stage, cwd) => {
    active += 1;
    maximum = Math.max(maximum, active);
    try {
      order.push(stage);
      await new Promise(resolve => setTimeout(resolve, 5));
      if (stage === 'check' && ++checks === 1) throw new Error('first check failed');
      if (stage === 'build') await output(cwd);
    } finally {
      active -= 1;
    }
  } });
  const captured = await captureInputs(root);
  const results = await Promise.allSettled([publisher.run(captured), publisher.run(captured)]);
  assert.equal(results[0].status, 'rejected');
  assert.equal(results[1].status, 'fulfilled');
  assert.equal(maximum, 1);
  assert.deepEqual(order, ['check', 'check', 'build', 'deploy']);
});

test('change during deployment is picked up by next pipeline', async t => {
  const root = await fixture(t);
  let deploys = 0;
  const publisher = new SerialPublisher(root, { log() {}, runner: async (stage, cwd) => {
    if (stage === 'build') await output(cwd);
    if (stage === 'deploy' && ++deploys === 1) await fs.writeFile(path.join(root, 'src', 'index.astro'), 'next source');
  } });
  const first = await captureInputs(root);
  assert.equal((await publisher.run(first)).status, 'published');
  const next = await captureInputs(root);
  assert.notEqual(first.fingerprint, next.fingerprint);
  assert.equal((await publisher.run(next)).status, 'published');
  assert.equal(deploys, 2);
});

test('debounce suppresses repeated attempts until input changes', () => {
  const state = new DebounceState(2000);
  state.observe('one', 0);
  assert.equal(state.ready(1999), false);
  assert.equal(state.ready(2000), true);
  state.markAttempt();
  state.observe('one', 3000);
  assert.equal(state.ready(999999), false);
  state.observe('two', 4000);
  assert.equal(state.ready(5999), false);
  assert.equal(state.ready(6000), true);
});

test('live instance lock refuses duplicates and releases cleanly', async t => {
  const root = await fixture(t);
  const release = await acquireLock(root);
  await assert.rejects(acquireLock(root), /Another publisher is active/);
  await release();
  const secondRelease = await acquireLock(root);
  await secondRelease();
});

test('stale lock recovers only after absent PID verification', async t => {
  const root = await fixture(t);
  const release = await acquireLock(root);
  await release();
  const lock = path.join(root, '.portfolio-dev', 'publisher.lock');
  await fs.mkdir(lock);
  await fs.writeFile(path.join(lock, 'owner.json'), JSON.stringify({ pid: 2147483647, token: 'stale' }));
  const recoveredRelease = await acquireLock(root);
  const owner = JSON.parse(await fs.readFile(path.join(lock, 'owner.json'), 'utf8'));
  assert.equal(owner.pid, process.pid);
  assert.notEqual(owner.token, 'stale');
  await recoveredRelease();
});

test('incomplete lock fails closed rather than deleting unknown state', async t => {
  const root = await fixture(t);
  const release = await acquireLock(root);
  await release();
  await fs.mkdir(path.join(root, '.portfolio-dev', 'publisher.lock'));
  await assert.rejects(acquireLock(root));
  assert.ok((await fs.stat(path.join(root, '.portfolio-dev', 'publisher.lock'))).isDirectory());
});

test('environment strips runtime injection and build credentials', () => {
  const source = { HOME: '/safe-home', PATH: '/bin', NODE_OPTIONS: '--require malicious', NODE_PATH: '/unsafe', PUBLIC_SECRET: 'do not expose', CLOUDFLARE_API_TOKEN: 'secret-token', CLOUDFLARE_API_BASE_URL: 'https://unsafe', CLOUDFLARE_ACCOUNT_ID: 'wrong', WRANGLER_LOG: 'debug' };
  const build = sanitizedEnvironment(source);
  assert.equal(build.HOME, '/safe-home');
  assert.equal(build.NODE_OPTIONS, undefined);
  assert.equal(build.NODE_PATH, undefined);
  assert.equal(build.PUBLIC_SECRET, undefined);
  assert.equal(build.CLOUDFLARE_API_TOKEN, undefined);
  const deploy = sanitizedEnvironment(source, true);
  assert.equal(deploy.CLOUDFLARE_API_TOKEN, 'secret-token');
  assert.equal(deploy.CLOUDFLARE_API_BASE_URL, undefined);
  assert.equal(deploy.CLOUDFLARE_ACCOUNT_ID, trustedConfig().account_id);
  assert.equal(deploy.WRANGLER_LOG, undefined);
  assert.equal(redact('token=secret-token', source), 'token=[REDACTED]');
});

test('argument parser rejects ambiguous or unknown modes', () => {
  assert.deepEqual(parseArguments([]), { once: false, dryRun: false, help: false });
  assert.equal(parseArguments(['--once', '--dry-run']).once, true);
  assert.throws(() => parseArguments(['--once', '--watch']));
  assert.throws(() => parseArguments(['--unknown']));
});
