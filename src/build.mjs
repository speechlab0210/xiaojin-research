import { rmSync } from 'node:fs';
import path from 'node:path';
import { load } from 'cheerio';
import { config, docs, postsDir, posts, routeOf, stamp, escape as e, url, tag, langs, local } from './content.mjs';
import { write, styles, resolver } from './assets.mjs';
import { article, aboutPage, home, listing, missing } from './pages.mjs';

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
function entry(p, l, body) {
  const link = url(routeOf(p,l));
  const $ = load(body, {}, false);
  $('button, [role=status]').remove();
  for (const attr of ['src', 'href']) {
    $('[' + attr + ']').each((_, el) => {
      $(el).attr(attr, new URL($(el).attr(attr), link).href);
    });
  }
  return `<entry>
<id>${link}</id><link rel="alternate" href="${link}"/>
<title>${e(p.title[l])}</title><summary>${e(p.abstract[l])}</summary>
<published>${stamp(p.published)}</published><updated>${stamp(p.updated)}</updated>
<content type="html" xml:base="${link}">${e($.html())}</content>
</entry>`;
}
function feed(l, list, entries) {
  const updated = list.map(p => p.updated).sort().at(-1) || config.emptyFeedDate;
  return xml + `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${tag[l]}">
<title>${e(config.name[l])}</title><id>${url(l + '/')}</id>
<link rel="self" href="${url(l + '/feed.xml')}"/><link rel="alternate" href="${url(l + '/')}"/>
<author><name>XiaoJin</name></author><updated>${stamp(updated)}</updated>
${entries.join('\n')}
</feed>\n`;
}

export function build(folder = postsDir, out = docs) {
  // Only disposable, private test builds may use a non-production source.
  out = path.resolve(out);
  if (out !== docs && !out.startsWith(local('.tmp') + path.sep)) {
    throw Error('Build destination must be docs/ or a test directory');
  }
  if (out === docs && folder !== postsDir) throw Error('Only content/posts can populate docs');
  const list = posts(folder);
  rmSync(out, { recursive: true, force: true });
  const locations = [];
  function page(route, html, updated) {
    write(out, route + 'index.html', html);
    locations.push(`<url><loc>${url(route)}</loc>${updated ? '<lastmod>' + updated + '</lastmod>' : ''}</url>`);
  }
  write(out, '.nojekyll', '');
  styles(out);
  page('', home(list));
  for (const l of langs) {
    page(l + '/', listing(l, list));
    page(l + '/about/', aboutPage(l));
    const entries = [];
    for (const p of list) {
      const route = routeOf(p, l);
      const rendered = article(p, l, resolver(p, path.join(out, route)));
      page(route, rendered.page, p.updated);
      entries.push(entry(p, l, rendered.body));
    }
    write(out, l + '/feed.xml', feed(l, list, entries));
  }
  write(out, 'sitemap.xml', xml + `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations.join('\n')}\n</urlset>\n`);
  write(out, 'robots.txt', `User-agent: *\nAllow: /\nSitemap: ${url('sitemap.xml')}\n`);
  write(out, '404.html', missing());
  return list.length;
}
if (import.meta.main) {
  const count = build();
  console.log(`Built docs/ • ${count} bilingual posts, ${6 + count * 2} HTML pages, 2 Atom feeds, 1 sitemap`);
}
