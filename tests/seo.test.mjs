import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access, stat } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'parse5';

// Run after npm run build. Inspect generated HTML, not source templates.
const root = 'apps/claimguardians-web/dist';
const origin = 'https://allclaimguardians.com';
const nodes = n => [n, ...(n.childNodes || []).flatMap(nodes)];
const attr = (n, key) => n.attrs?.find(a => a.name === key)?.value;
const text = n => n.nodeName === '#text' ? n.value : (n.childNodes || []).map(text).join(' ');
const clean = s => s.replace(/\s+/g, ' ').trim();
const pages = new Map();
for (const f of (await readdir(root, { recursive: true })).filter(f => f.endsWith('.html'))) {
  const url = '/' + f.replaceAll('\\', '/').replace(/index.html$/, '');
  const html = await readFile(path.join(root, f), 'utf8');
  const all = nodes(parse(html));
  const schemas = all.filter(n => n.tagName === 'script' && attr(n, 'type') === 'application/ld+json')
    .flatMap(n => { const s = JSON.parse(text(n)); return s['@graph'] || [s]; });
  pages.set(url, { all, schemas, html, noindex: all.some(n => n.tagName === 'meta' && attr(n, 'name') === 'robots' && attr(n, 'content')?.includes('noindex')) });
}
const indexable = [...pages].filter(([, p]) => !p.noindex);

test('public pages avoid unsupported settlement and universal expense promises', () => {
  const unsupported = /(?:forc(?:e|es|ed) (?:your |the )?(?:insur|full|complete)|zero upfront cost|no recovery,? no fee|no-recovery,? no-fee|reversed hundreds|advance all costs|pay in full|maximum (?:financial )?settlement|free (?:property |roof )?inspection)/i;
  for (const [url, p] of indexable) {
    const visible = clean(text(parse(p.html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ''))));
    assert.doesNotMatch(visible, unsupported, url);
  }
});

test('sitemap lists exactly the indexable canonical pages', async () => {
  const xml = await readFile(path.join(root, 'sitemap-0.xml'), 'utf8');
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert.equal(new Set(urls).size, urls.length);
  assert.deepEqual(urls.toSorted(), indexable.map(([url]) => origin + url).toSorted());
  for (const [url, p] of indexable) {
    const canonicals = p.all.filter(n => n.tagName === 'link' && attr(n, 'rel') === 'canonical');
    assert.equal(canonicals.length, 1, url);
    assert.equal(attr(canonicals[0], 'href'), origin + url);
  }
  for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const lastmod = match[1].match(/<lastmod>(.*?)<\/lastmod>/)?.[1];
    assert.ok(lastmod && /^2026-(10-19|11-18|11-19|11-25|12-03|12-07)(T.*)?$/.test(lastmod), 'Stable content modification date required');
  }
});

test('claim guides render the requested first step and keep flood routing specific to exterior water', () => {
  const home = '/resources/how-to-file-a-homeowners-insurance-claim/';
  const water = '/resources/water-damage-insurance-claim/';
  const flood = '/resources/how-to-file-a-flood-insurance-claim/';
  const openings = [
    [home, 'How to start your home insurance claim', 'home-claim-first-call'],
    [water, 'Water damage insurance claim checklist', 'water-source-comparison'],
    [flood, 'Who to contact to start a flood insurance claim', 'flood-claim-contact'],
  ];
  for (const [url, title, openingId] of openings) {
    const { all } = pages.get(url);
    assert.deepEqual(all.filter(n => n.tagName === 'h1').map(n => clean(text(n))), [title]);
    const article = all.find(n => n.tagName === 'article');
    const firstSection = nodes(article).find(n => n.tagName === 'section');
    assert.equal(attr(firstSection, 'aria-labelledby'), openingId);
    const firstNodes = nodes(firstSection);
    assert.ok(firstNodes.every(n => n.tagName !== 'astro-island' && n.tagName !== 'script'));
    assert.ok(firstNodes.every(n => attr(n, 'href') !== '/free-claim-review/'));
  }

  const floodLinks = pages.get(water).all.filter(n => n.tagName === 'a' && attr(n, 'href') === flood);
  assert.equal(floodLinks.length, 1);
  const scenario = floodLinks[0].parentNode.parentNode;
  assert.equal(clean(text(nodes(scenario.parentNode).find(n => n.tagName === 'strong'))), 'Water rising from outside');
});

test('internal links and fragments resolve, and every indexable page is reachable from home', async () => {
  const graph = new Map();
  for (const [url, p] of pages) {
    graph.set(url, []);
    for (const a of p.all.filter(n => n.tagName === 'a' && attr(n, 'href'))) {
      const target = new URL(attr(a, 'href'), origin + url);
      if (target.origin !== origin) continue;
      const destination = pages.get(target.pathname);
      if (!destination) {
        const entry = await stat(path.join(root, decodeURIComponent(target.pathname)));
        assert.ok(entry.isFile(), url + ': link requires a redirect: ' + target.pathname);
        continue;
      }
      graph.get(url).push(target.pathname);
      if (target.hash) assert.ok(destination.all.some(n => attr(n, 'id') === decodeURIComponent(target.hash.slice(1))), url + ': ' + target.href);
    }
  }
  const reached = new Set(['/']);
  for (const url of reached) for (const next of graph.get(url) || []) reached.add(next);
  for (const [url] of indexable) assert.ok(reached.has(url), 'Orphan page: ' + url);
});

