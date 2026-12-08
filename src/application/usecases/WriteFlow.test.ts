import { describe, expect, it, vi } from "vitest";
import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import type { Task } from "../../domain/task/entities.js";
import type { Config } from "../../infrastructure/config/Config.js";
import { CreateTask } from "./CreateTask.js";
import { UpdateTask } from "./UpdateTask.js";
import { MoveTask } from "./MoveTask.js";
import { DeleteTask } from "./DeleteTask.js";
import { AddComment } from "./AddComment.js";
import { DeleteComment } from "./DeleteComment.js";

const task: Task = {
  id: 42,
  parentId: null,
  title: "Existing task",
  description: "Before",
  type: "action",
  priority: null,
  isCompleted: false,
  isDeleted: false,
  isPrivate: false,
  authorId: "user-1",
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

function taskRepository(): TaskRepository {
  return {
    find: vi.fn(async () => ({ items: [], hasMore: false, offset: 0, perPage: 50 })),
    byId: vi.fn(async () => task),
    tree: vi.fn(async () => ({ task, children: [] })),
    create: vi.fn(async () => task),
    update: vi.fn(async (_id, input) => ({
      ...task,
      title: input.title ?? task.title,
    })),
    delete: vi.fn(async () => undefined),
    setBoard: vi.fn(async () => undefined),
    setBoardColumn: vi.fn(async () => undefined),
    addLocation: vi.fn(async () => undefined),
    getComments: vi.fn(async () => ({
      taskId: 42,
      comments: [],
      hasMore: false,
      limit: 50,
      offset: 0,
    })),
    createComment: vi.fn(async (_taskId, input) => ({
      id: 777,
      parentId: input.parentId ?? null,
      authorId: "user-1",
      markdown: input.markdown,
      createdAt: "2026-12-08T03:00:00Z",
      updatedAt: "2026-12-08T03:00:00Z",
    })),
    deleteComment: vi.fn(async () => undefined),
  };
}

const directory = {
  workspace: vi.fn(async () => ({
    id: 846240,
    title: "Workspace",
    description: null,
    isPersonal: false,
    logo: null,
  })),
} as unknown as DirectoryRepository;

const names = {
  resolveUsers: vi.fn(async () => ({ "user-1": "Evgeny" })),
} as unknown as NameResolver;

const projects = {
  byId: vi.fn(async () => ({ id: 2, name: "АЧПП" })),
  boards: vi.fn(async () => [{ id: 3, name: "Сайт", projectId: 2 }]),
  columns: vi.fn(async () => [
    { id: 7, name: "Информация/Заметки", boardId: 3 },
    { id: 8, name: "В работе", boardId: 3 },
    { id: 10, name: "На проверку", boardId: 3 },
  ]),
} as unknown as ProjectRepository;

const config = {
  readOnlyProjects: [],
  writeProjects: [],
  projectAliases: {},
} as unknown as Config;

describe("direct write flow", () => {
  it("create_task creates task directly and returns location + url", async () => {
    const tasks = taskRepository();
    const result = await new CreateTask(tasks, projects, directory, config).execute({
      title: "New task",
      project: 2,
      boardColumnId: 8,
    });

    expect(tasks.create).toHaveBeenCalledOnce();
    expect(result.structured.status).toBe("created");
    expect(result.markdown).toContain("Location: project #2 / board #3 / column #8");
  });

  it("update_task mutates directly in one step", async () => {
    const tasks = taskRepository();
    const result = await new UpdateTask(tasks, directory, config).execute({
      taskId: 42,
      title: "New title",
    });

    expect(tasks.byId).toHaveBeenCalledWith(42);
    expect(tasks.update).toHaveBeenCalledOnce();
    expect(tasks.update).toHaveBeenCalledWith(42, { title: "New title" });
    expect(result.structured.status).toBe("updated");
  });

  it("blocks writes outside the read project whitelist", async () => {
    const tasks = taskRepository();
    const blockedConfig = { readOnlyProjects: [99], writeProjects: [] } as unknown as Config;

    await expect(
      new UpdateTask(tasks, directory, blockedConfig).execute({
        taskId: 42,
        title: "New title",
      }),
    ).rejects.toThrow(/outside WEEEK_READ_ONLY_PROJECTS/);
    expect(tasks.update).not.toHaveBeenCalled();
  });

  it("blocks writes outside the write project whitelist", async () => {
    const tasks = taskRepository();
    const blockedConfig = {
      readOnlyProjects: [2, 5],
      writeProjects: [5],
    } as unknown as Config;

    await expect(
      new UpdateTask(tasks, directory, blockedConfig).execute({
        taskId: 42,
        title: "New title",
      }),
    ).rejects.toThrow(/outside WEEEK_WRITE_PROJECTS/);
    expect(tasks.update).not.toHaveBeenCalled();
  });

  it("move_task calls setBoardColumn after setBoard even when project is also provided", async () => {
    const callOrder: string[] = [];
    const movedTask: Task = {
      ...task,
      locations: [{ projectId: 2, boardId: 3, boardColumnId: 10 }],
    };
    const tasks: TaskRepository = {
      ...taskRepository(),
      byId: vi
        .fn()
        .mockResolvedValueOnce(task)
        .mockResolvedValueOnce(movedTask),
      addLocation: vi.fn(async () => {
        callOrder.push("addLocation");
      }),
      setBoard: vi.fn(async () => {
        callOrder.push("setBoard");
      }),
      setBoardColumn: vi.fn(async () => {
        callOrder.push("setBoardColumn");
      }),
    };

    const result = await new MoveTask(tasks, projects, directory, config).execute({
      taskId: 42,
      project: 2,
      boardId: 3,
      boardColumnId: 10,
    });

    expect(callOrder).toEqual(["addLocation", "setBoard", "setBoardColumn"]);
    expect(tasks.setBoardColumn).toHaveBeenCalledWith(42, 10);
    expect(result.markdown).toContain("Location: project #2 / board #3 / column #10");
    expect(result.structured.location).toEqual({
      projectId: 2,
      boardId: 3,
      boardColumnId: 10,
    });
  });

  it("delete_task checks whitelist and deletes task", async () => {
    const tasks = taskRepository();
    const result = await new DeleteTask(tasks, config).execute({ taskId: 42 });

    expect(tasks.delete).toHaveBeenCalledWith(42);
    expect(result.structured.status).toBe("deleted");
  });

  it("add_comment checks whitelist and creates comment via Public API", async () => {
    const tasks = taskRepository();
    const result = await new AddComment(tasks, names, config).execute({
      taskId: 42,
      markdown: "Готово!",
      parentId: 100,
    });

    expect(tasks.createComment).toHaveBeenCalledWith(42, {
      markdown: "Готово!",
      parentId: 100,
    });
    expect(result.markdown).toContain("Comment #777 added");
    expect(result.markdown).toContain("Evgeny");
    expect(result.structured.operation).toBe("add_comment");
  });

  it("delete_comment checks whitelist and deletes comment via Public API", async () => {
    const tasks = taskRepository();
    const blockedConfig = {
      readOnlyProjects: [2, 5],
      writeProjects: [5],
    } as unknown as Config;

    await expect(
      new DeleteComment(tasks, blockedConfig).execute({ taskId: 42, commentId: 777 }),
    ).rejects.toThrow(/outside WEEEK_WRITE_PROJECTS/);
    expect(tasks.deleteComment).not.toHaveBeenCalled();

    const result = await new DeleteComment(tasks, config).execute({ taskId: 42, commentId: 777 });
    expect(tasks.deleteComment).toHaveBeenCalledWith(42, 777);
    expect(result.structured.status).toBe("deleted");
  });
});
