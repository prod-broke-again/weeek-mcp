import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";
import { directWriteRule } from "./shared.js";

export function createDeleteCommentTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_delete_comment",
    title: "Delete a comment on a Weeek task",
    description: `Delete one comment on a Weeek task via official Public API immediately (destructive). ${directWriteRule}`,
    tier: "write",
    inputSchema: z.object({
      taskId: z.number().int().positive().describe("Numeric task id"),
      commentId: z.number().int().positive().describe("Numeric comment id"),
    }),
    execute: async (input) => {
      const result = await deps.deleteComment.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
