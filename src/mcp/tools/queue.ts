import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";
import { QueueStageSchema } from "../../infrastructure/config/Config.js";

export function createQueueTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_queue",
    title: "Weeek stage queues",
    description:
      "One-call task queue by board alias/numeric board id and semantic stage (todo | in_progress | review | active | done). `active` = todo + in_progress. Defaults: board=all, stage=todo, completed=false. Use this instead of chaining weeek_context -> weeek_get_project -> weeek_get_board for typical queue queries.",
    tier: "read",
    inputSchema: z.object({
      board: z
        .union([z.number().int().positive(), z.string().min(1)])
        .optional()
        .describe("Board alias, numeric board id, or all (default all)"),
      stage: QueueStageSchema.optional().describe(
        "Semantic stage (default todo; active = todo + in_progress)",
      ),
      completed: z.boolean().optional().describe("Filter by completion (default false)"),
    }),
    execute: async (input) => {
      const result = await deps.getQueue.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
