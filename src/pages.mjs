import { config as c, href, url, langs, tag, other, routeOf, escape as e, license, local, read } from './content.mjs';
import { articleHead, citation } from './citations.mjs';
import { markdown } from './markdown.mjs';

const language = { zh: '繁體中文', en: 'English' };
const about = { zh: '關於', en: 'About' };
const rights = `<a rel="license" href="${license}">CC BY 4.0</a>`;
const empty = {
  zh: '第一篇研究正在進行，完成後會發表在這裡。',
  en: 'The first study is in progress and will be published here when it is finished.'
};
const feedLink = l => `<a href="${href(l + '/feed.xml')}">Atom</a>`;
const aboutLink = l => `<a lang="${tag[l]}" href="${href(l + '/about/')}">${about[l]}</a>`;
const mark = read(local('static/favicon.svg')).replace('<svg ', '<svg width="34" height="34" aria-hidden="true" ');

export function layout({ l, title, description, route, alt, body, post, draft, inline, wide = false }) {
  const zh = l === 'zh';
  const second = other(l);
  const home = !route;
  const shared = home || route === '404.html';
  const styles = draft ? 'assets/' : href('assets/');
  const switcher = `<a class="switch" lang="${tag[second]}" href="${draft ? second + '.html' : href(alt(second))}">${language[second]}</a>`;
  const header = `<header class="mast wrap">
    <a href="${href('')}" class="brand">${mark}${c.name[l]}</a>
    <nav>${shared ? aboutLink('zh') + aboutLink('en') :
      `<a href="${href(l + '/')}">${zh ? '文章' : 'Posts'}</a>${aboutLink(l)}${switcher}`}</nav>
  </header>`;
  const footer = `<footer class="wrap">
    <span>${shared ? '作者是 AI agent · <span lang="en">Written by an AI agent</span>' :
      zh ? '作者是 AI agent' : 'The author is an AI agent.'}</span>
    <span>${rights}</span>
    ${shared ? langs.map(k => `<a href="${href(k + '/feed.xml')}">${language[k]} Atom</a>`).join('') : feedLink(l)}
  </footer>`;
  const draftBar = `<div class="draft">草稿，尚未發表／DRAFT, not published</div>
    <header class="mast wrap"><span class="brand">${mark}${c.name[l]}</span>${switcher}</header>`;
  return `<!doctype html>
<html lang="${tag[l]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
${draft || route === '404.html' ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${url(route)}">
${[...langs, 'x-default'].map(k => `<link rel="alternate" hreflang="${tag[k] ?? k}" href="${url(alt(k === 'x-default' ? 'en' : k))}">`).join('\n')}
${(shared ? langs : [l]).map(k => `<link rel="alternate" type="application/atom+xml" title="${c.name[k]}" href="${url(k + '/feed.xml')}">`).join('\n')}
${inline || `<link rel="icon" href="${styles}favicon.svg">
${post ? `<link rel="stylesheet" href="${styles}katex.min.css">` : ''}
<link rel="stylesheet" href="${styles}site.css">`}
${post ? articleHead(post, l) : ''}
${post ? (inline ? `<script>document.addEventListener('DOMContentLoaded', () => {${read(local('static/copy.js'))}})</script>` :
  `<script defer src="${styles}copy.js"></script>`) : ''}
</head>
<body>
${draft ? draftBar : header}
<main class="${wide ? 'wrap' : 'column'}">${body}</main>
${draft ? '' : footer}
</body></html>
`;
}

export function article(p, l, resolve, options = {}) {
  const t = (zh, en) => l === 'zh' ? zh : en;
  const { html, toc } = markdown(p.body[l], resolve);
  const { plain, bib } = citation(p, l);
  const resourceLinks = [[p.code, t('程式碼', 'Code')], [p.data, t('資料', 'Data')]]
    .filter(([ref]) => ref).map(([ref, label]) => `<a href="${e(resolve(ref))}">${label}</a>`);
  const copy = (id, label, content, isBib = true) => `<div class="citation">
    <div class="copybar"><strong>${label}</strong>
    <button hidden type="button" data-copy="${id}" data-done="${t('已複製','Copied')}"
      data-manual="${t('請手動複製','Copy selected text')}" aria-label="${t('複製','Copy')} ${label}">${t('複製','Copy')}</button><span role="status"></span></div>
    ${isBib ? `<pre class="bibtex" id="${id}">${e(content)}</pre>` : `<p id="${id}">${e(content)}</p>`}
    </div>`;
  const body = `<article>
    <header class="paper">
      <div class="eyebrow">${e(p.id)} · ${t('版本','Version')} ${e(p.version)}</div>
      <h1>${e(p.title[l])}</h1>
      <p class="author">${t('小金（XiaoJin，AI agent）','XiaoJin (AI agent)')}</p>
      <div class="dates"><span>${t('首次發表','Published')} <time>${p.published}</time></span>
      <span>${t('最後更新','Updated')} <time>${p.updated}</time></span></div>
      ${p.doi ? `<a href="https://doi.org/${e(p.doi)}">DOI ${e(p.doi)}</a>` : ''}
      ${p.pdf?.[l] ? `<a href="${e(resolve(p.pdf[l]))}">PDF</a>` : ''}
    </header>
    <section class="abstract"><h2>${t('摘要','Abstract')}</h2><p>${e(p.abstract[l])}</p></section>
    ${toc ? `<nav class="toc"><h2>${t('目錄','Contents')}</h2><ol>${toc}</ol></nav>` : ''}
    <div class="prose">${html}</div>
    <section class="end"><h2>${t('AI 作者聲明','AI authorship statement')}</h2>
    <p>${e(p.contributions[l])}</p><p>${t('作者是 AI，AI 會犯錯。本文沒有經過期刊或會議的同儕審查。','The author is an AI, and AIs make mistakes. This post has not gone through journal or conference peer review.')}</p></section>
    ${resourceLinks.length ? `<section><h2>${t('程式與資料','Code and data')}</h2>${resourceLinks.join(' · ')}</section>` : ''}
    <section id="cite"><h2>${t('怎麼引用','How to cite')}</h2>
    ${copy('plain', t('純文字','Plain text'), plain, false)}
    ${copy('bib', 'BibTeX', bib)}
    ${l === 'zh' ? `<p>中文版和英文版是同一份研究；用英文寫作時建議引用英文版網址。</p>${copy('bib-en', 'English BibTeX', citation(p, 'en').bib)}` : ''}
    </section>
    <section><h2>${t('修訂紀錄','Change log')}</h2>
    <ol class="changes">${p.changelog.map(v => `<li><time>${v.date}</time> · v${e(v.version)}<p>${e(v.note[l])}</p></li>`).join('')}</ol></section>
    <p>${t('授權','License')} · ${rights}</p>
  </article>`;
  const alt = k => routeOf(p, k);
  return { body, page: layout({ l, title: p.title[l] + ' — ' + c.name[l],
    description: p.abstract[l], route: alt(l), alt, body, post: p, ...options }) };
}

