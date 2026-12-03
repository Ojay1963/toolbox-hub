export type MobileReportSummary = {
  finalUrl: string;
  performanceScore: number;
  accessibilityScore: number;
  seoScore: number;
  notes: (string | undefined)[];
  rawAudits: Record<string, { score?: number }>;
};

// The report provider owns network access. Never fetch the supplied target here.
export async function buildMobileReport(
  url: string,
  getSummary: (url: string) => Promise<MobileReportSummary>,
) {
  const summary = await getSummary(url);
  const viewportScore = summary.rawAudits.viewport?.score;
  const viewportPassed = typeof viewportScore === "number" ? viewportScore === 1 : null;
  const flags = [
    ...(viewportPassed === null ? [] : [{ label: "Lighthouse viewport audit", passed: viewportPassed }]),
    { label: "Accessibility score >= 85", passed: summary.accessibilityScore >= 85 },
    { label: "SEO score >= 85", passed: summary.seoScore >= 85 },
    { label: "Performance score >= 60", passed: summary.performanceScore >= 60 },
  ];
  const passed = flags.filter((flag) => flag.passed).length;
  return {
    finalUrl: summary.finalUrl,
    viewportPassed,
    performanceScore: summary.performanceScore,
    accessibilityScore: summary.accessibilityScore,
    seoScore: summary.seoScore,
    flags,
    verdict: passed >= flags.length - 1 ? "Favorable mobile signals" : passed >= 2 ? "Mixed mobile signals" : "Mobile signals need review",
    notes: summary.notes.filter((note): note is string => Boolean(note)),
  };
}
