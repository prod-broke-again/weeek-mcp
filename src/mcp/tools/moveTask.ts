import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";
import { directWriteRule, projectIdInput } from "./shared.js";
import { SemanticStageSchema } from "../../infrastructure/config/Config.js";

export function createMoveTaskTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_move_task",
    title: "Move a Weeek task",
    description: `Move one task to a project, board, column, board alias, or semantic stage immediately. ${directWriteRule}`,
    tier: "write",
    inputSchema: z.object({
      taskId: z.number().int().positive(),
      project: projectIdInput,
      boardId: z.number().int().positive().optional(),
      boardColumnId: z.number().int().positive().optional(),
      board: z
        .union([z.number().int().positive(), z.string().min(1)])
        .optional()
        .describe("Board alias from WEEEK_BOARD_ALIASES or numeric board id"),
      stage: SemanticStageSchema.optional().describe(
        "Semantic stage on the target board (or on the task's current board when board is omitted)",
      ),
    }),
    execute: async (input) => {
      const result = await deps.moveTask.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
