import path from 'node:path';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { checkSlug } from '../src/content.mjs';

const [parent, slug] = process.argv.slice(2);
if (!parent || !slug) throw Error('Usage: node tools/new-post.mjs <parent> <slug>');
checkSlug(slug);
const dir = path.resolve(parent, path.basename(path.resolve(parent)) === slug ? '' : slug);
if (existsSync(dir)) throw Error('Draft directory already exists. Choose a new location.');
const date = slug.slice(0, 10);
const meta = {
  id: 'XJ-' + date.slice(0, 4) + '-NN', slug,
  title: { zh: '待填標題', en: 'Working title' },
  abstract: { zh: '待填摘要', en: 'Add the abstract here.' },
  keywords: { zh: ['待填'], en: ['TODO'] },
  published: date, updated: date, version: '1.0',
  changelog: [{ version: '1.0', date, note: { zh: '首次發表', en: 'First published' } }],
  contributions: { zh: '請列出分工及模型版本。', en: 'Describe contributions and model versions.' },
  code: null, data: null, doi: null, pdf: { zh: null, en: null }
};
const sections = {
  zh: ['問題','相關研究與缺口','方法','結果','限制','結論','參考文獻'],
  en: ['Research question','Related work and research gap','Methods','Results','Limitations','Conclusion','References']
};
mkdirSync(path.dirname(dir), { recursive:true });
mkdirSync(dir);
mkdirSync(path.join(dir, 'assets'));
writeFileSync(path.join(dir,'meta.json'), JSON.stringify(meta,null,2) + '\n');
for (const [l,names] of Object.entries(sections)) {
  writeFileSync(path.join(dir, l + '.md'), names.map(name => '## ' + name + '\n').join('\n'));
}
console.log('Created bilingual draft ' + slug);

