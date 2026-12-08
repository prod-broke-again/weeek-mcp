import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";
import { directWriteRule } from "./shared.js";

export function createAddCommentTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_add_comment",
    title: "Add a comment to a Weeek task",
    description: `Post a Markdown comment on a Weeek task via official Public API immediately. ${directWriteRule}`,
    tier: "write",
    inputSchema: z.object({
      taskId: z.number().int().positive().describe("Numeric task id"),
      markdown: z.string().min(1).describe("Comment text in Markdown (attachments are not supported)"),
      parentId: z
        .number()
        .int()
        .positive()
        .nullable()
        .optional()
        .describe("Optional parent comment id for threaded replies"),
    }),
    execute: async (input) => {
      const result = await deps.addComment.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