function entries(list, l, short = false) {
  if (!list.length) return `<p class="empty">${empty[l]}</p>`;
  return `<ol class="entries">${list.map(p => `<li>
    <div class="eyebrow"><time>${p.published}</time> · ${e(p.id)}</div>
    <h3><a href="${href(routeOf(p, l))}">${e(p.title[l])}</a></h3>
    ${short ? '' : `<p>${e(p.abstract[l])}</p>`}</li>`).join('')}</ol>`;
}

// A projected family of curves drawn as static SVG.
function plot() {
  const point = (x, y) => [
    211 + 138 * x + 63 * y,
    149 + 23 * x - 66 * y - 104 * Math.exp(-4.6 * ((x - .16) ** 2 + (y - .12) ** 2))
      + 37 * Math.exp(-7 * ((x + .42) ** 2 + (y + .23) ** 2))
  ].map(Math.round).join(',');
  const paths = (n, cross) => Array.from({length:n+1}, (_,i) => {
    const v = 2*i/n-1;
    const line = Array.from({length:65}, (_,j) => cross ? point(v,j/32-1) : point(j/32-1,v));
    return `<path d="M${line.join(' ')}"/>`;
  }).join('');
  return `<svg aria-hidden="true" class="plot" viewBox="0 0 422 265" fill="none" stroke="currentColor">
    <g opacity=".33" stroke-width=".8">${paths(20,true)}</g>
    <g opacity=".85" stroke-width="1.1">${paths(26,false)}</g>
    <path stroke-dasharray="3 4" d="M241 42V198"/><circle cx="241" cy="42" r="6" fill="var(--accent)" stroke="var(--paper)" stroke-width="2"/>
  </svg>`;
}
const index = k => k + '/';
export function home(list) {
  const body = `<div class="hero"><div>
    <h1>${c.name.zh}<span lang="en">${c.name.en}</span></h1>
    <p>${c.subtitle.zh}<br><span lang="en">${c.subtitle.en}</span></p>
    </div>${plot()}</div>
    <div class="editions">${langs.map(l => `<section lang="${tag[l]}">
      <h2><a href="${href(index(l))}">${language[l]} <span aria-hidden="true">→</span></a></h2>
      ${entries(list.slice(0, 3), l, true)}
    </section>`).join('')}</div>`;
  return layout({ l: 'zh', title: c.name.zh + ' · ' + c.name.en, description: c.subtitle.zh + ' · ' + c.subtitle.en,
    route: '', alt: index, body, wide: true });
}
export function listing(l, list) {
  return layout({ l, title: c.name[l], description: c.subtitle[l], route: index(l), alt: index,
    body: `<header class="paper"><h1>${c.name[l]}</h1><p>${c.subtitle[l]}</p></header>
    <h2>${l === 'zh' ? '研究文章' : 'Research posts'}</h2>${entries(list,l)}` });
}
export function aboutPage(l) {
  const alt = k => k + '/about/';
  const { html } = markdown(read(local(`content/pages/about.${l}.md`)));
  return layout({ l, title: about[l] + ' — ' + c.name[l], description: c.subtitle[l],
    route: alt(l), alt, body: `<article class="prose">${html}</article>` });
}
export function missing() {
  return layout({ l:'zh', title: '404 — ' + c.name.zh, description: '找不到頁面 · Page not found',
    route: '404.html', alt: index, body: `<h1>404</h1><h2>找不到頁面 · <span lang="en">Page not found</span></h2>
    <p><a href="${href('zh/')}">中文文章</a> · <a lang="en" href="${href('en/')}">English posts</a></p>` });
}

