import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { load } from 'cheerio';
import { local, read, url, config, readPost, langs, license, tag, docs } from '../src/content.mjs';
import { build } from '../src/build.mjs';
import { check } from '../src/check.mjs';
import { browserArgs } from '../tools/pdf.mjs';

mkdirSync(local('.tmp'), { recursive:true });
const temp = mkdtempSync(local('.tmp','suite-'));
after(() => rmSync(temp, { recursive:true, force:true }));
const src = path.join(temp,'posts');
const out = path.join(temp,'site');
const first = '2027-01-15-the-sample-study';
const second = '2027-02-09-control';
const article = (l,slug = first) => `${l}/posts/${slug}/`;
const dest = (...parts) => path.join(out,...parts);
const page = route => load(read(dest(route,'index.html')));
const tool = (file, ...args) => execFileSync(process.execPath, [local('tools',file + '.mjs'),...args],
  { windowsHide:true, encoding:'utf8', stdio:'pipe' });
cpSync(local('tests/fixtures'),src,{recursive:true});
build(src,out);

test('the same checker accepts two bilingual reports in a clean isolated build', () => {
  assert.match(check(src,out), /2 bilingual posts/);
  assert.notEqual(out, docs);
  assert(!existsSync(path.join(docs,article('zh'))));
  assert.equal(page('')('.editions h3').length,4);
  assert.equal(page('en/')('.entries h3').first().text(),'Test control');
});
for (const l of langs) test(`${l} report, metadata, accessibility and references`, () => {
  const $ = page(article(l));
  assert.equal($('.author').text(), l === 'zh' ? '小金（XiaoJin，AI agent）' : 'XiaoJin (AI agent)');
  assert.equal($('.dates time').length,2);
  assert.equal($('.changes li').length,2);
  assert.equal($('.toc .h3').length,2);
  assert.equal($('.prose h3').last().attr('id'), $('.prose h3').first().attr('id') + '-2');
  for (const selector of ['.abstract p', '.prose table', '.footnotes li', '.hljs-keyword',
    '.katex-display', 'p .katex', 'figure figcaption', 'figure img[alt]', '.switch', 'article a[rel=license]']) {
    assert($(selector).length, selector);
  }
  assert(existsSync(dest(article(l),'assets/pair.svg')));
  assert.equal($('article a[rel=license]').attr('href'), license);
  assert.equal($('button[data-copy]').length,l === 'zh' ? 3 : 2);
  const content = $('article').text();
  for (const text of (l === 'zh' ? ['AI 作者聲明','作者是 AI，AI 會犯錯。本文沒有經過期刊或會議的同儕審查。','程式與資料','怎麼引用','修訂紀錄','中文版和英文版是同一份研究；用英文寫作時建議引用英文版網址。']
    : ['AI authorship statement','The author is an AI, and AIs make mistakes. This post has not gone through journal or conference peer review.','Code and data','How to cite','Change log'])) {
    assert(content.includes(text),text);
  }
  for (const [key,val] of Object.entries({
    author:'XiaoJin', publication_date:'2027/01/15', online_date:'2027/01/15',
    language:tag[l], technical_report_institution:config.name[l], technical_report_number:'XJ-2027-01',
    abstract_html_url:url(article(l)), fulltext_html_url:url(article(l)), doi:'10.0000/test-only'
  })) assert.equal($(`meta[name=citation_${key}]`).attr('content'),val);
  assert.equal($('meta[name=citation_pdf_url]').length, l === 'zh' ? 0 : 1);
  for (const k of ['en','zh-Hant','x-default']) {
    assert.equal($(`link[hreflang="${k}"]`).attr('href'),url(article(k === 'zh-Hant' ? 'zh' : 'en')));
  }
  const json = JSON.parse($('script[type="application/ld+json"]').text());
  assert.deepEqual(json.author, { '@type':'Thing', name:'XiaoJin', description:'AI agent (not a human)' });
  assert.equal(json.isAccessibleForFree,true);
  assert.equal(json.dateModified,'2027-01-17');
  assert.equal(json.license,license);
  const feed = load(read(dest(l,'feed.xml')), { xml:true });
  const text = feed('content').last().text();
  assert(text.includes(url(article(l) + 'assets/pair.svg')));
  assert(text.includes('footnote-item') && text.includes('katex-display') && text.includes('@misc'));
});
test('citation strings, English BibTeX on both pages, omitted optional fields', () => {
  const en = page(article('en'));
  assert.equal(en('#plain').text(), 'XiaoJin. (2027). Sample shapes & values. XiaoJin Research Notes, XJ-2027-01. ' + url(article('en')));
  for (const expected of ['@misc{xiaojin2027sample,','author = {{XiaoJin}}','month = jan',
    'title = {Sample shapes \\& values}', 'doi = {10.0000/test-only}', 'note = {Version 1.1. Research conducted and written by an AI agent.}']) {
    assert(en('#bib').text().includes(expected),expected);
  }
  assert.equal(page(article('zh'))('#bib-en').text(),en('#bib').text());
  for (const l of langs) {
    const $ = page(article(l,second));
    assert.equal($('meta[name=citation_doi],meta[name=citation_pdf_url]').length,0);
    assert(!/doi = |Code and data|程式與資料|PDF/.test($('article').text()));
  }
});

