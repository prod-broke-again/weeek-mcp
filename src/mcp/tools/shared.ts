import { z } from "zod";

/** projectId may be numeric id or configured alias string. */
export const projectIdInput = z
  .union([z.number().int().positive(), z.string().min(1)])
  .optional()
  .describe("Project id or alias. Defaults to WEEEK_DEFAULT_PROJECT_ID.");

export const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .nullable()
  .optional();

export const dateTimeInput = z.string().datetime().nullable().optional();

export const directWriteRule =
  "HARD RULE: Call only after the user explicitly asked for this change or confirmed your proposal (e.g. “да” / “yes”). Never create, edit, move, or delete tasks or comments on your own initiative. A second confirmation step is not required — this tool executes immediately. Resolve project/board/column ids with weeek_list_projects and weeek_get_board; never guess ids.";
