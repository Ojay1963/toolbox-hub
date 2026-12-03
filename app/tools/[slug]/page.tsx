import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { ToolPage } from "@/components/tool-page";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildGraphJsonLd,
  buildHowToJsonLd,
  buildMetadata,
  buildSoftwareApplicationJsonLd,
} from "@/lib/seo";
import {
  getCanonicalToolSlug,
  getPopularTools,
  getRecentTools,
  getTool,
  isAliasToolSlug,
  isExpandedSeoTool,
  isToolPubliclyAvailable,
  shouldIndexTool,
  tools,
} from "@/lib/tools";

function buildToolPageTitle(seoTitle: string, toolName: string): string {
  const priorityTitle = priorityToolMetadata[toolName]?.title;
  if (priorityTitle) return priorityTitle;

  const base = seoTitle.trim().length >= 20 ? seoTitle : `${toolName} Online Free`;
  if (base.includes("Toolbox Hub")) return base;
  const sep = base.indexOf(" - ");
  if (sep > 0) {
    const action = base.slice(sep + 3).trim();
    if (action.length >= 10) return `${action} — No Signup | Toolbox Hub`;
  }
  return `${base} — No Signup | Toolbox Hub`;
}

const priorityToolMetadata: Record<string, { title: string; description: string }> = {
  "QR Code Generator": {
    title: "Free QR Code Generator Online — Create QR Codes Fast | Toolbox Hub",
    description:
      "Create a free QR code for a URL, text, menu, contact card, flyer, or event page. Download a clean QR code instantly with no signup.",
  },
  "Secret Key Generator": {
    title: "Secret Key Generator — Create Secure Random Keys Online | Toolbox Hub",
    description:
      "Generate secure random secret keys for apps, APIs, tokens, and test environments. Choose a key length, copy the result, and use it with no signup.",
  },
  "Keyword Suggestion Generator": {
    title: "Keyword Suggestion Generator — Free Long-Tail Keyword Ideas | Toolbox Hub",
    description:
      "Generate keyword ideas, long-tail variations, and search intent prompts for SEO research, content briefs, ads, and topic planning.",
  },
  "Image to PDF Converter": {
    title: "Image to PDF Converter — Convert JPG & PNG to PDF Free | Toolbox Hub",
    description:
      "Convert images to a PDF online for sharing, printing, forms, receipts, and reports. Add JPG or PNG files and download a clean PDF.",
  },
  "Video Resolution Checker": {
    title: "Video Resolution Checker — Check Video Size, Width & Height | Toolbox Hub",
    description:
      "Check a video's resolution, width, height, aspect ratio, and display size online before uploading, editing, publishing, or sharing.",
  },
};

export function generateStaticParams() {
  return tools.filter(isToolPubliclyAvailable).map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool || !isToolPubliclyAvailable(tool)) {
    return {};
  }

  const canonicalSlug = getCanonicalToolSlug(tool.slug);
  const shouldIndex = shouldIndexTool(tool);
  const title = buildToolPageTitle(tool.seoTitle, tool.name);
  const priorityDescription = priorityToolMetadata[tool.name]?.description;
  const description = priorityDescription ?? (tool.seoDescription.trim().length >= 110
    ? tool.seoDescription
    : `${tool.shortDescription} Use ${tool.name.toLowerCase()} online with clear steps, related tools, FAQs, and a browser-first workflow on Toolbox Hub.`);

  return buildMetadata({
    title,
    description,
    pathname: `/tools/${tool.slug}`,
    canonicalPathname: `/tools/${canonicalSlug}`,
    index: shouldIndex,
    keywords: [
      ...tool.keywords,
      tool.name,
      tool.category.replace(/-/g, " "),
      ...(isExpandedSeoTool(tool) ? [`how to use ${tool.name.toLowerCase()}`, `${tool.name.toLowerCase()} examples`] : []),
    ],
  });
}

export default async function ToolDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool || !isToolPubliclyAvailable(tool)) {
    notFound();
  }
  if (isAliasToolSlug(tool.slug)) {
    permanentRedirect(`/tools/${getCanonicalToolSlug(tool.slug)}`);
  }
  const shouldIndex = shouldIndexTool(tool);

  const relatedTools = tool.relatedToolSlugs
    .map((slug) => getTool(slug))
    .filter((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate))
    .filter((candidate) => shouldIndexTool(candidate));
  const categoryPopularTools = getPopularTools(4, tool.category).filter((item) => item.slug !== tool.slug);
  const categoryRecentTools = getRecentTools(4, tool.category).filter((item) => item.slug !== tool.slug);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", pathname: "/" },
    { name: tool.category.replace(/-/g, " "), pathname: `/category/${tool.category}` },
    { name: tool.name, pathname: `/tools/${tool.slug}` },
  ]);
  const faqJsonLd = shouldIndex
    ? buildFaqJsonLd(
      tool.faq.map((item) => ({
        question: item.question,
        answer: item.answer,
      })),
    )
    : null;
  const howToJsonLd = shouldIndex
    ? buildHowToJsonLd(
      `How to use ${tool.name}`,
      tool.seoDescription,
      tool.howToUse,
      `/tools/${tool.slug}`,
    )
    : null;
  const softwareJsonLd = shouldIndex
    ? buildSoftwareApplicationJsonLd({
      name: tool.name,
      description: tool.seoDescription,
      pathname: `/tools/${tool.slug}`,
    })
    : null;

  const toolGraphJsonLd = buildGraphJsonLd([breadcrumbJsonLd, faqJsonLd, howToJsonLd, softwareJsonLd]);

  return (
    <>
      <JsonLd data={toolGraphJsonLd} />
      <ToolPage
        tool={tool}
        relatedTools={relatedTools}
        categoryPopularTools={categoryPopularTools}
        categoryRecentTools={categoryRecentTools}
      />
    </>
  );
}
