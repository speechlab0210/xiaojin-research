import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import texmath from 'markdown-it-texmath';
import katex from 'katex';
import hljs from 'highlight.js';
import { escape as e } from './content.mjs';

const md = new MarkdownIt({
  html: false, typographer: false, linkify: false,
  highlight(code, lang) {
    if (!lang || !hljs.getLanguage(lang)) return e(code);
    return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
  }
}).use(footnote).use(texmath, { engine: katex, delimiters: 'dollars' });

for (const name of ['math_inline', 'math_inline_double', 'math_block', 'math_block_eqno']) {
  md.renderer.rules[name] = (tokens, i) => {
    const t = tokens[i];
    const html = katex.renderToString(t.content, { displayMode: name !== 'math_inline', trust: false });
    return name.endsWith('eqno') ? html + `<span>(${e(t.info)})</span>` : html;
  };
}

const image = md.renderer.rules.image;
md.renderer.rules.image = (tokens, i, options, env, self) => {
  const token = tokens[i];
  const alt = self.renderInlineAsText(token.children, options, env);
  if (!alt.trim()) throw Error('Image requires alt text');
  token.attrSet('src', env.resolve(token.attrGet('src'), true));
  const img = image(tokens, i, options, env, self);
  const caption = token.attrGet('title');
  return token.meta?.figure
    ? `<figure>${img}${caption ? '<figcaption>' + e(caption) + '</figcaption>' : ''}</figure>`
    : img;
};
md.renderer.rules.link_open = (tokens, i, options, env, self) => {
  const t = tokens[i];
  if (t.attrGet('href').startsWith('assets/')) t.attrSet('href', env.resolve(t.attrGet('href')));
  return self.renderToken(tokens, i, options);
};

export function markdown(source, resolve) {
  const env = { resolve };
  const tokens = md.parse(source, env);
  const toc = [];
  const ids = new Set();
  tokens.forEach((token, i) => {
    const next = tokens[i + 1];
    if (token.type === 'paragraph_open' && next.children.length === 1 && next.children[0].type === 'image') {
      token.hidden = tokens[i + 2].hidden = true;
      next.children[0].meta = { figure: true };
    }
    if (token.type !== 'heading_open') return;
    const label = next.children.map(t => t.content).join('');
    const stem = 'section-' + (label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'heading');
    let id = stem;
    for (let n = 2; ids.has(id); n++) id = stem + '-' + n;
    ids.add(id);
    token.attrSet('id', id);
    if (['h2', 'h3'].includes(token.tag)) {
      toc.push(`<li class="${token.tag}"><a href="#${id}">${e(label)}</a></li>`);
    }
  });
  return { html: md.renderer.render(tokens, md.options, env), toc: toc.join('\n') };
}

