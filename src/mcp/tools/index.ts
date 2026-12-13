import type { AppDeps } from "../deps.js";
import type { ToolRegistry } from "../ToolRegistry.js";
import { createContextTool } from "./context.js";
import { createListProjectsTool } from "./listProjects.js";
import { createGetProjectTool } from "./getProject.js";
import { createGetBoardTool } from "./getBoard.js";
import { createQueueTool } from "./queue.js";
import { createSearchTasksTool } from "./searchTasks.js";
import { createMyTasksTool } from "./myTasks.js";
import { createGetTaskTool } from "./getTask.js";
import { createGetTaskTreeTool } from "./getTaskTree.js";
import { createGetTaskCommentsTool } from "./getTaskComments.js";
import { createGetProjectDocumentsTool } from "./getProjectDocuments.js";
import { createReadAttachmentTool } from "./readAttachment.js";
import { createListMembersTool } from "./listMembers.js";
import { createListTagsTool } from "./listTags.js";
import { createAuthStatusTool } from "./authStatus.js";
import { createSessionImportTool } from "./sessionImport.js";
import { createCreateTaskTool } from "./createTask.js";
import { createUpdateTaskTool } from "./updateTask.js";
import { createMoveTaskTool } from "./moveTask.js";
import { createDeleteTaskTool } from "./deleteTask.js";
import { createAddCommentTool } from "./addComment.js";
import { createDeleteCommentTool } from "./deleteComment.js";

export function registerAllTools(registry: ToolRegistry, deps: AppDeps): void {
  const tools = [
    createContextTool(deps),
    createAuthStatusTool(deps),
    createSessionImportTool(deps),
    createListProjectsTool(deps),
    createGetProjectTool(deps),
    createGetBoardTool(deps),
    createQueueTool(deps),
    createGetProjectDocumentsTool(deps),
    createSearchTasksTool(deps),
    createMyTasksTool(deps),
    createGetTaskTool(deps),
    createGetTaskCommentsTool(deps),
    createGetTaskTreeTool(deps),
    createReadAttachmentTool(deps),
    createListMembersTool(deps),
    createListTagsTool(deps),
    createCreateTaskTool(deps),
    createUpdateTaskTool(deps),
    createMoveTaskTool(deps),
    createDeleteTaskTool(deps),
    createAddCommentTool(deps),
    createDeleteCommentTool(deps),
  ];
  for (const tool of tools) registry.register(tool);
}
