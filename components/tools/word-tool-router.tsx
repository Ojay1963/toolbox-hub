import { ToolPlaceholder } from "@/components/tools/tool-placeholder";
import { WordDocumentTool } from "@/components/tools/word-tools";
import type { ToolDefinition } from "@/lib/tools";

export function WordToolRouter({ tool }: { tool: ToolDefinition }) {
  if (tool.implementationStatus === "coming-soon") {
    return <ToolPlaceholder tool={tool} />;
  }

  return <WordDocumentTool tool={tool} />;
}
