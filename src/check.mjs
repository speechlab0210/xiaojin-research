import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { load } from 'cheerio';
import { SaxesParser } from 'saxes';
import postcss from 'postcss';
import values from 'postcss-value-parser';
import { config, postsDir, docs, posts, routeOf, tag, langs, url, href, read, local } from './content.mjs';
import { citation, scholar } from './citations.mjs';

function xml(text, root, namespace) {
  const parser = new SaxesParser({ xmlns: true });
  parser.on('doctype', () => assert.fail('Unexpected DOCTYPE'));
  parser.write(text).close();
  const $ = load(text, { xml: true });
  assert.equal($(root).attr('xmlns'), namespace, 'Wrong XML namespace or missing root');
  return $;
}
function balanced(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '{') depth++;
    if (s[i] === '}') depth--;
    assert(depth >= 0, 'Unmatched closing BibTeX brace');
  }
  assert.equal(depth, 0, 'Unmatched opening BibTeX brace');
}

function checkPaper($, p, l) {
  const expected = scholar(p, l);
  for (const [key, value] of Object.entries(expected)) {
    assert.equal($(`meta[name="${key}"]`).attr('content'), value, `Wrong or missing ${key}`);
  }
  for (const optional of ['citation_doi','citation_pdf_url']) {
    if (!(optional in expected)) assert.equal($(`meta[name="${optional}"]`).length, 0);
  }
  for (const name of ['title', 'creator', 'date', 'language', 'rights', 'identifier']) {
    assert($(`meta[name="DC.${name}"]`).attr('content'), `Missing DC.${name}`);
  }
  for (const prop of ['og:title','og:description','og:type','og:url','og:locale','article:published_time','article:modified_time']) {
    assert($(`meta[property="${prop}"]`).attr('content'), `Missing ${prop}`);
  }
  const json = JSON.parse($('script[type="application/ld+json"]').text());
  assert.equal(json['@type'], 'ScholarlyArticle');
  assert.equal(json.author['@type'], 'Thing');
  assert.equal(json.author.name, 'XiaoJin');
  assert.equal(json.identifier, p.id);
  assert.equal(json.url, url(routeOf(p,l)));
  assert.equal($('meta[name=description]').attr('content'), p.abstract[l]);
  assert.equal($('article h1').first().text(), p.title[l]);
  assert.equal($('.bibtex').length, l === 'zh' ? 2 : 1);
  $('.bibtex').each((_, el) => balanced($(el).text()));
  assert.equal($('#plain').text(), citation(p,l).plain);
  assert.equal($('#bib').text(), citation(p,l).bib);
  if (l === 'zh') assert.equal($('#bib-en').text(), citation(p,'en').bib);
}
function checkCss(css, check) {
  const sheet = postcss.parse(css);
  sheet.walkAtRules(rule => {
    if (rule.name.toLowerCase() === 'import') {
      const first = values(rule.params).nodes[0];
      check(first.type === 'function' ? first.nodes[0].value : first.value, true);
    }
  });
  sheet.walkDecls(decl => {
    values(decl.value).walk(node => {
      if (node.type !== 'function') return;
      if (node.value.toLowerCase() === 'url') {
        check(node.nodes[0]?.value, true);
      } else if (/image-set$/i.test(node.value)) {
        for (const v of node.nodes) if (v.type === 'string') check(v.value, true);
      }
    });
  });
}

