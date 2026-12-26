import { existsSync, readFileSync, readdirSync, lstatSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

export const root = path.dirname(import.meta.dirname);
export const local = (...parts) => path.join(root, ...parts);
export const read = file => readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
export const config = JSON.parse(read(local('content/site.json')));
export const langs = ['zh', 'en'];
export const tag = { zh: 'zh-Hant', en: 'en' };
export const other = lang => lang === 'zh' ? 'en' : 'zh';
export const license = 'https://creativecommons.org/licenses/by/4.0/';
export const postsDir = local('content/posts');
export const docs = local('docs');
export const href = route => config.basePath + '/' + route;
export const url = route => config.baseUrl + href(route);
export const routeOf = (p, l) => `${l}/posts/${p.slug}/`;
export const stamp = date => date + 'T00:00:00Z';
export const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
assert(new URL(config.baseUrl).origin === config.baseUrl && /^(\/[\w-]+)*$/.test(config.basePath),
  'Expected an origin and a basePath without trailing slashes');

export function date(value, key) {
  assert(/^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value, `Invalid ${key}: ${value}`);
}
export function checkSlug(slug) {
  assert(/^\d{4}-\d\d-\d\d-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && /[a-z]/.test(slug), 'Invalid slug');
  date(slug.slice(0, 10), 'slug date');
}
function required(value, key) {
  assert(typeof value === 'string' && value.trim(), `Missing or empty ${key}`);
}
function bilingual(obj, key) {
  for (const l of langs) required(obj?.[l], `${key}.${l}`);
}

// Only explicitly referenced files enter the publication tree.
export function asset(dir, ref) {
  const name = decodeURIComponent(ref);
  const parts = name.split('/');
  assert(parts.shift() === 'assets' && parts.length && parts.every(part =>
    part && !part.startsWith('.') && !/[\\:*?"<>|\x00-\x1f]/.test(part) && !/[. ]$/.test(part)),
    `Expected a local assets/ path: ${ref}`);
  let file = dir;
  for (const part of ['assets', ...parts]) {
    file = path.join(file, part);
    assert(!lstatSync(file).isSymbolicLink(), 'Linked assets are not supported');
  }
  assert(lstatSync(file).isFile(), `Missing asset ${ref}`);
  return { file, name };
}
function resource(v, key, dir) {
  if (v == null) return;
  required(v, key);
  if (v.startsWith('assets/')) asset(dir, v);
  else assert(/^https?:\/\//.test(v) && new URL(v).hostname, `Invalid ${key} URL`);
}
export function readPost(dir, draft = false) {
  const p = JSON.parse(read(path.join(dir, 'meta.json')));
  for (const k of ['slug', 'id', 'published', 'updated', 'version']) required(p[k], k);
  checkSlug(p.slug);
  if (!draft) assert.equal(path.basename(dir), p.slug, 'Post folder and slug differ');
  date(p.published, 'published');
  date(p.updated, 'updated');
  assert(p.slug.startsWith(p.published) && p.published <= p.updated, 'Inconsistent publication dates');
  for (const k of ['title', 'abstract', 'contributions']) bilingual(p[k], k);
  assert(Array.isArray(p.changelog) && p.changelog.length, 'Missing changelog');
  for (const entry of p.changelog) {
    required(entry.version, 'change version');
    date(entry.date, 'change date');
    bilingual(entry.note, 'note');
  }
  if (p.doi != null) assert(/^10\.\d{4,9}\/\S+$/.test(p.doi), 'Use a bare DOI');
  for (const k of ['code', 'data']) resource(p[k], k, dir);
  assert(p.pdf == null || (typeof p.pdf === 'object' && !Array.isArray(p.pdf)), 'Expected localized pdf');
  const body = {};
  for (const l of langs) {
    assert(Array.isArray(p.keywords?.[l]) && p.keywords[l].length, `Missing keywords.${l}`);
    for (const word of p.keywords[l]) required(word, 'keyword');
    resource(p.pdf?.[l], 'pdf', dir);
    body[l] = read(path.join(dir, l + '.md'));
    required(body[l], l + '.md');
  }
  return { ...p, dir, body };
}
export function posts(folder) {
  if (!existsSync(folder)) return [];
  const result = readdirSync(folder, { withFileTypes: true }).filter(f => !f.name.startsWith('.'))
    .map(f => {
      assert(f.isDirectory(), `Expected a post folder: ${f.name}`);
      return readPost(path.join(folder, f.name));
    });
  assert.equal(new Set(result.map(p => p.id)).size, result.length, 'Duplicate report number');
  return result.sort((a, b) => b.slug.localeCompare(a.slug, 'en'));
}

