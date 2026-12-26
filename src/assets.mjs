import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { asset, local, read } from './content.mjs';

export const types = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.avif': 'image/avif', '.webp': 'image/webp', '.pdf': 'application/pdf',
  '.woff2': 'font/woff2', '.html': 'text/html', '.xml': 'application/xml',
  '.txt': 'text/plain', '.css': 'text/css', '.js': 'text/javascript'
};
export const mime = file => types[path.extname(file).toLowerCase()] || 'application/octet-stream';
const data = file => `data:${mime(file)};base64,${readFileSync(file).toString('base64')}`;
export function write(dir, name, value) {
  const dest = path.join(dir, name);
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, value);
}
export function resolver(p, dir, inline = false) {
  return (ref, image = false) => {
    if (!image && !ref.startsWith('assets/')) return ref;
    const { file, name } = asset(p.dir, ref);
    if (image && !mime(file).startsWith('image/')) throw Error(`Unsupported image: ${name}`);
    if (inline) return data(file);
    const dest = path.join(dir, name);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(file, dest);
    return ref;
  };
}
const dist = local('node_modules/katex/dist');
export function styles(dir, inline = false) {
  // Retain only WOFF2 sources, including every mathematical font family.
  let math = read(path.join(dist, 'katex.min.css')).replace(/url\(fonts\/[^)]+\.woff2\)[^;}]+/g,
    match => match.split(',')[0]);
  math = math.replace(/url\((fonts\/[^)]+\.woff2)\)/g, (match, name) => {
    const file = path.join(dist, name);
    if (inline) return 'url(' + data(file) + ')';
    write(dir, 'assets/' + name, readFileSync(file));
    return match;
  });
  const css = read(local('static/site.css'));
  const notice = read(local('node_modules/katex/LICENSE'));
  if (inline) return `<style>/* ${notice} */\n${math}\n${css}</style>`;
  write(dir, 'assets/katex.min.css', math);
  write(dir, 'assets/katex-LICENSE.txt', notice);
  for (const file of ['site.css', 'favicon.svg', 'copy.js']) {
    write(dir, 'assets/' + file, read(local('static', file)));
  }
}
