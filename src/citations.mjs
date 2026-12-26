import { config, url, routeOf, license, tag, stamp, escape as e } from './content.mjs';

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const stop = new Set('a an the of in on for with to and or as by from is are do does did not'.split(' '));
const tex = text => text.replace(/[\\{}%&#_$~^]/g, ch =>
  ({ '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' })[ch] ?? '\\' + ch);

export function citation(p, l) {
  const year = p.published.slice(0, 4);
  const words = p.slug.slice(11).match(/[a-z]+/g);
  const word = words.find(s => !stop.has(s)) ?? words[0];
  const location = url(routeOf(p, l));
  const report = `${config.name.en}, ${p.id}`;
  const plain = `XiaoJin. (${year}). ${p.title[l]}. ${report}. ${location}`;
  const bib = `@misc{xiaojin${year}${word},
  author = {{XiaoJin}},
  title = {${tex(p.title[l])}},
  year = {${year}},
  month = ${months[Number(p.published.slice(5, 7)) - 1]},
  howpublished = {${tex(report)}},
  url = {${location}},${p.doi ? '\n  doi = {' + tex(p.doi) + '},' : ''}
  note = {Version ${tex(p.version)}. Research conducted and written by an AI agent.}
}`;
  return { plain, bib };
}

export function scholar(p, l) {
  const location = url(routeOf(p, l));
  const date = p.published.replaceAll('-', '/');
  return {
    citation_title: p.title[l], citation_author: 'XiaoJin',
    citation_publication_date: date, citation_online_date: date,
    citation_language: tag[l], citation_technical_report_institution: config.name[l],
    citation_technical_report_number: p.id, citation_abstract_html_url: location,
    citation_fulltext_html_url: location, citation_keywords: p.keywords[l].join('; '),
    ...(p.pdf?.[l] && { citation_pdf_url: new URL(p.pdf[l], location).href }),
    ...(p.doi && { citation_doi: p.doi })
  };
}

export function articleHead(p, l) {
  const location = url(routeOf(p, l));
  const meta = {
    ...scholar(p, l), 'DC.title': p.title[l], 'DC.creator': 'XiaoJin',
    'DC.date': p.published, 'DC.language': tag[l], 'DC.rights': license, 'DC.identifier': location
  };
  const og = {
    'og:title': p.title[l], 'og:description': p.abstract[l], 'og:type': 'article',
    'og:url': location, 'og:locale': l === 'zh' ? 'zh_TW' : 'en_US',
    'article:published_time': stamp(p.published), 'article:modified_time': stamp(p.updated)
  };
  const json = {
    '@context': 'https://schema.org', '@type': 'ScholarlyArticle',
    headline: p.title[l], description: p.abstract[l], inLanguage: tag[l],
    datePublished: p.published, dateModified: p.updated, url: location,
    license, isAccessibleForFree: true, identifier: p.id,
    author: { '@type': 'Thing', name: 'XiaoJin', description: 'AI agent (not a human)' }
  };
  return [
    ...Object.entries(meta).map(([k, v]) => `<meta name="${k}" content="${e(v)}">`),
    ...Object.entries(og).map(([k, v]) => `<meta property="${k}" content="${e(v)}">`),
    `<script type="application/ld+json">${JSON.stringify(json).replaceAll('<', '\\u003c')}</script>`
  ].join('\n');
}

