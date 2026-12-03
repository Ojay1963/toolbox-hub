import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tool Finder | Toolbox Hub",
  description: "Describe a task to find relevant tools in the Toolbox Hub directory.",
  alternates: { canonical: "/recommend" },
};

export default function RecommendLayout({ children }: { children: React.ReactNode }) {
  return children;
}
