import Link from "next/link";
import dynamic from "next/dynamic";
import { notFound } from "next/navigation";
import { buildBreadcrumbJsonLd, buildMetadata } from "@/lib/seo";

const ImageCompressorTool = dynamic(() => import("@/components/tools/image-tools").then((module) => module.ImageCompressorTool));

const variants = [
  { slug: "compress-to-20kb", label: "20 KB", description: "Try to reduce an image for a 20 KB upload limit using adjustable browser-side compression." },
  { slug: "compress-to-50kb", label: "50 KB", description: "Try to reduce an image for a 50 KB upload limit using adjustable browser-side compression." },
  { slug: "compress-to-100kb", label: "100 KB", description: "Try to reduce an image for a 100 KB upload limit using adjustable browser-side compression." },
  { slug: "compress-below-200kb", label: "200 KB", description: "Try to reduce an image for a 200 KB upload limit using adjustable browser-side compression." },
  { slug: "reduce-for-whatsapp", label: "sharing", description: "Compress an image before sharing it in a messaging app." },
  { slug: "reduce-passport-photo", label: "a passport photo", description: "Try to reduce a passport photo's file size while checking the destination's photo requirements." },
];

export function generateStaticParams() {
  return variants.map(({ slug }) => ({ variant: slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  const data = variants.find((item) => item.slug === variant);
  if (!data) return {};
  return buildMetadata({
    title: `Compress an Image for ${data.label} | Toolbox Hub`,
    description: data.description,
    pathname: `/tools/image-compressor/${data.slug}`,
  });
}

export default async function ImageCompressorVariantPage({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  const data = variants.find((item) => item.slug === variant);
  if (!data) notFound();
  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: "Home", pathname: "/" },
    { name: "Image Compressor", pathname: "/tools/image-compressor" },
    { name: `Compress an image for ${data.label}`, pathname: `/tools/image-compressor/${data.slug}` },
  ]);

  return (
    <div className="site-shell mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-[color:var(--muted)]">
        <Link href="/">Home</Link><span aria-hidden="true"> / </span>
        <Link href="/tools/image-compressor">Image Compressor</Link><span aria-hidden="true"> / </span>
        <span aria-current="page">{data.label}</span>
      </nav>
      <section className="app-panel rounded-[2rem] p-6 sm:p-8">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Compress an image for {data.label}</h1>
        <p className="mt-4 text-base leading-7 text-[color:var(--muted)]">{data.description} Choose a JPG, PNG, or WebP image and check the result after compression.</p>
        <div className="mt-6"><ImageCompressorTool /></div>
        <h2 className="mt-8 text-xl font-bold">How to use this tool</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[color:var(--muted)]">
          <li>Choose an image and adjust the quality slider.</li>
          <li>Select Compress image, then check the output size and preview.</li>
          <li>If it is too large, try a lower quality or use the <Link href="/tools/image-resizer" className="font-semibold text-[color:var(--primary)] underline">Image Resizer</Link> to reduce its dimensions before trying again.</li>
        </ol>
        <p className="mt-4 text-sm leading-7 text-[color:var(--muted)]">A particular file size is not guaranteed. The output can be larger than the original, and quality adjustments may have little effect on PNG files. Check the downloaded file and any requirements for dimensions, format, and visual quality before submitting it. Processing happens in your browser.</p>
      </section>
    </div>
  );
}
