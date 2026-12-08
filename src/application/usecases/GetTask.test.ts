import { describe, expect, it } from "vitest";
import { GetTask } from "./GetTask.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import type { Task } from "../../domain/task/entities.js";
import type { Logger } from "../../domain/ports/Logger.js";

const sampleTask: Task = {
  id: 253,
  parentId: null,
  title: "Test",
  description: null,
  type: "action",
  priority: null,
  isCompleted: false,
  isDeleted: false,
  isPrivate: false,
  authorId: "u1",
  assignees: [],
  subscribers: [],
  tags: [],
  subTaskIds: [],
  locations: [{ projectId: 2, boardId: 3, boardColumnId: 8 }],
  startDate: null,
  dueDate: null,
  startDateTime: null,
  dueDateTime: null,
  createdAt: "",
  updatedAt: "",
  completedAt: null,
  durationMinutes: null,
  overdue: 0,
  attachments: [],
  timeEntries: [],
  customFields: [],
};

const silentLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => silentLogger,
};

const names = {
  resolveUsers: async () => ({
    u1: "Author One",
    "u-olga": "Olga Bajwa",
  }),
  resolveTags: async () => ({}),
  resolveProjects: async () => ({ 2: "АЧПП" }),
  resolveBoards: async () => ({ 3: "Сайт" }),
  resolveColumns: async () => ({ 8: "В работе" }),
} as unknown as NameResolver;

const unusedWriteMethods = {
  create: async () => {
    throw new Error("should not call");
  },
  update: async () => {
    throw new Error("should not call");
  },
  delete: async () => {
    throw new Error("should not call");
  },
  setBoard: async () => {
    throw new Error("should not call");
  },
  setBoardColumn: async () => {
    throw new Error("should not call");
  },
  addLocation: async () => {
    throw new Error("should not call");
  },
  createComment: async () => {
    throw new Error("should not call");
  },
  deleteComment: async () => {
    throw new Error("should not call");
  },
};

describe("GetTask comments enrichment (Public API)", () => {
  it("appends comments from Public API with resolved author names", async () => {
    const tasks: TaskRepository = {
      ...unusedWriteMethods,
      find: async () => ({ items: [], hasMore: false, offset: 0, perPage: 30 }),
      byId: async () => sampleTask,
      tree: async () => ({ task: sampleTask, children: [] }),
      getComments: async () => ({
        taskId: 253,
        hasMore: true,
        limit: 50,
        offset: 0,
        comments: [
          {
            id: 129,
            parentId: null,
            authorId: "u-olga",
            markdown: "рассинхрон статусов",
            createdAt: "2026-07-29T10:58:20Z",
            updatedAt: "2026-07-29T10:58:20Z",
          },
        ],
      }),
    };

    const result = await new GetTask(tasks, names, silentLogger).execute({ taskId: 253 });
    expect(result.markdown).toContain("Olga Bajwa");
    expect(result.markdown).toContain("рассинхрон статусов");
    expect(result.markdown).toContain("More comments available");
    expect(result.structured.commentsHasMore).toBe(true);
    expect(result.structured.comments).toEqual([
      expect.objectContaining({
        id: 129,
        authorId: "u-olga",
        authorName: "Olga Bajwa",
        markdown: "рассинхрон статусов",
      }),
    ]);
  });

  it("degrades gracefully if comments endpoint fails", async () => {
    const tasks: TaskRepository = {
      ...unusedWriteMethods,
      find: async () => ({ items: [], hasMore: false, offset: 0, perPage: 30 }),
      byId: async () => sampleTask,
      tree: async () => ({ task: sampleTask, children: [] }),
      getComments: async () => {
        throw new Error("temporary 500");
      },
    };

    const result = await new GetTask(tasks, names, silentLogger).execute({ taskId: 253 });
    expect(result.markdown).toContain("Comments failed to load");
    expect(result.structured.comments).toBeNull();
  });
});