test('priority claim pages have descriptive links inside related content', () => {
  const routes = [
    ['/resources/claim-review-guide/', '/resources/'],
    ['/resources/claim-review-guide/', '/service-areas/west-palm-beach/'],
    ['/resources/', '/resources/what-is-a-public-adjuster/#verify-adjuster-license'],
    ['/resources/what-is-a-public-adjuster/', '/services/'],
    ['/resources/roof-damage-insurance-claim/', '/service-areas/boca-raton/'],
    ['/resources/how-to-file-a-homeowners-insurance-claim/', '/resources/how-to-read-an-insurance-claim-estimate/'],
    ['/resources/water-damage-insurance-claim/', '/services/mold-claims/'],
    ['/services/denied-claims/', '/resources/home-insurance-claim-denied/'],
    ['/services/denied-claims/', '/resources/how-to-read-an-insurance-claim-estimate/'],
    ['/resources/recoverable-depreciation/', '/resources/how-to-read-an-insurance-claim-estimate/'],
    ['/resources/supplemental-homeowners-insurance-claim/', '/resources/how-to-read-an-insurance-claim-estimate/'],
    ['/resources/how-to-read-an-insurance-claim-estimate/', '/services/denied-claims/'],
    ['/services/fire-damage/', '/service-areas/los-angeles/'],
    ['/services/water-damage/', '/resources/water-damage-insurance-claim/'],
    ['/services/water-damage/', '/service-areas/miami/'],
    ['/service-areas/los-angeles/', '/services/fire-damage/'],
    ['/service-areas/west-palm-beach/', '/services/hurricane-damage/'],
  ];
  for (const [from, to] of routes) {
    const link = pages.get(from).all.find(node => {
      if (node.tagName !== 'a' || attr(node, 'href') !== to) return false;
      let inParagraph = false;
      for (let parent = node.parentNode; parent; parent = parent.parentNode) {
        if (parent.tagName === 'p') inParagraph = true;
        if (parent.tagName === 'main') return inParagraph;
      }
      return false;
    });
    assert.ok(link, `${from} must link to ${to} in a content paragraph`);
    assert.ok(clean(text(link)).split(' ').length > 2, `${from} must use a descriptive anchor for ${to}`);
  }
});

test('structured data keeps one company identity, valid service providers and visible FAQ content', () => {
  for (const [url, p] of pages) {
    if (url === '/__forms.html') continue;
    const companies = p.schemas.filter(s => s['@type'] === 'LocalBusiness');
    assert.equal(companies.length, 1, url);
    assert.equal(companies[0]['@id'], origin + '/#organization');
    assert.equal(companies[0].email, 'home@allclaimguardians.com');
    assert.equal(companies[0].address.addressLocality, 'Weston');
    const visible = clean(text(parse(p.html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ''))));
    for (const s of p.schemas) {
      if (s['@type'] === 'Service') assert.equal(s.provider['@id'], origin + '/#organization', url);
      if (s['@type'] === 'FAQPage') for (const q of s.mainEntity) {
        assert.ok(visible.includes(clean(q.name)), url + ': hidden question');
        assert.ok(visible.includes(clean(q.acceptedAnswer.text)), url + ': different answer');
      }
      if (s['@type'] === 'BreadcrumbList') s.itemListElement.forEach((item, i) => {
        assert.equal(item.position, i + 1, url);
        if (item.item) assert.ok(pages.has(new URL(item.item).pathname), url + ': breadcrumb target');
      });
    }
  }
});

test('robots permits public content and utility pages carry noindex', async () => {
  const robots = await readFile(path.join(root, 'robots.txt'), 'utf8');
  assert.match(robots, /User-agent: \*\s+Allow: \//);
  assert.match(robots, /Sitemap: https:\/\/allclaimguardians.com\/sitemap-index.xml/);
  assert.doesNotMatch(robots, /^Disallow:\s*\/\s*$/m);
  for (const url of ['/404.html', '/__forms.html', '/free-claim-review/thank-you/']) assert.ok(pages.get(url).noindex, url);
});

test('redirects cover index aliases and sitemap without loops or nonexistent targets', async () => {
  const rules = (await readFile(path.join(root, '_redirects'), 'utf8')).split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#')).map(l => l.trim().split(/\s+/));
  const sources = new Set();
  for (const [from, to, status] of rules) {
    assert.ok(!sources.has(from), 'Duplicate redirect: ' + from); sources.add(from);
    assert.notEqual(from, to); assert.equal(status.replace('!', ''), '301');
    if (!pages.has(to)) await access(path.join(root, to));
    assert.ok(!rules.some(([source]) => source === to), 'Redirect chain: ' + from);
  }
  for (const [url] of pages) if (url.endsWith('/')) assert.ok(sources.has(url + 'index.html'), url);
});
