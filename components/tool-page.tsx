import Link from "next/link";
import { ShareButton } from "@/components/engagement/share-button";
import { ToolRating } from "@/components/engagement/tool-rating";
import { ToolTracker } from "@/components/engagement/tool-tracker";
import { UsageCounter } from "@/components/engagement/usage-counter";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { ToolRenderer } from "@/components/tools/tool-renderer";
import { AdPlaceholder } from "@/components/ui/ad-placeholder";
import { CategorySidebar } from "@/components/ui/category-sidebar";
import { FaqList } from "@/components/ui/faq-list";
import { RelatedTools } from "@/components/ui/related-tools";
import { Section } from "@/components/ui/section";
import { shouldIndexTool, type ToolDefinition } from "@/lib/tools";

export function ToolPage({
  tool,
  relatedTools,
  categoryPopularTools,
  categoryRecentTools,
}: {
  tool: ToolDefinition;
  relatedTools: ToolDefinition[];
  categoryPopularTools: ToolDefinition[];
  categoryRecentTools: ToolDefinition[];
}) {
  const categoryLabel = tool.category.replace(/-/g, " ");
  const isPubliclyActive = shouldIndexTool(tool);
  const priorityContent = priorityToolContent[tool.slug];
  const visiblePeopleAlsoSearchFor = tool.peopleAlsoSearchFor.filter(
    (item) => !item.href || shouldIndexTool(item.href.replace("/tools/", "")),
  );
  return (
    <div className="site-shell mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
        <CategorySidebar
          activeCategory={tool.category}
          title="Browse Categories"
          description="Use the category menu to move between sections without starting over."
        />
        <div className="min-w-0 grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-8">
            <section className="site-hero app-panel rounded-[2rem] p-6 sm:p-8">
              <Breadcrumbs
                items={[
                  { name: "Home", href: "/" },
                  { name: categoryLabel, href: `/category/${tool.category}` },
                  { name: tool.name, href: `/tools/${tool.slug}` },
                ]}
              />
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-[color:var(--soft)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--primary-dark)]">
                  Tool workspace
                </span>
                <span className="rounded-full bg-[color:var(--surface-alt)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                  {categoryLabel}
                </span>
              </div>
              <ToolTracker slug={tool.slug} name={tool.name} />
              <p className="mt-4 text-sm font-semibold uppercase tracking-[0.22em] text-[color:var(--primary-dark)]">
                {tool.name}
              </p>
              <h1 className="site-hero-title mt-3 text-4xl font-black tracking-tight sm:text-5xl">{buildActionH1(tool.seoTitle)}</h1>
              <UsageCounter slug={tool.slug} />
              <p className="mt-4 max-w-3xl text-base leading-8 text-[color:var(--muted)]">
                {tool.shortDescription}
              </p>
              <div className="mt-8 rounded-[1.75rem] bg-[color:var(--surface-alt)]/70 p-3 sm:p-4">
                <ToolRenderer tool={tool} />
              </div>
              <div className="mt-4 flex items-center gap-3">
                <ShareButton slug={tool.slug} toolName={tool.name} />
              </div>
            </section>

            {isPubliclyActive ? (
              <>
                <Section title={`About ${tool.name}`}>
                  <p>{tool.longDescription}</p>
                  <p>
                    You can also explore{" "}
                    <Link href={`/category/${tool.category}`} prefetch={false} className="font-semibold text-[color:var(--primary)]">
                      {categoryLabel}
                    </Link>{" "}
                    for similar tools in the same category.
                  </p>
                  {relatedTools.length ? (
                    <p>
                      If you need a slightly different result, try{" "}
                      {relatedTools.map((item, index) => (
                        <span key={item.slug}>
                          {index > 0 ? (index === relatedTools.length - 1 ? ", and " : ", ") : ""}
                          <Link href={`/tools/${item.slug}`} prefetch={false} className="font-semibold text-[color:var(--primary)]">
                            {item.name}
                          </Link>
                        </span>
                      ))}
                      .
                    </p>
                  ) : null}
                </Section>

                <Section title={`How to use ${tool.name.toLowerCase()}`}>
                  <ol className="space-y-3 pl-5">
                    {tool.howToUse.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </Section>

                {priorityContent ? (
                  <>
                    <Section title={`${tool.name} examples`}>
                      <div className="grid gap-4 md:grid-cols-3">
                        {priorityContent.examples.map((item) => (
                          <article
                            key={item.title}
                            className="rounded-[1.5rem] border border-[color:var(--border)] bg-white/80 px-5 py-5"
                          >
                            <h3 className="text-base font-bold tracking-tight text-[color:var(--foreground)]">{item.title}</h3>
                            <p className="mt-2 text-sm leading-7 text-[color:var(--muted)]">{item.detail}</p>
                          </article>
                        ))}
                      </div>
                    </Section>

                  </>
                ) : null}

                <Section title="Privacy note">
                  <p>
                    Many Toolbox Hub workflows are designed to run directly in your browser. If a tool needs extra server
                    support, the page explains that clearly so you can decide whether it fits your workflow before you continue.
                  </p>
                  <p>
                    For more detail about how the site handles public pages and contact information, review the{" "}
                    <Link href="/privacy-policy" prefetch={false} className="font-semibold text-[color:var(--primary)]">
                      Privacy Policy
                    </Link>{" "}
                    and{" "}
                    <Link href="/terms-of-use" prefetch={false} className="font-semibold text-[color:var(--primary)]">
                      Terms of Use
                    </Link>
                    .
                  </p>
                </Section>

                <ToolRating slug={tool.slug} />
              </>
            ) : (
              <Section title="Try a working alternative">
                <p>
                  This page is not being promoted right now. You can still browse the{" "}
                  <Link href={`/category/${tool.category}`} prefetch={false} className="font-semibold text-[color:var(--primary)]">
                    {categoryLabel}
                  </Link>{" "}
                  section for tools that are ready to use today.
                </p>
                {relatedTools.length ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {relatedTools.slice(0, 4).map((item) => (
                      <Link
                        key={`alternative-${item.slug}`}
                        href={`/tools/${item.slug}`}
                        prefetch={false}
                        className="app-panel-muted site-feature-card rounded-2xl px-4 py-4 text-sm text-[color:var(--muted)] transition hover:border-[color:var(--primary)] hover:text-[color:var(--foreground)]"
                      >
                        <span className="block font-semibold text-[color:var(--foreground)]">{item.name}</span>
                        <span className="mt-1 block leading-6">{item.shortDescription}</span>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </Section>
            )}

            {visiblePeopleAlsoSearchFor.length ? (
              <Section title="People also search for">
                <div className="flex flex-wrap gap-3">
                  {visiblePeopleAlsoSearchFor.map((item) =>
                    item.href ? (
                      <Link
                        key={`${item.phrase}-${item.href}`}
                        href={item.href}
                        prefetch={false}
                        className="rounded-full border border-[color:var(--border)] bg-[color:var(--surface-alt)] px-4 py-2 text-sm text-[color:var(--muted)] transition hover:border-[color:var(--primary)] hover:text-[color:var(--foreground)]"
                      >
                        {item.phrase}
                      </Link>
                    ) : (
                      <span
                        key={item.phrase}
                        className="rounded-full border border-[color:var(--border)] bg-[color:var(--surface-alt)] px-4 py-2 text-sm text-[color:var(--muted)]"
                      >
                        {item.phrase}
                      </span>
                    ),
                  )}
                </div>
              </Section>
            ) : null}

            {isPubliclyActive ? (
              <Section title={`${tool.name} FAQs`}>
                <FaqList items={tool.faq} />
              </Section>
            ) : null}

            <Section title={`Related ${categoryLabel}`}>
              <RelatedTools tools={relatedTools} />
            </Section>

            <Section title={`More ${categoryLabel}`}>
              <p>
                If you want a nearby workflow in the same topic cluster, browse more tools from the{" "}
                <Link href={`/category/${tool.category}`} prefetch={false} className="font-semibold text-[color:var(--primary)]">
                  {categoryLabel}
                </Link>{" "}
                category below.
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                {categoryPopularTools.slice(0, 4).map((item) => (
                  <Link
                    key={`category-popular-${item.slug}`}
                    href={`/tools/${item.slug}`}
                    prefetch={false}
                    className="app-panel-muted site-feature-card rounded-2xl px-4 py-4 text-sm text-[color:var(--muted)] transition hover:border-[color:var(--primary)] hover:text-[color:var(--foreground)]"
                  >
                    <span className="block font-semibold text-[color:var(--foreground)]">{item.name}</span>
                    <span className="mt-1 block leading-6">{item.shortDescription}</span>
                  </Link>
                ))}
              </div>
            </Section>
          </div>

          <div className="min-w-0 space-y-6">
            <AdPlaceholder
              slot={`tool-${tool.slug}-sidebar`}
              label="Advertisement"
              format="sidebar"
            />
            <section className="site-card app-panel rounded-[2rem] p-6">
              <h2 className="site-section-title text-lg font-bold tracking-tight">Quick notes</h2>
              <p className="mt-3 text-sm leading-7 text-[color:var(--muted)]">
                {isPubliclyActive ? tool.shortDescription : "This page is not being promoted right now. Use the links below to open similar tools that are ready to use."}
              </p>
            </section>
            <section className="site-card app-panel rounded-[2rem] p-6">
              <h2 className="site-section-title text-lg font-bold tracking-tight">Explore more</h2>
              <div className="mt-4 space-y-5 text-sm text-[color:var(--muted)]">
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--primary-dark)]">
                    Browse
                  </p>
                  <Link href="/" className="block transition hover:text-[color:var(--primary)]">
                    Browse all tools
                  </Link>
                  <Link href="/#search-tools" prefetch={false} className="block transition hover:text-[color:var(--primary)]">
                    Search all tools
                  </Link>
                  <Link
                    href={`/category/${tool.category}`}
                    prefetch={false}
                    className="block transition hover:text-[color:var(--primary)]"
                  >
                    More {categoryLabel}
                  </Link>
                </div>
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--primary-dark)]">
                    Related tools
                  </p>
                  {relatedTools.length ? relatedTools.map((item) => (
                    <Link
                      key={item.slug}
                      href={`/tools/${item.slug}`}
                      prefetch={false}
                      className="block transition hover:text-[color:var(--primary)]"
                    >
                      {item.name}
                    </Link>
                  )) : (
                    <p className="leading-7">Browse the category for other working options.</p>
                  )}
                </div>
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--primary-dark)]">
                    Popular in {categoryLabel}
                  </p>
                  {categoryPopularTools.map((item) => (
                    <Link
                      key={`popular-${item.slug}`}
                      href={`/tools/${item.slug}`}
                      prefetch={false}
                      className="block transition hover:text-[color:var(--primary)]"
                    >
                      {item.name}
                    </Link>
                  ))}
                </div>
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--primary-dark)]">
                    More in {categoryLabel}
                  </p>
                  {categoryRecentTools.map((item) => (
                    <Link
                      key={`recent-${item.slug}`}
                      href={`/tools/${item.slug}`}
                      prefetch={false}
                      className="block transition hover:text-[color:var(--primary)]"
                    >
                      {item.name}
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <div className="xl:col-span-2">
            <AdPlaceholder
              slot={`tool-${tool.slug}-post-related-banner`}
              label="Advertisement"
              format="leaderboard"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function buildActionH1(seoTitle: string): string {
  const sep = seoTitle.indexOf(" - ");
  if (sep > 0) {
    const action = seoTitle.slice(sep + 3).trim();
    if (action.length >= 10) {
      return /\bfree\b/i.test(action) ? action : `${action} Free`;
    }
  }
  return /\bfree\b/i.test(seoTitle) ? seoTitle : `${seoTitle} Free`;
}

const priorityToolContent: Record<
  string,
  {
    examples: Array<{ title: string; detail: string }>;
    searchIntent: string;
    longTailKeywords: string[];
    blogIdeas: string[];
    suggestedFaqs: string[];
  }
> = {
  "qr-code-generator": {
    examples: [
      {
        title: "Menu or flyer link",
        detail: "Create a QR code for a restaurant menu, campaign landing page, event registration form, or appointment booking link.",
      },
      {
        title: "Contact sharing",
        detail: "Turn short contact details into a scannable code for a business card, desk sign, product insert, or classroom handout.",
      },
      {
        title: "Print check",
        detail: "Download the code, place it in your design, then scan the final version before sending posters, labels, or packaging to print.",
      },
    ],
    searchIntent:
      "People searching for a QR code generator usually want an immediate, printable result. The page should answer whether the tool is free, what content can be encoded, how to download it, and how to test the final code before sharing.",
    longTailKeywords: [
      "free qr code generator for url",
      "create qr code for menu",
      "qr code maker no signup",
      "download qr code png",
      "qr code generator for business card",
      "make qr code for flyer",
      "qr code for event registration",
      "custom text qr code generator",
      "online qr code generator free",
      "printable qr code generator",
    ],
    blogIdeas: [
      "How to make a QR code for a restaurant menu",
      "Best QR code sizes for flyers and posters",
      "How to test a QR code before printing",
      "QR code ideas for small businesses",
      "Static vs dynamic QR codes explained",
    ],
    suggestedFaqs: [
      "Can I create a QR code for free?",
      "What can I put inside a QR code?",
      "What size should a QR code be for print?",
      "Should I test a QR code before printing?",
      "Can a QR code link to a menu or contact page?",
    ],
  },
  "secret-key-generator": {
    examples: [
      {
        title: "App configuration",
        detail: "Generate a random secret for local environment variables, webhook signing, session configuration, or test credentials.",
      },
      {
        title: "Token seed",
        detail: "Create a high-entropy value that can be stored in a password manager and rotated when a project or integration changes.",
      },
      {
        title: "Development handoff",
        detail: "Use a fresh key for sample projects, staging environments, and documentation examples instead of reusing real production secrets.",
      },
    ],
    searchIntent:
      "Searchers want a secure-looking random key quickly, but they also need practical guidance: choose enough length, avoid sharing generated secrets in chat or tickets, and store final values in a password manager or secrets store.",
    longTailKeywords: [
      "secret key generator online",
      "random secret key generator",
      "generate api secret key",
      "webhook secret generator",
      "jwt secret key generator",
      "secure random key generator",
      "generate app secret online",
      "base64 secret key generator",
      "hex secret key generator",
      "environment variable secret generator",
    ],
    blogIdeas: [
      "How long should an app secret key be?",
      "Where to store generated secret keys safely",
      "API keys vs secret keys: what is the difference?",
      "How often should you rotate secret keys?",
      "Common mistakes when sharing project secrets",
    ],
    suggestedFaqs: [
      "What is a secret key used for?",
      "How long should a generated secret key be?",
      "Is it safe to share a generated secret key?",
      "Where should I store secret keys?",
      "When should I rotate a secret key?",
    ],
  },
  "keyword-suggestion-generator": {
    examples: [
      {
        title: "Content planning",
        detail: "Start with a seed phrase and collect variations for article outlines, FAQ sections, comparison pages, and category copy.",
      },
      {
        title: "Search intent grouping",
        detail: "Separate informational, commercial, local, and troubleshooting keywords before deciding which page should target each cluster.",
      },
      {
        title: "Brief creation",
        detail: "Use suggested phrases as prompts for headings, examples, internal links, and supporting articles without keyword stuffing.",
      },
    ],
    searchIntent:
      "Keyword suggestion searches are usually research-heavy. The page should help users move from a seed topic to long-tail ideas, intent labels, FAQs, and supporting content angles they can validate in their own SEO workflow.",
    longTailKeywords: [
      "keyword suggestion generator free",
      "long tail keyword ideas",
      "seo keyword generator online",
      "blog keyword suggestion tool",
      "content keyword ideas generator",
      "keyword ideas for faq pages",
      "search intent keyword generator",
      "free keyword research ideas",
      "seed keyword suggestions",
      "topic cluster keyword generator",
    ],
    blogIdeas: [
      "How to turn keyword suggestions into an article outline",
      "How to group keywords by search intent",
      "Long-tail keyword examples for new websites",
      "How many keywords should one page target?",
      "How to use FAQs for organic search growth",
    ],
    suggestedFaqs: [
      "What is a keyword suggestion generator?",
      "How do I use long-tail keyword ideas?",
      "Should one page target multiple keywords?",
      "How do I group keywords by search intent?",
      "Can keyword ideas help write FAQ sections?",
    ],
  },
  "image-to-pdf-converter": {
    examples: [
      {
        title: "Receipts and scans",
        detail: "Combine phone photos of receipts, notes, certificates, forms, or signed pages into one easy-to-share PDF.",
      },
      {
        title: "Portfolio or report",
        detail: "Turn JPG or PNG images into a single PDF for email attachments, project handoffs, client reviews, or school submissions.",
      },
      {
        title: "Before compression",
        detail: "If the finished PDF is too large, use the PDF Compressor next, or resize large images before creating the PDF.",
      },
    ],
    searchIntent:
      "Visitors usually need to convert images into a document format quickly. The page should reassure them about supported image types, ordering, download behavior, and nearby tools for compression, merging, and PDF cleanup.",
    longTailKeywords: [
      "image to pdf converter free",
      "jpg to pdf online",
      "png to pdf converter",
      "combine images into pdf",
      "convert photos to pdf",
      "make pdf from images",
      "image to pdf no signup",
      "receipt photos to pdf",
      "multiple images to one pdf",
      "scan images to pdf online",
    ],
    blogIdeas: [
      "How to turn phone photos into one PDF",
      "Best image order for PDF submissions",
      "How to reduce file size after image to PDF conversion",
      "JPG vs PNG for PDF documents",
      "How to prepare receipt photos for expense reports",
    ],
    suggestedFaqs: [
      "How do I convert multiple images into one PDF?",
      "Can I convert JPG and PNG files to PDF?",
      "Will image quality change in the PDF?",
      "How do I make the PDF file smaller?",
      "Can I use image to PDF for receipts or scans?",
    ],
  },
  "video-resolution-checker": {
    examples: [
      {
        title: "Upload readiness",
        detail: "Check whether a video is 720p, 1080p, 4K, vertical, square, or widescreen before uploading to a platform.",
      },
      {
        title: "Client review",
        detail: "Confirm the width, height, and aspect ratio of a delivered file before sending it to an editor, designer, or publisher.",
      },
      {
        title: "Format planning",
        detail: "Use the resolution details to decide whether a clip needs cropping, resizing, recompression, or a different export preset.",
      },
    ],
    searchIntent:
      "People searching for a video resolution checker want a quick technical answer without opening editing software. The page should surface dimensions, aspect ratio, common resolution names, and practical next steps for publishing.",
    longTailKeywords: [
      "video resolution checker online",
      "check video width and height",
      "find video aspect ratio",
      "check if video is 1080p",
      "check video dimensions online",
      "video size checker free",
      "check 4k video resolution",
      "vertical video resolution checker",
      "mp4 resolution checker",
      "video metadata resolution tool",
    ],
    blogIdeas: [
      "How to tell if a video is 1080p or 4K",
      "Common video aspect ratios explained",
      "Best video resolutions for social platforms",
      "Why video dimensions matter before uploading",
      "How to prepare vertical video for publishing",
    ],
    suggestedFaqs: [
      "How do I check a video's resolution?",
      "What does 1080p mean in pixels?",
      "How can I find a video's aspect ratio?",
      "Can I check MP4 dimensions online?",
      "Why does video resolution matter before uploading?",
    ],
  },
};
