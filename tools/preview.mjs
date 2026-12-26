import path from 'node:path';
import { parseArgs } from 'node:util';
import { readPost, langs, docs } from '../src/content.mjs';
import { article } from '../src/pages.mjs';
import { resolver, styles, write } from '../src/assets.mjs';

const { values } = parseArgs({ options: {
  draft: { type:'string' }, out: { type:'string' }, 'single-file': { type:'boolean' }
}});
if (!values.draft || !values.out) throw Error('Usage: node tools/preview.mjs --draft <dir> --out <dir> [--single-file]');
const out = path.resolve(values.out);
const p = readPost(path.resolve(values.draft), true);
const within = (dir, parent) => {
  const relative = path.relative(parent,dir);
  return !relative || (!path.isAbsolute(relative) && !relative.startsWith('..'));
};
if (within(out, docs) || within(docs, out) || within(p.dir, out) || within(out, p.dir)) {
  throw Error('Use a separate preview folder outside docs/ and the draft');
}
const single = Boolean(values['single-file']);
const inline = styles(out, single);
for (const l of langs) {
  const { page } = article(p, l, resolver(p, out, single), { draft:true, inline });
  write(out, l + '.html', page);
}
console.log(`Built zh.html and en.html • ${single ? 'self-contained' : 'local assets'} • DRAFT`);

