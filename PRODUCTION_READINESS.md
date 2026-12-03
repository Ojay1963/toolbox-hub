# Phase 2 progress and production readiness

## Progress checklist

- [x] Review prior documentation and current worktree; preserve existing changes.
- [x] Create a repeatable local server-HTML audit and reports.
- [x] Fix confirmed category discovery gap and utility-page metadata.
- [ ] Complete a comprehensive technical audit: verify registry integrity directly, XML against a real XML parser/schema, dynamic/non-prerendered pages, rendered browser DOM, structured-data semantics and all exclusions.
- [ ] Verify production externally. Both local curl and the available web tool could not reach the site in this environment. No production deployment state has been inferred.
- [ ] Individually test the seven priority tools and ten reported unindexed tools.
- [ ] Audit and improve compressor variants, content, security, accessibility and performance.
- [ ] Complete representative browser tests, security tests and remaining regression coverage.

## Production prerequisites

Verify `NEXT_PUBLIC_SITE_URL` in the actual deployment equals `https://www.toolboxhubapp.com` without disclosing secrets. The local `.env.local` setting matches this origin; this does not establish the production setting. Check build configuration, environment-dependent tool availability, redirects, sitemap and robots responses before deploying. Audit claims about analytics consent and server-side processing against the actual deployment. Obtain owner approval before deployment.

Reproducible read-only checks from a network-enabled machine:

```sh
curl -sSIL https://toolboxhubapp.com/
curl -sSIL https://www.toolboxhubapp.com/
curl -sSI https://www.toolboxhubapp.com/sitemap.xml
curl -sS https://www.toolboxhubapp.com/robots.txt
curl -sSI https://www.toolboxhubapp.com/tools/markdown-editor
curl -sSI https://www.toolboxhubapp.com/this-route-should-not-exist-seo-audit
```

Check redirect chains, HTTP status, content-type, cache headers, and HTML canonical/robots tags. Do not use intrusive tests against production.

## Rollback

Retain the deployed version and environment configuration before an approved release. If a regression appears, roll back through the existing hosting provider to the prior known-good version and recheck routing and environment settings. No deployment or infrastructure change was made in this phase.

## Security review status

The mobile checker no longer directly fetches the user-supplied target. It obtains the viewport audit from the existing PageSpeed report and displays an unavailable result if the audit is missing. Local regression tests cover the report and check the source-level network boundary. This removes the specific direct-fetch path previously identified, but does not establish that all URL services are safe.

The configured screenshot service receives a user-supplied target URL. Its own DNS resolution, redirects, private-network access, authentication and resource limits are outside this repository and remain unverified. Keep this service disabled until those protections and the deployment's network boundaries are independently verified. No production security test was performed. Other API/file handling and dependency security reviews are also incomplete.


The local screenshot response boundary rejects redirects from the configured service and validates response type, signature and size, but these measures do not constrain destinations fetched by the external service. Verify its network isolation, DNS rebinding and redirect handling before enabling it in production.


Structured-data follow-up removed unsupported author/date, founding date and fallback contact claims, and the unsupported search action. Validate production output after an approved deployment. A simulated-clock unit test now covers screenshot-body timeout cancellation; external screenshot-service and real network behavior remain unverified.

## Live verification after GitHub deployment

On 2026-12-03, read-only HTTP checks against the public site showed: the www HTTPS homepage, robots.txt, sitemap.xml, Markdown Editor, and 100 KB compressor variant returned 200; a deliberately invalid route returned 404. The sitemap response was application/xml, contained the standard namespace and 307 unique www HTTPS URLs (a full XML schema validation was not performed). robots.txt references the expected sitemap. The inspected homepage and tool pages had one H1 and correct www canonical links. The compressor page contained the new size-limit explanation, confirming that change is live.

HTTP non-www redirects first to HTTPS non-www (308), then to www HTTPS (307). HTTPS non-www redirects to www HTTPS with 307. Both reach the preferred origin; review the hosting redirect configuration if a permanent single-hop canonical redirect is desired. The source of these hosting-level redirects was not verified. No broad production crawl, interactive-tool validation, screenshot-service security test or deployment-environment inspection was performed.
