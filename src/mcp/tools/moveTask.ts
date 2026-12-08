import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";
import { directWriteRule, projectIdInput } from "./shared.js";

export function createMoveTaskTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_move_task",
    title: "Move a Weeek task",
    description: `Move one task to a project, board, or column immediately. ${directWriteRule}`,
    tier: "write",
    inputSchema: z.object({
      taskId: z.number().int().positive(),
      project: projectIdInput,
      boardId: z.number().int().positive().optional(),
      boardColumnId: z.number().int().positive().optional(),
    }),
    execute: async (input) => {
      const result = await deps.moveTask.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
