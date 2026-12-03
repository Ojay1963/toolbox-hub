import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Run npm run audit:seo first against the intended local production build.
const report = JSON.parse(await readFile('qa-artifacts/seo/report.json', 'utf8'));
test('sitemap is available, uses the sitemap namespace, and has unique URLs', () => {
  assert.equal(report.sitemapStatus, 200);
  assert.equal(report.sitemapNamespace, true);
  assert.equal(report.counts.sitemapEntries, report.counts.uniqueSitemapEntries);
});
test('unknown route returns 404', () => assert.equal(report.invalidRouteStatus, 404));
test('every sitemap page returns indexable server HTML with its own canonical', () => {
  const problems = report.issues.filter(i => ['sitemap-non-200', 'sitemap-non-indexable', 'canonical-count', 'non-self-canonical'].includes(i.issue) && report.pages[i.path]?.inSitemap);
  assert.deepEqual(problems, []);
});
test('no server-rendered internal link points to a failed response', () => assert.deepEqual(report.brokenLinks, []));
test('generated primary and education tool pages are covered by the audit', () => {
  for (const source of ['/tools/[slug]', '/tools/education/[toolSlug]']) {
    assert.ok(report.routeSources[source].length > 0);
    for (const path of report.routeSources[source]) assert.ok(report.pages[path], `Missing ${path}`);
  }
});
