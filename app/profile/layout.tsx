import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My Toolbox | Toolbox Hub",
  description: "View tools saved and used on this device.",
  alternates: { canonical: "/profile" },
  robots: { index: false, follow: true },
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