function corrupt(file, change, reason) {
  const original = read(file);
  const wrong = change(original);
  assert.notEqual(original,wrong);
  try {
    writeFileSync(file,wrong);
    assert.throws(() => check(src,out),reason);
  } finally {
    writeFileSync(file,original);
  }
}
const external = 'https://example.invalid/asset';
for (const [name, injection] of [
  ['script', `<script src="${external}"></script>`],
  ['stylesheet', `<link rel="stylesheet" href="${external}">`],
  ['image', `<img alt="test" src="${external}">`],
  ['inline style', `<div style="background:url(${external})"></div>`],
  ['source set', `<source srcset="//example.invalid/test 2x">`]
]) test('rejects external ' + name, () =>
  corrupt(dest('index.html'), s => s + injection, /External resource/));
for (const injection of [`@import "${external}";`, `p{background:url(${external})}`]) {
  test('rejects remote CSS ' + injection.split(/["(]/)[0], () =>
    corrupt(dest('assets/site.css'),s => s + injection,/External resource/));
}
for (const [name, change, reason] of [
  ['missing citation', s => s.replace('citation_title','missing'), /citation_title/],
  ['wrong language link', s => s.replace('hreflang="en"','hreflang="zz"'), /hreflang|return link/],
  ['missing alt text', s => s.replace('alt="Two circles"','alt=""'), /Missing image/],
  ['broken file', s => s.replace('assets/pair.svg','assets/missing.svg'), /Broken link/],
  ['broken fragment', s => s.replace('#section-data','#unavailable'), /Broken anchor/],
  ['unbalanced BibTeX', s => s.replace('@misc{','@misc{{'), /BibTeX brace/],
  ['local file path', s => s + 'Z:' + String.fromCharCode(92) + 'private', /Local path/]
]) test('rejects ' + name, () => corrupt(dest(article('en'),'index.html'),change,reason));
test('malformed XML and incomplete sitemap or feed fail verification', () => {
  corrupt(dest('zh/feed.xml'),s => s.replace('</feed>',''),/unclosed/i);
  corrupt(dest('en/feed.xml'),s => s.replace(/<entry>[\s\S]*?<\/entry>/,''),/feed count/);
  corrupt(dest('sitemap.xml'),s => s.replace(/<url>.*?<\/url>/,''),/Incomplete sitemap/);
});
test('invalid calendar date, missing metadata and missing translation fail', () => {
  const file = path.join(src,first,'meta.json');
  corrupt(file,s => s.replace('2027-01-17','2027-02-29'),/Invalid updated/);
  corrupt(file,s => s.replace('"abstract"','"unknown"'),/abstract/);
  const clone = path.join(temp,'partial',first);
  mkdirSync(clone,{recursive:true});
  for (const name of ['meta.json','zh.md']) cpSync(path.join(src,first,name),path.join(clone,name));
  assert.throws(() => readPost(clone),/en\.md/);
});
test('new draft, duplicate protection and both preview modes', () => {
  const parent = path.join(temp,'drafts');
  tool('new-post',parent,first);
  const skeleton = readPost(path.join(parent,first));
  assert(skeleton.body.zh.includes('## 相關研究與缺口') && skeleton.body.en.includes('## Limitations'));
  assert.throws(() => tool('new-post',parent,first),/already exists/);
  for (const single of [false,true]) {
    const dir = path.join(temp, single ? 'inline' : 'relative');
    tool('preview','--draft',path.join(src,first),'--out',dir,...(single ? ['--single-file'] : []));
    for (const l of langs) {
      const $ = load(read(path.join(dir,l + '.html')));
      assert.equal($('.draft').text(),'草稿，尚未發表／DRAFT, not published');
      assert.equal($('meta[name=robots]').attr('content'),'noindex');
      if (single) {
        assert.equal(readdirSync(dir).length,2);
        assert.equal($('link[rel=stylesheet],script[src],link[rel=icon]').length,0);
        assert($('img').attr('src').startsWith('data:image/svg+xml;base64,'));
        assert($('style').text().includes('data:font/woff2;base64,'));
        assert(!$('style').text().includes('url(fonts/'));
      } else assert(existsSync(path.join(dir,$('img').attr('src'))));
    }
  }
});
test('PDF arguments keep paths with spaces intact and isolate the profile', () => {
  const args = browserArgs('test profile','test file.pdf','https://example.invalid/');
  for (const arg of ['--headless=new','--user-data-dir=test profile','--print-to-pdf=test file.pdf','--no-pdf-header-footer']) {
    assert(args.includes(arg));
  }
});

