import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";
import { projectIdInput } from "./shared.js";
import { QueueStageSchema } from "../../infrastructure/config/Config.js";

export function createGetBoardTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_get_board",
    title: "Get Weeek board snapshot",
    description:
      "Snapshot of a board: columns with tasks (limited per column). Pass boardId or a board alias from weeek_context; optionally filter to a semantic stage. Prefer weeek_queue for a flat stage queue.",
    tier: "read",
    inputSchema: z.object({
      projectId: projectIdInput,
      boardId: z.number().int().positive().optional().describe("Board id (backward compatible)"),
      board: z
        .union([z.number().int().positive(), z.string().min(1)])
        .optional()
        .describe("Board alias from WEEEK_BOARD_ALIASES or numeric board id"),
      stage: QueueStageSchema.optional().describe(
        "Return only column(s) for this stage; active = todo + in_progress",
      ),
      perColumn: z.number().int().positive().max(100).optional().describe("Max tasks per column (default 20)"),
      includeCompleted: z.boolean().optional().describe("Include completed tasks (default false)"),
    }),
    execute: async (input) => {
      const result = await deps.getBoardSnapshot.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
