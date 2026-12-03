# SEO regression checks

1. Run `npm run build`.
2. Start the production server: `npm run start -- -p 3199`.
3. In another terminal run `npm run audit:seo`, then `npm run test:seo`.
4. Inspect `qa-artifacts/seo/summary.md` and `qa-artifacts/seo/report.json`. This folder is git-ignored; preserve reports elsewhere when sharing them.

`SEO_AUDIT_BASE_URL` selects another running server and `SEO_AUDIT_CANONICAL_ORIGIN` sets the expected origin; default is localhost:3199 and the production www origin. The audit starts with generated page paths and sitemap paths, follows server-rendered internal links, and reports metadata, redirects, indexability, simple JSON-LD parsing, sitemap inclusion and link reachability. It checks an unknown route. The tests assert basic sitemap and URL invariants.

The crawler does not execute JavaScript or validate full structured-data vocabulary, robots semantics, external links, canonical link targets, XML schema, mobile rendering, tool correctness or security. Registry comparison uses the generated route manifest populated by `generateStaticParams`, not direct independent registry enumeration. Dynamic routes absent from the manifest and navigation may be missed. Link reachability is based only on ordinary links in fetched HTML; investigate all findings before changing indexing. A successful check does not prove Google will index a page.

## Priority-tool smoke checks

With the built production server running on port 3199, run `npm run test:priority-smoke`. Set `BROWSER_PATH` to a compatible Chromium/Edge executable if the default Windows Edge path is unavailable; `SEO_AUDIT_BASE_URL` can select another local server. The smoke test uses a 390px viewport and checks date leap-year math, that key/color output appears, PDF bookmark empty/invalid/stale states, one PNG compressor flow and image-to-PDF reordering. It does not cover all inputs or validate generated secrets, all PDFs, barcode camera support or accessibility.


Run `npm run test:unindexed-smoke` against the local production server to exercise the reported unindexed pages at a 390px viewport. It requires Edge at the default Windows location or `BROWSER_PATH`. Tests are narrowly scoped; the HTTP checker only has a route-render check.


Run `npm run test:security` with Node 24 or newer to test mobile-report behavior and the source-level restriction to the fixed PageSpeed endpoint. These checks do not test the external screenshot service or prove general SSRF safety.


`npm run test:security` also tests screenshot content-type/signature rejection, declared and streamed size limits, and the source configuration that prevents following screenshot-service redirects. The body timeout is also checked with a simulated clock and stream; actual network/service behavior still requires integration testing.


Run `npm run test:schema` with Node 24 or newer to check that unsupported schema assertions are absent and inline JSON-LD serialization escapes less-than signs. These checks do not validate all schema semantics or Google rich-result eligibility.

The priority browser smoke test also checks invalid secret lengths and a 16-character hex result. The unindexed-tool smoke test verifies that the rotator and grayscale filter clear a previous download when another image is selected.

Run `npm run test:availability` against the local production server to check that five known placeholders return 404 and do not appear as directory links or sitemap entries, while a working tool remains available. This test does not verify every external service or its production configuration.
