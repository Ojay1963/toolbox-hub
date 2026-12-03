# SEO audit

Audit date: 2026-12-03. This is a source-code audit, not a diagnosis of Google's indexing decisions. The Search Console figures supplied by the owner are historical observations; no live Search Console access or field Core Web Vitals data was available.

## Architecture

Next.js 16 App Router, React 19, TypeScript and Tailwind 4. `app/` contains server-rendered route templates, metadata routes and API routes; `lib/tools.ts` and `lib/education-tools.ts` are registries; `components/tools/` contains client tools. `proxy.ts` canonicalizes page requests. `next.config.ts` configures headers and bundling. Deployment is described as Vercel in README; actual production configuration was not verified. The project now has local SEO, schema, security and browser smoke-test scripts. Existing local uncommitted work was present before this audit.

## Findings

| Severity | Finding and affected files | Action |
| --- | --- | --- |
| High | `components/tool-page.tsx` displayed SEO research notes, keyword lists, and generic repeated benefits on tool pages, and placed several panels before the tool. | Removed the notes and repetitive panels; surfaced the tool earlier. Audit registry descriptions and tool-specific accuracy next. |
| High | `lib/seo.ts` and `proxy.ts` defaulted to the non-www host and could fall back to a deployment URL, despite the requested www canonical host. An explicit environment setting still takes precedence. | Updated fallback to www; verify production `NEXT_PUBLIC_SITE_URL` and hosting redirects. |
| Medium | `app/sitemap.ts` assigned the same arbitrary last-modified date to all entries. | Omitted lastmod until reliable per-page dates exist. |
| Medium | `app/robots.ts` blocked every query URL, potentially preventing crawlers from seeing canonical directives on duplicates. | Removed broad query restrictions; tracking parameters are handled by the existing proxy. |
| Medium | Breadcrumb JSON-LD on standard tools did not match visible category breadcrumbs. | Aligned the trail. |
| Medium | `app/layout.tsx` emitted an English alternate without a separate localized version. | Removed it. |
| Medium | `app/tools/image-compressor/[variant]/page.tsx` has separate landing pages without an embedded compressor and makes unverified size, preview, or service claims; some copy is region-specific. These routes are absent from the sitemap. | Verify actual compressor capabilities and rewrite or consolidate only after assessing their value and existing traffic. |
| Medium | Existing Google Analytics is loaded globally in `app/layout.tsx`; consent behavior and configured policy require review. | No tracking was added or changed. Review applicable consent and the existing privacy policy. |
| Medium | `lib/seo.ts` can emit hard-coded organization contact, article author and dates; verify against real editorial facts. | Validate each assertion and remove unsubstantiated schema values. |
| Medium | Several tool descriptions and generated FAQ/how-to content in `lib/tools.ts` are templated; capability and privacy accuracy varies by implementation. | Review priority and unindexed tools individually, including service-backed tools. |
| Medium | URL-fetching endpoints in `lib/server/tool-services.ts` contain private-host validation; DNS rebinding, redirects, limits and rate limiting need dedicated security testing. | Perform an adversarial security review before assuming protection is complete. |
| Medium | Metadata title generation adds repetitive suffixes, sometimes produces long titles, and may derive similar titles from the same action. | Measure duplicates against generated output and write accurate page-specific titles. |
| Low | Sitemap XML generation is registry-driven and excludes aliases/unavailable tools; production response, completeness, and Google fetch history remain unverified. | Validate production sitemap and hosting/CDN logs. |
| Low | Performance depends on client tool bundles, analytics, images and third-party scripts. No field LCP, INP or CLS measurements were collected. | Use Search Console Core Web Vitals and PageSpeed Insights on representative mobile URLs. |

## Indexing investigation

Successful fetch and self-canonical for Markdown Editor do not establish why Google excluded it. Similar descriptions, repeated template content, search demand, link discovery and tool usefulness are hypotheses, not confirmed causes. Start by checking rendered HTML, actual tool functionality and distinct content for the ten named URLs, then inspect the live Google-selected canonicals and page indexing reports. The stale sitemap read date or temporary processing error could reflect transient fetching, caching, redirects, or Search Console reporting; source inspection alone cannot identify the cause.

## Scope remaining

No comprehensive functional audit of all tools, production crawl, browser/mobile testing, dependency security audit, link graph analysis, or performance measurement was completed. The requested seven opportunity pages and ten unindexed pages require individual hands-on validation. Existing robots rules are not security controls; API authentication and SSRF protections need independent review.

## Phase 2 local crawl, 2026-12-03

