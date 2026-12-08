import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";

export function createGetTaskCommentsTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_get_task_comments",
    title: "Get Weeek task comments",
    description:
      "Load comments for a task via official Weeek Public API with author names and pagination (limit/offset + hasMore). Comments also appear on weeek_get_task.",
    tier: "read",
    inputSchema: z.object({
      taskId: z.number().int().positive().describe("Numeric task id"),
      limit: z.number().int().min(1).max(100).optional().describe("Max comments per page (default 50)"),
      offset: z.number().int().min(0).optional().describe("Pagination offset (default 0)"),
    }),
    execute: async (input) => {
      const result = await deps.getTaskComments.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
