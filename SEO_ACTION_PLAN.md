# SEO action plan

## Search Console

1. Confirm the verified property covers `https://www.toolboxhubapp.com/`, and verify that production canonical tags, redirects, robots.txt and sitemap all use that origin.
2. Once the reviewed changes are deployed, open Sitemaps, submit `https://www.toolboxhubapp.com/sitemap.xml`, and inspect the fetch result and timestamp. If processing errors recur, compare the response, redirects, XML and server/CDN logs at the failure time.
3. Inspect representative URLs including Markdown Editor, PDF Bookmark Extractor, Date Difference Calculator and Image to PDF Converter. Compare live rendered HTML, indexing eligibility and Google-selected canonical. Request indexing selectively after substantive changes; do not repeatedly submit unchanged pages.
4. Monitor the indexing report and search performance over several weeks. A successful inspection or sitemap submission does not guarantee indexing or rankings.

## First 30 days

- Week 1: Verify production host and sitemap, crawl sitemap URLs and discoverable links, review analytics consent and check server logs.
- Week 2: Test PDF Bookmark Extractor and Date Difference Calculator end to end; correct examples, limitations, titles and descriptions using actual functionality.
- Week 3: Test Image to PDF and remaining high-opportunity tools, including file handling, privacy, format support and mobile usability.
- Week 4: Individually inspect the ten reported unindexed tools, fix verified issues and measure changes against a dated baseline. Review the image-compressor variant pages before changing their indexing or URLs.

## 90 days

- Month 1: Complete the technical and priority-page checks above and establish field performance baselines.
- Month 2: Improve internal links based on actual task relationships; write a small number of useful guides from validated user needs. Compare Search Console queries with the actual tools; candidate long-tail phrases in the request are not validated volume estimates.
- Month 3: Reassess index coverage, impressions, click-through rate, conversion and Core Web Vitals by page group. Improve pages with evidence of usefulness; avoid publishing near-duplicate landing pages.

Future work: add reliable per-page modification dates, automated route/metadata checks, accessibility and browser-based tool tests, a security review of URL fetching and file limits, and genuine localized versions before introducing hreflang. Keep advertising and additional analytics inactive until explicitly approved and consent requirements are addressed.

## Phase 2 next batch

Complete direct registry-to-manifest comparison and classify each noindexed tool against its actual implementation and configured service. Then individually test the seven priority tools, starting with PDF Bookmark Extractor, Date Difference Calculator and Image to PDF Converter. Inspect the six orphaned compressor variant pages and validate their claims before changing URLs or indexing. Use `PRODUCTION_READINESS.md` for network-enabled checks; local production-build results do not represent the deployed site.

## Continuation update

The six compressor variants now include the real compressor and disclose that a target size is not guaranteed. They remain outside the sitemap and are not linked through the server-rendered navigation; assess their distinct value and traffic before changing indexing. Priority tools received partial source review and targeted smoke tests as recorded in `TOOL_AUDIT_REPORT.md`; individual audits remain incomplete. Next: validate barcode behavior using mocks, test actual bookmark hierarchies and image formats, then review the ten unindexed pages.


The reported unindexed pages now have partial targeted smoke coverage; complete the remaining cases in TOOL_AUDIT_REPORT.md, especially HTTP/CORS behavior, DST, image output correctness and accessibility. Complete production verification and security review before considering the project ready.
