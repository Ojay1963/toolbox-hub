# Tool audit report

No individual tool has yet completed the full requested functional, invalid-input, accessibility, mobile and privacy audit. The local SEO crawler tests page HTML and links, not interactive behavior. Targeted browser smoke tests and source review are documented below.

The compressor variants remain indexable but absent from the local sitemap. They now embed the compressor; their distinct value and indexing still require review.

## Phase 2 continuation — 2026-12-03

| Tool | Findings and changes | Verification and remaining work |
| --- | --- | --- |
| Image to PDF Converter | Reviewed JPG/PNG/WebP selection, local PDF creation and reordering. Fixed preview URLs being revoked on every reorder. | Mobile-sized Edge smoke test: two PNGs, reorder, previews still loaded, PDF generated. Test other formats, invalid inputs, downloaded content and large files. |
| PDF Bookmark Extractor | Fixed old output/error remaining after selecting a different file. Replaced obsolete future-tense content with actual local outline behavior. | Mobile-sized Edge smoke test: PDF without bookmarks, invalid PDF, clearing stale output. Test nested real bookmarks, encrypted PDFs and downloads/copy. |
| Date Difference Calculator | Uses absolute calendar-day difference and weeks. | Mobile-sized Edge smoke test: 2024-02-28 to 2024-03-01 gives two days. Review reverse dates, invalid inputs, descriptions and accessibility. |
| Secret Key Generator | Uses browser crypto for 16–128-character hexadecimal or Base64URL strings. Corrected obsolete future-tense description. | Mobile-sized Edge smoke test confirms output appears; entropy, format boundaries, invalid values and accessibility need further tests. |
| Random Color Generator | Produces five random hex colors; corrected inaccurate single-color and RGB claims in primary description and steps. | Mobile-sized Edge smoke test confirms output appears. Review remaining FAQs, contrast and output formats. |
| Barcode Scanner | Upload scanning was incorrectly disabled if camera access was unavailable. Split detector and camera support checks and ensure image bitmaps close on detection errors. | Source review only; detector/camera behavior and compatibility need browser tests with controlled mocks and hardware. |
| Webpage Source Viewer | Browser fetch is subject to cross-origin restrictions; no change made. | Source review only; test accessible and blocked URLs, invalid input, accessibility and privacy. |

## Compressor variants

All six existing variant routes now embed the actual browser-side compressor. Removed country-specific examples, unverified live estimates and unsupported target-size promises. The page explains that a target may not be achievable and PNG quality adjustments can be ineffective. Existing URLs and sitemap inclusion decisions remain unchanged. A 390px-wide Edge smoke test compressed one PNG on the 100 KB route; test the other routes, formats, file size limits and keyboard/screen-reader access before considering this audit complete.

These smoke tests do not establish full functionality, WCAG compliance, actual Google indexing, privacy of every dependency, or performance under load. The ten unindexed tools have not yet received their individual reviews.


## Reported unindexed tools ? targeted checks

| Tool | Source findings and targeted local verification | Remaining work |
| --- | --- | --- |
| Image Cropper Pro | Added whole-pixel and bounds validation; mobile Edge smoke tested invalid bounds and a valid PNG. | Test presets, file changes, accessibility, other formats and large files. |
| Image Grayscale Converter | Canvas filter supports adjustable strength. Mobile smoke generated PNG output. | Verify pixel values, transparency and invalid files. |
| Image Rotator | Supports 90, 180 and 270 degrees. Mobile smoke generated PNG output. | Verify dimensions and pixel orientation for non-square images, other formats and stale output. |
| Ratio Calculator | Education route simplifies integer ratios; added explicit invalid input for decimals and 0:0. Mobile smoke tested 4:8, 0:0 and decimal input. | Clarify remaining registry claims about scaling; test negative and large values, keyboard and screen readers. |
| HTTP Status Code Checker | Browser-fetch implementation has CORS limitations. Route rendered in local browser. | Test permitted, blocked and invalid URLs with controlled mocks. |
| Markdown Editor | Local preview and HTML generation; smoke checked a heading. | Test markup edge cases, sandboxing, keyboard and mobile overflow. |
| Sentence Counter | Estimates sentence boundaries and updates locally. Smoke checked text input renders. | Assert exact count and multilingual/abbreviation edge cases. |
| Meeting Time Finder | Added integer and range checks for duration and workday hours. Mobile smoke checked invalid duration and hours. | Check DST transitions, overlap accuracy, date boundaries and accessibility. |
| Wheel Spinner Random Picker | Actual tool is a text selection picker with deduplication, not a visual wheel; corrected registry copy. Smoke tested empty input and two choices. | Review naming/search intent and test distribution without claiming randomness guarantees. |
| Cron Expression Generator | Added integer/range validation including weekday. Smoke tested daily output and invalid weekday. | Test all modes, validation boundaries, timezone expectations and accessibility. |

No claim is made that these changes explain Google indexing decisions. These are limited smoke tests, not comprehensive individual audits.

## Additional targeted checks

Secret Key Generator: 15 and blank lengths show an announced error; a 16-character hex result matched the expected format in a mobile-sized Edge smoke test. Further boundary, randomness, and accessibility testing remains. Image Rotator and Image Grayscale Converter: selecting a replacement PNG now removes the previous download; additional formats, output pixels and race conditions remain to be tested. Error notices use an alert role, but this alone does not establish screen-reader accessibility.