export function check(folder = postsDir, out = docs) {
  const list = posts(folder);
  const routes = new Map([['', null], ['404.html', null]]);
  for (const l of langs) {
    routes.set(l + '/', null);
    routes.set(l + '/about/', null);
    for (const p of list) routes.set(routeOf(p, l), p);
  }
  const files = readdirSync(out, { recursive:true, withFileTypes:true }).filter(d => d.isFile())
    .map(d => path.relative(out, path.join(d.parentPath, d.name)).split(path.sep).join('/'));
  const html = new Map();
  const get = name => read(path.join(out, name));
  const doc = name => {
    if (!html.has(name)) html.set(name, load(get(name)));
    return html.get(name);
  };
  const htmlFile = route => route.endsWith('.html') ? route : route + 'index.html';
  assert.deepEqual(files.filter(f => f.endsWith('.html')).sort(), [...routes.keys()].map(htmlFile).sort(),
    'Missing or unexpected HTML (stale posts?)');
  assert(files.includes('.nojekyll') && get('robots.txt').includes(url('sitemap.xml')));
  for (const f of files) {
    const source = get(f);
    if (f === 'assets/copy.js') assert.equal(source,read(local('static/copy.js')), 'Unexpected JavaScript');
    const binary = /\.(?:woff2|png|jpe?g|gif|webp|avif|pdf)$/i.test(f);
    const drive = binary ? /[a-z]:\\[a-z0-9 _.~-]{3,}\\/i : /[a-z]:\\/i;
    assert(!drive.test(source) && !/(?:[a-z]:\/(?:Users|workspace)\/|file:\/\/\/)/i.test(source), 'Local path in ' + f);
    const route = f.replace(/(^|\/)index\.html$/, '$1');
    const base = url(route);
    function link(ref, resource = false) {
      assert(ref?.trim(), `Empty link in ${f}`);
      if (ref.startsWith('#') && !f.endsWith('.html')) return;
      const target = new URL(ref, base);
      if (target.origin !== config.baseUrl) {
        assert(!resource && /^(https?:|mailto:|tel:)$/.test(target.protocol), `External resource in ${f}: ${ref}`);
        return;
      }
      assert(target.pathname.startsWith(href('')), `Outside basePath in ${f}: ${ref}`);
      let name = decodeURIComponent(target.pathname.slice(href('').length));
      assert(!name.includes('\\') && !name.split('/').includes('..'), 'Invalid link');
      if (!name || name.endsWith('/')) name += 'index.html';
      const file = path.join(out, name);
      if (existsSync(file) && statSync(file).isDirectory()) name += '/index.html';
      assert(files.includes(name), `Broken link in ${f}: ${ref}`);
      if (target.hash && name.endsWith('.html')) {
        const $ = doc(name);
        const id = decodeURIComponent(target.hash.slice(1));
        assert($('[id]').toArray().some(n => $(n).attr('id') === id), `Broken anchor in ${f}: ${ref}`);
      }
    }
    if (/\.css$/i.test(f)) checkCss(source, link);
    if (!/\.(html|svg)$/i.test(f)) continue;
    const $ = f.endsWith('.html') ? doc(f) : load(source, { xml:true });
    assert(!$('base, iframe, embed, object, meta[http-equiv="refresh" i], [ping]').length, `Unexpected embed or redirect in ${f}`);
    $('*').each((_, el) => {
      const node = $(el);
      const name = el.name.toLowerCase();
      for (const [attr, value] of Object.entries(el.attribs)) {
        if (['src','poster','background','xlink:href','action','formaction'].includes(attr)) link(value,true);
        if (attr === 'href') link(value, !['a','area'].includes(name));
        if (['srcset','imagesrcset'].includes(attr)) {
          for (const item of value.split(',')) link(item.trim().split(/\s+/)[0], true);
        }
        if (attr === 'style') checkCss('a{' + value + '}', link);
        if (/^on/i.test(attr)) assert.fail('Unexpected event handler');
      }
      if (name === 'style') checkCss(node.text(), link);
      if (name === 'img') assert(node.attr('alt')?.trim() && node.attr('src'), `Missing image alt or src in ${f}`);
      if (name === 'script') assert(node.attr('type') === 'application/ld+json' || node.attr('src') === href('assets/copy.js'));
    });
    if (!f.endsWith('.html')) continue;
    const l = route.split('/')[0];
    assert.equal($('html').attr('lang'), tag[l] || tag.zh);
    assert.equal($('link[rel=canonical]').attr('href'), base, `Canonical mismatch in ${f}`);
    assert($('title').text() && $('meta[name=description]').attr('content'));
    for (const k of tag[l] ? [l] : langs) {
      assert($(`link[rel=alternate][type="application/atom+xml"][href="${url(k + '/feed.xml')}"]`).length,
        `Missing feed link in ${f}`);
    }
    for (const k of [...langs, 'x-default']) {
      const lang = k === 'x-default' ? 'en' : k;
      const alternate = tag[l] ? lang + route.slice(2) : lang + '/';
      const selector = `link[rel=alternate][hreflang="${tag[k] || k}"]`;
      assert.equal($(selector).length, 1, `Missing hreflang in ${f}`);
      assert.equal($(selector).attr('href'), url(alternate), `Wrong hreflang in ${f}`);
      if (tag[l]) {
        const peer = doc(htmlFile(alternate));
        assert.equal(peer(`link[hreflang="${tag[l]}"]`).attr('href'), base, `Missing return link to ${f}`);
      }
    }
    if (routes.get(route)) checkPaper($, routes.get(route), l);
    if (route.endsWith('/about/')) {
      const lines = read(local(`content/pages/about.${l}.md`)).split(/\r?\n/).filter(Boolean)
        .map(line => line.replace(/^(?:#+|-) /, ''));
      assert.deepEqual($('article h1,article h2,article p,article li').toArray().map(el => $(el).text()), lines, 'About text changed');
    }
  }
  const map = xml(get('sitemap.xml'), 'urlset', 'http://www.sitemaps.org/schemas/sitemap/0.9');
  assert.deepEqual(map('urlset > url > loc').toArray().map(el => map(el).text()).sort(),
    [...routes.keys()].filter(r => r !== '404.html').map(url).sort(), 'Incomplete sitemap');
  for (const l of langs) {
    const $ = xml(get(l + '/feed.xml'), 'feed', 'http://www.w3.org/2005/Atom');
    assert.equal($('feed > entry').length, list.length, 'Wrong feed count');
    list.forEach((p,i) => {
      const entry = $('entry').eq(i);
      assert.equal(entry.children('id').text(), url(routeOf(p,l)));
      const content = load(entry.children('content').text());
      const published = doc(htmlFile(routeOf(p,l)));
      assert.equal(content('.prose').text(), published('.prose').text(), 'Feed body differs from page');
      assert.equal(content('#bib').text(), citation(p,l).bib, 'Missing full text');
      assert.equal(content('figure').length, published('figure').length, 'Incomplete feed figures');
      content('img').each((j, el) => {
        const ref = published('img').eq(j).attr('src');
        assert.equal(content(el).attr('src'),new URL(ref,url(routeOf(p,l))).href, 'Wrong feed image URL');
      });
    });
  }
  return `Checked ${routes.size} HTML pages, ${list.length} bilingual posts, both Atom feeds and sitemap • OK`;
}
if (import.meta.main) console.log(check());