The local production build manifest contains 334 prerender routes, including 328 page paths and six internal/asset routes. The build's 365 generation progress count is a different measure and should not be directly subtracted from sitemap entries. The latest local sitemap has 307 URLs; 21 generated page paths are excluded: three aliases redirect, one personal profile is intentionally noindexed, eleven tool pages are noindexed by existing rules or environment-dependent availability and require individual review, and six indexable compressor variants remain excluded pending editorial review. These classifications describe this local build and configuration only. The manifest maps 226 primary tool routes and 50 education routes from their static-parameter generators, plus six compressor variants; independent registry integrity checks remain outstanding.

The server-HTML crawler found 328 pages, zero broken internal link targets and no duplicate titles or descriptions among locally indexable pages. Six indexable variants were unreachable from the homepage using extracted HTML links. The earlier crawl found four additional indexable tool pages unreachable; a server-rendered category list now exposes all indexable tools in each category. Redirecting alias URLs were previously incorrectly counted as indexable by the first audit iteration and are now excluded. This is not a browser crawl or a guarantee that all possible dynamic routes were covered.

The profile inherited a homepage canonical and had no server-rendered H1 due to its local-storage loading state. Its layout now sets a self-canonical and noindex because it is a personal device-specific page. The tool finder inherited homepage metadata; it now has its own metadata and is in the sitemap. Verify both after deployment.

## Continuation findings

The barcode upload action was unnecessarily tied to camera capability; the scanner now separates detection and camera support. The PDF bookmark output could become stale after file replacement, and image-to-PDF previews could be revoked during reordering; both were corrected and partially smoke-tested. The six compressor variants previously lacked the actual tool and made unverified size claims; they now use the compressor and explain size limitations. Their indexability and discovery remain a separate editorial decision.


## Further Phase 2 continuation

Validated crop bounds, cron field ranges, meeting duration/workday ranges, and education ratio input; corrected random picker and cropper copy. Added mobile browser smoke tests for the ten reported unindexed routes; the HTTP checker received a route-render check only. See TOOL_AUDIT_REPORT.md for specific limitations. Local production build, typecheck, lint and five SEO tests passed; the SEO crawler inspected 328 paths and found no broken internal HTML links. Production and comprehensive accessibility, security, field performance and tool testing remain open.

## Security review: URL fetching requires follow-up

`lib/server/tool-services.ts` validates a hostname's resolved addresses in `normalizePublicHttpUrl`, but `fetchMobileFriendlyReport` later calls `fetchWithTimeout` on the URL using normal fetch redirect behavior. The validated DNS answer is not pinned to the subsequent connection, and redirect destinations are not independently checked by this code. Therefore DNS rebinding and redirects to private targets are credible SSRF paths unless blocked by external infrastructure; no production attack was attempted and deployment protections are unknown. This is a release-blocking risk until the direct server-side fetch is replaced with a design that binds validated addresses to connections and revalidates every redirect, or disabled. Screenshot-service redirect and DNS protections also require independent verification. Existing IP validation, rate limits, and robots.txt do not by themselves resolve these issues.


## Mobile URL-fetch follow-up

The previously identified direct fetch in `analyzeMobileFriendliness` has been removed locally. The checker now uses the PageSpeed viewport audit and reports missing audit data as unavailable. This removes that specific direct-fetch SSRF path; it does not validate the external screenshot service or prove the deployment is secure. See PRODUCTION_READINESS.md for outstanding restrictions.


## Screenshot response boundary

The local integration now refuses service redirects, caps image response size and read duration, checks PNG/JPEG/WebP content types and file signatures, and sends nosniff. External screenshot-service target fetching, DNS/redirect safety and deployment configuration remain unverified. Signature checks do not fully validate image contents.


## Structured-data follow-up

Removed the hard-coded article author and shared publication/modification dates because the article registry does not provide them. Removed the unverified founding date and fallback contact email; configured contact information is retained when present. Removed a WebSite SearchAction whose query parameter is not supported by the homepage. Inline JSON-LD now escapes less-than signs to prevent prematurely closing the script. Schema semantics, visible-content matching, and production validation still need broader review.

## Local performance baseline — 2026-12-03

A single local production-build run in headless Edge at 390 × 844, with the Google Tag Manager request blocked, measured the following encoded JavaScript resource bytes by browser Resource Timing after network idle: homepage 330,092 bytes (21 files), Date Difference Calculator 324,282 bytes (21 files), Image to PDF Converter 326,551 bytes (22 files), and Markdown Editor 343,775 bytes (22 files). Decoded HTML was respectively 550,310, 136,106, 140,883 and 147,416 bytes. These are local, unthrottled, single-run lab observations and do not measure real-user LCP, INP or CLS. Encoding, cache, device and network alter actual results. The sampled tool pages share a substantial JS baseline; tool router modules lazy-load category implementations, but further bundle attribution and repeatable before/after measurement are needed before changing the architecture.
