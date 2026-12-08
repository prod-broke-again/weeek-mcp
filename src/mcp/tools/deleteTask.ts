import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { McpTool } from "../McpTool.js";
import { textResult } from "../McpTool.js";
import { directWriteRule } from "./shared.js";

export function createDeleteTaskTool(deps: AppDeps): McpTool {
  return {
    name: "weeek_delete_task",
    title: "Delete a Weeek task",
    description: `Delete one Weeek task immediately (destructive). ${directWriteRule}`,
    tier: "write",
    inputSchema: z.object({
      taskId: z.number().int().positive(),
    }),
    execute: async (input) => {
      const result = await deps.deleteTask.execute(input);
      return textResult(result.markdown, result.structured);
    },
  };
}
