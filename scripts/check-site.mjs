import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const failures = [];
const documents = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(absolute);
    else if (entry.isFile() && entry.name.endsWith('.html')) documents.push(absolute);
  }
}

async function exists(file) {
  try { return (await stat(file)).isFile(); }
  catch { return false; }
}

function decode(text) {
  return text.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"');
}

async function targetFile(url) {
  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const direct = path.resolve(root, relative);
  if (direct !== path.resolve(root) && !direct.startsWith(`${path.resolve(root)}${path.sep}`)) return null;
  for (const file of [direct, path.join(direct, 'index.html'), `${direct}.html`]) if (await exists(file)) return file;
  return null;
}

await walk(root);
assert.ok(documents.length >= 13, 'Expected the existing public pages to remain available.');
let checkedLinks = 0;
for (const document of documents) {
  const html = await readFile(document, 'utf8');
  const relative = path.relative(root, document).replaceAll(path.sep, '/');
  const route = relative === 'index.html' ? '/' : `/${relative.replace(/index\.html$/, '')}`;
  const label = `${route}`;
  if (!/<title>[^<]+<\/title>/.test(html)) failures.push(`${label}: missing page title`);
  if (!/<html\b[^>]*lang=["']en["']/.test(html)) failures.push(`${label}: missing English language declaration`);
  if (!/<meta\b(?=[^>]*name=["']description["'])(?=[^>]*content=["'][^"']+)[^>]*>/.test(html)) failures.push(`${label}: missing description`);
  if ((html.match(/<h1(?:\s|>)/g) || []).length !== 1) failures.push(`${label}: expected exactly one H1`);
  if (/https:\/\/github\.com\/project-opusmc/.test(html)) failures.push(`${label}: outdated Opus organization link`);
  if (/TODO|Lorem ipsum|href=["']#["']/.test(html)) failures.push(`${label}: placeholder content or dead link`);
  for (const match of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) {
    const reference = decode(match[1]);
    if (/^(?:data:|mailto:|tel:|javascript:)/i.test(reference)) continue;
    const url = new URL(reference, `https://zvwgvx.com${route}`);
    if (url.origin !== 'https://zvwgvx.com') continue;
    const file = await targetFile(url);
    checkedLinks += 1;
    if (!file) { failures.push(`${label}: unresolved ${reference}`); continue; }
    if (url.hash && file.endsWith('.html')) {
      const targetHtml = file === document ? html : await readFile(file, 'utf8');
      const fragment = decodeURIComponent(url.hash.slice(1));
      if (!targetHtml.includes(`id="${fragment}"`) && !targetHtml.includes(`id='${fragment}'`)) failures.push(`${label}: unresolved fragment ${reference}`);
    }
  }
}
for (const route of ['index.html', '404.html', 'cv/index.html', 'about/index.html', 'updates/index.html', 'work/index.html', 'work/aelia/index.html', 'work/rift/index.html', 'work/lattice/index.html', 'work/opusmc/index.html', 'work/9router/index.html', 'writing/index.html', 'writing/about-this-notebook/index.html']) {
  if (!(await exists(path.join(root, route)))) failures.push(`Missing preserved route: ${route}`);
}
assert.equal(failures.length, 0, failures.join('\n'));
process.stdout.write(`Verified ${documents.length} pages and ${checkedLinks} internal links/assets.\n`);
