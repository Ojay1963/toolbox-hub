import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Audit a running production build. No JavaScript is executed; links in client-only UI are not visible.
const base = new URL(process.env.SEO_AUDIT_BASE_URL || 'http://localhost:3199');
const origin = process.env.SEO_AUDIT_CANONICAL_ORIGIN || 'https://www.toolboxhubapp.com';
const out = process.env.SEO_AUDIT_OUTPUT || 'qa-artifacts/seo';
const manifest = JSON.parse(await readFile('.next/prerender-manifest.json', 'utf8'));
const decode = (s = '') => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const attrs = tag => Object.fromEntries([...tag.matchAll(/([^\s=<>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m => [m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4])]));
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map(m => attrs(m[0]));
const text = s => decode(s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
const normalized = path => path.length > 1 ? path.replace(/\/+$/, '') : path;
const localPath = href => { try { const u = new URL(href, origin); if (u.origin !== origin && u.origin !== base.origin) return null; return normalized(u.pathname); } catch { return null; } };
async function request(path) {
  const chain = []; let url = new URL(path, base); let res;
  for (let i = 0; i < 8; i++) {
    res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
    if (![301,302,303,307,308].includes(res.status)) return { status: res.status, chain, url: url.toString(), type: res.headers.get('content-type'), xRobots: res.headers.get('x-robots-tag'), body: await res.text() };
    const location = res.headers.get('location'); chain.push({ status: res.status, location });
    if (!location) break; url = new URL(location, url);
    if (url.origin !== base.origin) return { status: res.status, chain, url: url.toString(), externalRedirect: true, body: '' };
  }
  return { status: res?.status ?? 0, chain, url: url.toString(), loopOrLimit: true, body: '' };
}
const sitemapResponse = await request('/sitemap.xml');
const sitemap = [...sitemapResponse.body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)].map(m => decode(m[1]));
const sitemapPaths = new Set(sitemap.map(localPath).filter(Boolean));
const generated = Object.keys(manifest.routes).filter(p => !p.startsWith('/_') && !/\.[a-z0-9]+$/i.test(p));
const queue = [...new Set([...generated, ...sitemapPaths, '/'])];
const seen = new Set(queue); const results = {}; let cursor = 0;
async function worker() {
  while (cursor < queue.length) {
    const path = queue[cursor++];
    try {
      const response = await request(path); const html = response.body; const meta = tags(html, 'meta'); const links = tags(html, 'link');
      const title = text(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
      const descriptions = meta.filter(m => m.name?.toLowerCase() === 'description').map(m => m.content);
      const robots = meta.filter(m => ['robots', 'googlebot'].includes(m.name?.toLowerCase())).map(m => `${m.name}:${m.content}`);
      const canonicals = links.filter(l => (l.rel || '').toLowerCase().split(/\s+/).includes('canonical')).map(l => l.href);
      const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => text(m[1]));
      const internalLinks = [...new Set(tags(html, 'a').map(a => a.href && localPath(a.href)).filter(p => p && !/\.[a-z0-9]+$/i.test(p)))];
      const schema = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(m => { try { return { valid: true, data: JSON.parse(m[1]) }; } catch { return { valid: false }; } });
      const indexable = response.status === 200 && response.chain.length === 0 && !/noindex/i.test(response.xRobots || '') && !robots.some(r => /(?:^|[:,\s])noindex\b/i.test(r));
      results[path] = { status: response.status, redirectChain: response.chain, redirectLimit: !!response.loopOrLimit, externalRedirect: !!response.externalRedirect, contentType: response.type, title, descriptions, canonicals, robots, h1, schemaValid: schema.every(s => s.valid), schemaCount: schema.length, internalLinks, indexable, inSitemap: sitemapPaths.has(path), htmlBytes: Buffer.byteLength(html) };
      for (const link of internalLinks) if (!seen.has(link) && !link.startsWith('/api/') && !link.startsWith('/_next/')) { seen.add(link); queue.push(link); }
    } catch (error) { results[path] = { error: String(error), inSitemap: sitemapPaths.has(path) }; }
  }
}
await Promise.all(Array.from({length: 8}, worker));
const groups = field => { const map = {}; for (const [p, r] of Object.entries(results)) { const v = field(r); if (v && r.indexable) (map[v] ??= []).push(p); } return Object.fromEntries(Object.entries(map).filter(([, a]) => a.length > 1)); };
const reachable = new Set(['/']); const pending = ['/']; while (pending.length) for (const link of results[pending.shift()]?.internalLinks || []) if (results[link] && !reachable.has(link)) { reachable.add(link); pending.push(link); }
const missing = generated.filter(p => !sitemapPaths.has(p));
const classifications = Object.fromEntries(missing.map(p => { const r = results[p] || {}; return [p, r.redirectChain?.length ? 'redirect' : /\/image-compressor\//.test(p) ? 'compressor variant: indexable but excluded; editorial review' : /^(\/profile|\/recommend)$/.test(p) ? 'utility page: inspect indexability and policy' : !r.indexable ? 'non-indexable or unavailable: inspect' : 'indexable exclusion: review']; }));
const issues = Object.entries(results).flatMap(([path,r]) => { const a=[]; if (r.error) a.push('request-error'); if (r.inSitemap && (r.status !== 200 || r.redirectChain?.length)) a.push('sitemap-non-200'); if (r.inSitemap && !r.indexable) a.push('sitemap-non-indexable'); if (r.indexable && !r.title) a.push('missing-title'); if (r.indexable && r.descriptions?.length !== 1) a.push('description-count'); if (r.indexable && r.h1?.length !== 1) a.push('h1-count'); if (r.indexable && r.canonicals?.length !== 1) a.push('canonical-count'); if (r.indexable && r.canonicals?.length === 1 && normalized(r.canonicals[0]) !== normalized(new URL(path,origin).href)) a.push('non-self-canonical'); if (r.internalLinks?.some(p => results[p]?.redirectChain?.length)) a.push('links-to-redirect'); if (r.schemaValid === false) a.push('invalid-json-ld'); if (r.redirectLimit) a.push('redirect-limit'); return a.map(issue=>({path,issue})); });
const brokenLinks = Object.entries(results).flatMap(([source,r]) => (r.internalLinks || []).filter(p => results[p] && (results[p].error || results[p].status >= 400)).map(target=>({source,target,status:results[target].status,error:results[target].error})));
const invalidRoute = await request('/this-route-should-not-exist-seo-audit');
const routeSources = Object.fromEntries(['/tools/[slug]', '/tools/education/[toolSlug]', '/tools/image-compressor/[variant]'].map(source => [source, Object.entries(manifest.routes).filter(([, entry]) => entry.srcRoute === source).map(([path]) => path)]));
const report = { invalidRouteStatus: invalidRoute.status, routeSources, generatedAt: new Date().toISOString(), base: base.origin, canonicalOrigin: origin, limitations: ['Server HTML only; JavaScript interactions, robots.txt semantics, schema vocabulary and external URLs are not validated.', 'Prerender manifest and discovered links do not prove coverage of every possible dynamic route.', 'No client-side navigation or external crawl is performed.'], counts: { generatedRoutes: Object.keys(manifest.routes).length, generatedPagePaths: generated.length, sitemapEntries: sitemap.length, uniqueSitemapEntries: new Set(sitemap).size, auditedPaths: Object.keys(results).length, indexablePaths: Object.values(results).filter(r=>r.indexable).length, generatedNotInSitemap: missing.length, unreachableIndexable: Object.entries(results).filter(([p,r])=>r.indexable&&!reachable.has(p)).length, brokenLinks: brokenLinks.length, issues: issues.length }, sitemapStatus: sitemapResponse.status, sitemapNamespace: /xmlns=["']http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9["']/.test(sitemapResponse.body), generatedExcluded: classifications, duplicateTitles: groups(r=>r.title), duplicateDescriptions: groups(r=>r.descriptions?.[0]), unreachableIndexable: Object.entries(results).filter(([p,r])=>r.indexable&&!reachable.has(p)).map(([p])=>p), brokenLinks, issues, pages: results };
await mkdir(out,{recursive:true}); await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
await writeFile(resolve(out,'summary.md'), `# Local SEO audit\n\nGenerated ${report.generatedAt}. Base: ${base.origin}. Server HTML only.\n\n\`\`\`json\n${JSON.stringify(report.counts,null,2)}\n\`\`\`\n\nSitemap HTTP ${report.sitemapStatus}; standard namespace: ${report.sitemapNamespace}.\n\n## Generated routes absent from sitemap\n\n${Object.entries(classifications).map(([p,c])=>`- ${p}: ${c}`).join('\n')}\n\n## Findings\n\n${issues.map(i=>`- ${i.path}: ${i.issue}`).join('\n') || '- None detected by these checks.'}\n\n## Duplicate titles\n\n${Object.entries(report.duplicateTitles).map(([v,p])=>`- ${v}: ${p.join(', ')}`).join('\n') || '- None.'}\n\n## Duplicate descriptions\n\n${Object.entries(report.duplicateDescriptions).map(([v,p])=>`- ${v}: ${p.join(', ')}`).join('\n') || '- None.'}\n\n## Unreachable indexable routes\n\n${report.unreachableIndexable.map(p=>`- ${p}`).join('\n') || '- None.'}\n\n## Broken internal links\n\n${brokenLinks.map(x=>`- ${x.source} → ${x.target} (${x.status || x.error})`).join('\n') || '- None.'}\n`);
console.log(JSON.stringify(report.counts,null,2)); console.log(`Reports: ${out}/summary.md and report.json`);
