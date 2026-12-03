import { constants } from 'node:fs';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const INPUT_DIRECTORIES = ['src', 'public'];
export const INPUT_FILES = ['astro.config.mjs', 'tsconfig.json', 'package.json', 'package-lock.json'];
export const WORKER_NAME = 'zvwgvx-com';
export const ACCOUNT_ID = 'b797249254b1f97e9167341446d7b871';
const ignoredDirectories = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor']);
const secretName = /(?:^\.env(?:\.|$)|(?:^|[._-])(?:secrets?|credentials?|tokens?)(?:[._-]|$)|\.(?:pem|key|p12|pfx)$)/i;
const authNames = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_API_KEY', 'CLOUDFLARE_EMAIL', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_BASE_URL'];

function ignored(name) {
  return name.startsWith('.') || ignoredDirectories.has(name) || secretName.test(name);
}

async function inspect(file) {
  try {
    return await fs.lstat(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function assertDirectory(directory) {
  const info = await fs.lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('A required directory is not a regular directory.');
}

async function safeRead(root, relative) {
  const parts = relative.split('/');
  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    const info = await fs.lstat(current);
    if (info.isSymbolicLink()) throw new Error('Source changed to a symlink while scanning.');
  }
  if (await fs.realpath(current) !== current) throw new Error('Source path crosses a symlink.');
  const handle = await fs.open(current, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    if (!(await handle.stat()).isFile()) throw new Error('Source input is not a regular file.');
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

export async function captureInputs(directory) {
  const root = await fs.realpath(directory);
  const files = [];
  async function visit(relative) {
    const absolute = path.join(root, relative);
    const info = await inspect(absolute);
    if (!info || info.isSymbolicLink()) return;
    if (info.isDirectory()) {
      const entries = await fs.readdir(absolute);
      entries.sort();
      for (const name of entries) {
        if (!ignored(name)) await visit(`${relative}/${name}`);
      }
    } else if (info.isFile()) {
      files.push({ path: relative, bytes: await safeRead(root, relative) });
    }
  }
  for (const relative of [...INPUT_DIRECTORIES, ...INPUT_FILES]) await visit(relative);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(`${Buffer.byteLength(file.path)}:`);
    hash.update(file.path);
    hash.update(`:${file.bytes.length}:`);
    hash.update(file.bytes);
  }
  return { fingerprint: hash.digest('hex'), files };
}

export async function prepareState(directory) {
  const root = await fs.realpath(directory);
  const state = path.join(root, '.portfolio-dev');
  const builds = path.join(state, 'builds');
  await fs.mkdir(state, { recursive: true, mode: 0o700 });
  await assertDirectory(state);
  await fs.mkdir(builds, { recursive: true, mode: 0o700 });
  await assertDirectory(builds);
  if (await fs.realpath(builds) !== builds) throw new Error('Build directory crosses a symlink.');
  return { root, state, builds };
}

export function trustedConfig() {
  return {
    name: WORKER_NAME,
    account_id: ACCOUNT_ID,
    compatibility_date: '2026-10-20',
    workers_dev: true,
    assets: {
      directory: './dist',
      html_handling: 'auto-trailing-slash',
      not_found_handling: '404-page'
    }
  };
}

export async function createSnapshot(root, captured) {
  const { builds } = await prepareState(root);
  const snapshot = await fs.mkdtemp(path.join(builds, 'build-'));
  try {
    for (const required of ['package.json', 'astro.config.mjs', 'tsconfig.json']) {
      if (!captured.files.some(file => file.path === required)) throw new Error(`Required source input ${required} is missing or is not a regular file.`);
    }
    for (const file of captured.files) {
      const target = path.join(snapshot, file.path);
      if (!target.startsWith(`${snapshot}${path.sep}`)) throw new Error('Invalid snapshot input path.');
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, file.bytes, { flag: 'wx', mode: 0o600 });
    }
    const dependencies = path.join(root, 'node_modules');
    if (!(await fs.stat(dependencies)).isDirectory()) throw new Error('Install dependencies before starting the publisher.');
    await fs.symlink(dependencies, path.join(snapshot, 'node_modules'), 'dir');
    await fs.writeFile(path.join(snapshot, 'wrangler.json'), `${JSON.stringify(trustedConfig(), null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    return snapshot;
  } catch (error) {
    await removeSnapshot(root, snapshot);
    throw error;
  }
}

export async function removeSnapshot(root, snapshot) {
  const builds = path.join(await fs.realpath(root), '.portfolio-dev', 'builds');
  const resolved = path.resolve(snapshot);
  if (path.dirname(resolved) !== builds || !path.basename(resolved).startsWith('build-')) throw new Error('Refusing cleanup outside the build directory.');
  const info = await inspect(resolved);
  if (!info) return;
  if (!info.isDirectory() || info.isSymbolicLink() || await fs.realpath(resolved) !== resolved || await fs.realpath(builds) !== builds) throw new Error('Refusing cleanup through a symlink.');
  await fs.rm(resolved, { recursive: true, force: false });
}

function pidAbsent(pid) {
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    if (error.code === 'ESRCH') return true;
    return false;
  }
}

async function readOwner(lock) {
  const info = await inspect(lock);
  if (!info || !info.isDirectory() || info.isSymbolicLink()) throw new Error('Publisher lock needs manual review.');
  const raw = await safeRead(lock, 'owner.json');
  const owner = JSON.parse(raw.toString('utf8'));
  if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0 || typeof owner.token !== 'string') throw new Error('Publisher lock needs manual review.');
  return owner;
}

export async function acquireLock(root) {
  const { state } = await prepareState(root);
  const lock = path.join(state, 'publisher.lock');
  const recovery = path.join(state, 'publisher.recovery');
  const owner = { pid: process.pid, token: randomUUID(), startedAt: new Date().toISOString() };
  async function claim() {
    await fs.mkdir(lock, { mode: 0o700 });
    await fs.writeFile(path.join(lock, 'owner.json'), JSON.stringify(owner), { flag: 'wx', mode: 0o600 });
  }
  try {
    await claim();
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    try {
      await fs.mkdir(recovery, { mode: 0o700 });
    } catch {
      throw new Error('Another publisher or lock recovery is active.');
    }
    try {
      const previous = await readOwner(lock);
      if (!pidAbsent(previous.pid)) throw new Error('Another publisher is active; refusing to start a second instance.');
      const current = await readOwner(lock);
      if (current.token !== previous.token || current.pid !== previous.pid) throw new Error('Publisher lock changed during recovery.');
      const retired = path.join(state, `publisher.stale-${randomUUID()}`);
      await fs.rename(lock, retired);
      await fs.unlink(path.join(retired, 'owner.json'));
      await fs.rmdir(retired);
      await claim();
    } finally {
      await fs.rmdir(recovery);
    }
  }
  return async () => {
    const current = await readOwner(lock);
    if (current.pid !== owner.pid || current.token !== owner.token) throw new Error('Publisher lock ownership changed; refusing to remove it.');
    await fs.unlink(path.join(lock, 'owner.json'));
    await fs.rmdir(lock);
  };
}

export function sanitizedEnvironment(source = process.env, deploy = false) {
  const environment = {};
  for (const [key, value] of Object.entries(source)) {
    if (['PATH', 'HOME', 'USER', 'LOGNAME', 'TMPDIR', 'TMP', 'TEMP', 'LANG', 'TZ', 'SYSTEMROOT', 'SystemRoot', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME'].includes(key) || key.startsWith('LC_')) environment[key] = value;
  }
  if (deploy) {
    for (const key of authNames) if (source[key]) environment[key] = source[key];
    delete environment.CLOUDFLARE_API_BASE_URL;
    environment.CLOUDFLARE_ACCOUNT_ID = ACCOUNT_ID;
  }
  return { ...environment, CI: 'true', NO_COLOR: '1', FORCE_COLOR: '0', ASTRO_TELEMETRY_DISABLED: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_SANITIZE: 'true' };
}

export function redact(text, environment = process.env) {
  let output = text;
  for (const [key, value] of Object.entries(environment)) {
    if (/(?:TOKEN|SECRET|PASSWORD|API_KEY|PRIVATE_KEY)/i.test(key) && typeof value === 'string' && value.length >= 8) output = output.split(value).join('[REDACTED]');
  }
  return output.replace(/\u001b\[[0-9;]*m/g, '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '');
}

async function localCli(root, packageName) {
  const packagePath = path.join(root, 'node_modules', packageName, 'package.json');
  const metadata = JSON.parse(await fs.readFile(packagePath, 'utf8'));
  const entry = typeof metadata.bin === 'string' ? metadata.bin : metadata.bin?.[packageName];
  if (typeof entry !== 'string') throw new Error(`Missing local ${packageName} CLI. Install dependencies first.`);
  const cli = path.resolve(path.dirname(packagePath), entry);
  if (!(await fs.stat(cli)).isFile()) throw new Error(`Missing local ${packageName} CLI.`);
  return cli;
}

export function createRunner(root, signal, log = console.log) {
  return async (stage, cwd) => {
    const deploy = stage === 'deploy';
    const cli = await localCli(root, deploy ? 'wrangler' : 'astro');
    const args = deploy ? [cli, 'deploy', '--config', path.join(cwd, 'wrangler.json')] : [cli, stage];
    if (signal?.aborted) throw new Error('Publisher stopped.');
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, { cwd, env: sanitizedEnvironment(process.env, deploy), stdio: ['ignore', 'pipe', 'pipe'], shell: false, detached: process.platform !== 'win32' });
      let stopped = false;
      let killTimer;
      const kill = signalName => {
        try {
          if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, signalName);
          else child.kill(signalName);
        } catch (error) {
          if (error.code !== 'ESRCH') child.kill(signalName);
        }
      };
      const stop = () => {
        if (stopped) return;
        stopped = true;
        kill('SIGTERM');
        killTimer = setTimeout(() => kill('SIGKILL'), 5000);
        killTimer.unref();
      };
      signal?.addEventListener('abort', stop, { once: true });
      const timeout = setTimeout(stop, deploy ? 600000 : 300000);
      timeout.unref();
      for (const stream of [child.stdout, child.stderr]) {
        let pending = '';
        stream.on('data', chunk => {
          pending += chunk.toString('utf8');
          const lines = pending.split(/\r?\n/);
          pending = lines.pop();
          for (const line of lines) if (line.trim()) log(redact(line));
          if (pending.length > 65536) pending = '[Oversized output omitted]';
        });
        stream.on('end', () => { if (pending.trim()) log(redact(pending)); });
      }
      const finish = error => {
        clearTimeout(timeout);
        clearTimeout(killTimer);
        signal?.removeEventListener('abort', stop);
        if (error) reject(error); else resolve();
      };
      child.once('error', () => finish(new Error(`${stage} could not start.`)));
      child.once('close', code => finish(code === 0 && !stopped ? null : new Error(`${stage} failed${stopped ? ' or was stopped' : ` (exit ${code})`}. ${deploy ? 'Deployment outcome may be uncertain; verify the public receipt before retrying.' : 'No deployment was requested for this failed snapshot.'}`)));
    });
  };
}

export function gitCommit(root) {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, env: sanitizedEnvironment(), encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
  const commit = result.stdout?.trim();
  return result.status === 0 && /^[a-f0-9]{40,64}$/.test(commit) ? commit : undefined;
}

export class SerialPublisher {
  constructor(root, options = {}) {
    this.root = root;
    this.options = options;
    this.tail = Promise.resolve();
  }

  run(captured) {
    const next = this.tail.then(() => this.publish(captured));
    this.tail = next.catch(() => {});
    return next;
  }

  async publish(captured) {
    const { dryRun = false, signal, log = console.log, runner = createRunner(this.root, signal, log) } = this.options;
    if (signal?.aborted) throw new Error('Publisher stopped.');
    const snapshot = await createSnapshot(this.root, captured);
    try {
      log(`Checking source ${captured.fingerprint.slice(0, 12)}.`);
      await runner('check', snapshot);
      await runner('build', snapshot);
      if (signal?.aborted) throw new Error('Publisher stopped.');
      const latest = await captureInputs(this.root);
      if (latest.fingerprint !== captured.fingerprint) {
        log('Source changed during validation; obsolete build will not be published.');
        return { status: 'stale', fingerprint: captured.fingerprint };
      }
      const dist = path.join(snapshot, 'dist');
      await assertDirectory(dist);
      if (await fs.realpath(dist) !== dist) throw new Error('Build output crosses a symlink.');
      const receiptDirectory = path.join(dist, '.well-known');
      await fs.mkdir(receiptDirectory, { recursive: true });
      await assertDirectory(receiptDirectory);
      const receipt = { schemaVersion: 1, fingerprint: captured.fingerprint, builtAt: new Date().toISOString() };
      const commit = gitCommit(this.root);
      if (commit) receipt.gitCommit = commit;
      const receiptPath = path.join(receiptDirectory, 'portfolio-build.json');
      const receiptInfo = await inspect(receiptPath);
      if (receiptInfo?.isSymbolicLink()) throw new Error('Receipt output must not be a symlink.');
      await fs.writeFile(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
      const beforePublish = await captureInputs(this.root);
      if (beforePublish.fingerprint !== captured.fingerprint) {
        log('Source changed before publishing; obsolete build will not be published.');
        return { status: 'stale', fingerprint: captured.fingerprint };
      }
      if (dryRun) {
        log(`Dry run complete for ${captured.fingerprint.slice(0, 12)}; no deployment requested.`);
        return { status: 'dry-run', fingerprint: captured.fingerprint };
      }
      log(`Publishing validated snapshot ${captured.fingerprint.slice(0, 12)} to ${WORKER_NAME}.`);
      await runner('deploy', snapshot);
      log(`Published ${captured.fingerprint.slice(0, 12)}. Public receipt: https://zvwgvx.com/.well-known/portfolio-build.json`);
      return { status: 'published', fingerprint: captured.fingerprint };
    } finally {
      await removeSnapshot(this.root, snapshot);
    }
  }
}

export class DebounceState {
  constructor(debounceMs = 2000) {
    this.debounceMs = debounceMs;
    this.fingerprint = null;
    this.changedAt = 0;
    this.attempted = null;
  }

  observe(fingerprint, now) {
    if (fingerprint !== this.fingerprint) {
      this.fingerprint = fingerprint;
      this.changedAt = now;
    }
  }

  ready(now) {
    return this.fingerprint !== null && this.attempted !== this.fingerprint && now - this.changedAt >= this.debounceMs;
  }

  markAttempt() {
    this.attempted = this.fingerprint;
  }
}

export function parseArguments(args) {
  const known = new Set(['--once', '--watch', '--dry-run', '--help']);
  for (const argument of args) if (!known.has(argument)) throw new Error(`Unknown option: ${argument}`);
  if (args.includes('--once') && args.includes('--watch')) throw new Error('Choose either --once or --watch.');
  return { once: args.includes('--once'), dryRun: args.includes('--dry-run'), help: args.includes('--help') };
}

function pause(ms, signal) {
  return new Promise(resolve => {
    if (signal.aborted) return resolve();
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}

export async function main(args = process.argv.slice(2)) {
  const options = parseArguments(args);
  if (options.help) {
    console.log('Usage: node scripts/dev-publish.mjs [--watch | --once] [--dry-run]\nDefault: poll each second and publish after two seconds without changes.\n--once: validate and publish one snapshot; failures return a nonzero exit code.\n--dry-run: check and build only; never deploy.\nWatched inputs: src/, public/, astro.config.mjs, tsconfig.json, package.json, package-lock.json.\nFailed fingerprints are not retried until inputs change or the process restarts.');
    return 0;
  }
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Node.js 24 or newer is required.');
  const root = await fs.realpath(fileURLToPath(new URL('..', import.meta.url)));
  const release = await acquireLock(root);
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  const log = text => console.log(`[${new Date().toISOString()}] ${redact(text)}`);
  const publisher = new SerialPublisher(root, { ...options, signal: controller.signal, log });
  try {
    if (options.once) {
      const result = await publisher.run(await captureInputs(root));
      return result.status === 'stale' ? 2 : 0;
    }
    log(`Watching source; ${options.dryRun ? 'dry-run mode, no publishing' : 'changes publish to PUBLIC production https://zvwgvx.com'}.`);
    const state = new DebounceState();
    let scanFailed = false;
    while (!controller.signal.aborted) {
      let captured;
      try {
        captured = await captureInputs(root);
        scanFailed = false;
      } catch {
        if (!scanFailed) log('Unable to read source inputs; waiting for a successful scan.');
        scanFailed = true;
        await pause(1000, controller.signal);
        continue;
      }
      state.observe(captured.fingerprint, Date.now());
      if (state.ready(Date.now())) {
        state.markAttempt();
        try {
          await publisher.run(captured);
        } catch (error) {
          if (!controller.signal.aborted) log(`${redact(error.message)} Waiting for a source change or process restart before retrying.`);
        }
      }
      await pause(1000, controller.signal);
    }
    log('Publisher stopped.');
    return 0;
  } finally {
    process.removeListener('SIGTERM', stop);
    process.removeListener('SIGINT', stop);
    await release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(code => { process.exitCode = code; }).catch(error => { console.error(redact(error.message)); process.exitCode = 1; });
}
