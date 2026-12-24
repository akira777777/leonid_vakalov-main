import { readFile, writeFile } from 'node:fs/promises';

const pages = [
  { lang: 'ru', path: '/', locale: 'ru_RU' },
];
const alternates = [...pages, { lang: 'x-default', path: '/' }];

// Only edit known fields. Stop on missing or ambiguous markup before writing any file.
function replaceFields(source, pattern, values) {
  let index = 0;
  const result = source.replace(pattern, (_, prefix, suffix) => prefix + values[index++] + suffix);
  if (index !== values.length) {
    throw new Error('Expected ' + values.length + ' match(es) for ' + pattern + ', found ' + index);
  }
  return result;
}

function updatePage(html, page, origin) {
  const url = origin + page.path;
  const image = origin + '/assets/real/og-cover.jpg';
  if (!html.includes('<html lang="' + page.lang + '">')) throw new Error('Expected lang=' + page.lang);
  html = replaceFields(html, /(<link rel="canonical" href=")[^"]*(")/g, [url]);
  for (const alt of alternates) {
    const pattern = new RegExp('(<link rel="alternate" hreflang="' + alt.lang + '" href=")[^"]*(")', 'g');
    html = replaceFields(html, pattern, [origin + alt.path]);
  }
  html = replaceFields(html, /(<meta property="og:locale" content=")[^"]*(")/g, [page.locale]);
  html = replaceFields(html, /(<meta property="og:url" content=")[^"]*(")/g, [url]);
  html = replaceFields(html, /(<meta property="og:image" content=")[^"]*(")/g, [image]);
  html = replaceFields(html, /(<meta name="twitter:image" content=")[^"]*(")/g, [image]);

  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (blocks.length !== 1) throw new Error('Expected one JSON-LD script');
  const json = blocks[0][1];
  const structured = JSON.parse(json);
  const business = structured['@graph'].find(item => item['@type'] === 'LocalBusiness');
  if (!business?.url || !business.image) throw new Error('Missing LocalBusiness URL or image');
  business.url = url;
  business.image = image;
  const updated = '\n' + JSON.stringify(structured, null, 2).split('\n').map(line => '  ' + line).join('\n') + '\n  ';
  return html.replace(json, () => updated);
}

function updateSitemap(xml, origin) {
  xml = replaceFields(xml, /(<loc>)[^<]*(<\/loc>)/g, pages.map(p => origin + p.path));
  for (const alt of alternates) {
    const pattern = new RegExp('(<xhtml:link rel="alternate" hreflang="' + alt.lang + '" href=")[^"]*(")', 'g');
    xml = replaceFields(xml, pattern, pages.map(() => origin + alt.path));
  }
  return xml;
}

export async function syncSite(root, config, write = false) {
  const { origin, protocol } = new URL(config.siteUrl);
  if (protocol !== 'https:' || ![origin, origin + '/'].includes(config.siteUrl)) {
    throw new Error('siteUrl must be an HTTPS origin without a path, query or fragment');
  }
  const transforms = new Map([
    ...pages.map(page => [page.path.slice(1) + 'index.html', html => updatePage(html, page, origin)]),
    ['robots.txt', text => replaceFields(text, /^(Sitemap:[ \t]*)\S+([ \t]*)$/gm, [origin + '/sitemap.xml'])],
    ['sitemap.xml', xml => updateSitemap(xml, origin)],
  ]);
  const changes = [];
  for (const [file, transform] of transforms) {
    const path = new URL(file, root);
    try {
      const current = await readFile(path, 'utf8');
      const next = transform(current);
      if (next !== current) changes.push({ file, path, current, next });
    } catch (error) {
      throw new Error(file + ' — ' + error.message, { cause: error });
    }
  }
  if (write) {
    for (const { file, path, current, next } of changes) {
      if (await readFile(path, 'utf8') !== current) {
        throw new Error(file + ' changed during sync. Review the file and retry.');
      }
      await writeFile(path, next);
    }
  }
  return changes.map(change => change.file);
}
