import { describe, expect, it } from "vitest";
import type { AppDeps } from "../deps.js";
import { createCreateTaskTool } from "./createTask.js";
import { createUpdateTaskTool } from "./updateTask.js";
import { createMoveTaskTool } from "./moveTask.js";
import { createDeleteTaskTool } from "./deleteTask.js";
import { createAddCommentTool } from "./addComment.js";
import { createDeleteCommentTool } from "./deleteComment.js";

const deps = {} as AppDeps;

describe("write tool safety descriptions", () => {
  it("enforces explicit user request/confirmation with single-step execution", () => {
    const writeTools = [
      createCreateTaskTool(deps),
      createUpdateTaskTool(deps),
      createMoveTaskTool(deps),
      createDeleteTaskTool(deps),
      createAddCommentTool(deps),
      createDeleteCommentTool(deps),
    ];

    for (const tool of writeTools) {
      expect(tool.tier).toBe("write");
      expect(tool.description).toContain("HARD RULE");
      expect(tool.description).toContain("user explicitly asked");
      expect(tool.description).toContain("on your own initiative");
      expect(tool.description).toContain("second confirmation step is not required");
      expect(tool.description).toContain("never guess ids");
    }
  });
});
