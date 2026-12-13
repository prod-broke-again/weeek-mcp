import { describe, expect, it, vi } from "vitest";
import { MoveTask } from "./MoveTask.js";
import { BoardAliasResolver } from "../aliases/BoardAliasResolver.js";
import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Task } from "../../domain/task/entities.js";
import type { Config } from "../../infrastructure/config/Config.js";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 42,
    parentId: null,
    title: "Existing task",
    description: null,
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
    locations: [{ projectId: 1, boardId: 10, boardColumnId: 101 }],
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
    ...overrides,
  };
}

const config = {
  defaultProjectId: 1,
  readOnlyProjects: [],
  writeProjects: [],
  boardAliases: {
    site: {
      boardId: 10,
      name: "Site",
      projectId: 1,
      stages: { todo: 101, in_progress: 102, review: 103 },
    },
  },
} as unknown as Config;

function projectsRepo(): ProjectRepository {
  return {
    byId: vi.fn(async (id: number) => ({ id, name: `Project ${id}` })),
    boards: vi.fn(async (projectId: number) =>
      projectId === 1
        ? [{ id: 10, name: "Site", projectId: 1 }]
        : [{ id: 30, name: "Other", projectId: 2 }],
    ),
    columns: vi.fn(async (boardId: number) =>
      boardId === 10
        ? [
            { id: 101, name: "Todo", boardId: 10 },
            { id: 102, name: "In progress", boardId: 10 },
            { id: 103, name: "Review", boardId: 10 },
          ]
        : [{ id: 301, name: "Other", boardId: 30 }],
    ),
  } as unknown as ProjectRepository;
}

function tasksRepo(task: Task) {
  return {
    byId: vi.fn(async () => task),
    addLocation: vi.fn(async () => undefined),
    setBoard: vi.fn(async () => undefined),
    setBoardColumn: vi.fn(async () => undefined),
  } as unknown as TaskRepository & {
    byId: ReturnType<typeof vi.fn>;
    addLocation: ReturnType<typeof vi.fn>;
    setBoard: ReturnType<typeof vi.fn>;
    setBoardColumn: ReturnType<typeof vi.fn>;
  };
}

const directory = {
  workspace: vi.fn(async () => ({ id: 1, title: "Workspace" })),
} as unknown as DirectoryRepository;

function moveTask(tasks: TaskRepository, projects: ProjectRepository) {
  return new MoveTask(tasks, projects, directory, config, new BoardAliasResolver(config));
}

describe("MoveTask board aliases and stages", () => {
  it("resolves stage only against the task's current board", async () => {
    const task = makeTask();
    const tasks = tasksRepo(task);

    const result = await moveTask(tasks, projectsRepo()).execute({
      taskId: 42,
      stage: "in_progress",
    });

    expect(tasks.setBoardColumn).toHaveBeenCalledWith(42, 102);
    expect(tasks.setBoard).not.toHaveBeenCalled();
    expect(result.structured.location).toEqual({
      projectId: 1,
      boardId: 10,
      boardColumnId: 101,
    });
  });

  it("resolves board alias + stage and moves the task there", async () => {
    const task = makeTask({
      locations: [{ projectId: 2, boardId: 30, boardColumnId: 301 }],
    });
    const tasks = tasksRepo(task);

    await moveTask(tasks, projectsRepo()).execute({
      taskId: 42,
      board: "site",
      stage: "review",
    });

    expect(tasks.addLocation).toHaveBeenCalledWith(42, { projectId: 1, boardColumnId: 103 });
    expect(tasks.setBoard).toHaveBeenCalledWith(42, 10);
    expect(tasks.setBoardColumn).toHaveBeenCalledWith(42, 103);
  });

  it("resolves a numeric boardId with stage via configured aliases", async () => {
    const tasks = tasksRepo(makeTask());

    await moveTask(tasks, projectsRepo()).execute({
      taskId: 42,
      boardId: 10,
      stage: "in_progress",
    });

    expect(tasks.setBoard).toHaveBeenCalledWith(42, 10);
    expect(tasks.setBoardColumn).toHaveBeenCalledWith(42, 102);
  });

  it("throws when the target board lacks the requested stage", async () => {
    const tasks = tasksRepo(makeTask());

    await expect(
      moveTask(tasks, projectsRepo()).execute({ taskId: 42, board: "site", stage: "done" }),
    ).rejects.toThrow(
      /Board alias "site" \(board #10\) has no stage "done" configured\. Available stages: todo \(#101\), in_progress \(#102\), review \(#103\)\./,
    );
    expect(tasks.setBoard).not.toHaveBeenCalled();
    expect(tasks.setBoardColumn).not.toHaveBeenCalled();
  });

  it("rejects combining boardColumnId and stage", async () => {
    const tasks = tasksRepo(makeTask());

    await expect(
      moveTask(tasks, projectsRepo()).execute({
        taskId: 42,
        boardColumnId: 102,
        stage: "review",
      }),
    ).rejects.toThrow(/either boardColumnId or stage/);
  });

  it("rejects unknown board aliases", async () => {
    const tasks = tasksRepo(makeTask());

    await expect(
      moveTask(tasks, projectsRepo()).execute({ taskId: 42, board: "missing" }),
    ).rejects.toThrow(/Unknown board alias "missing"/);
  });

  it("keeps numeric boardId + boardColumnId backward compatible", async () => {
    const tasks = tasksRepo(makeTask());

    await moveTask(tasks, projectsRepo()).execute({
      taskId: 42,
      project: 1,
      boardId: 10,
      boardColumnId: 103,
    });

    expect(tasks.addLocation).toHaveBeenCalledWith(42, { projectId: 1, boardColumnId: 103 });
    expect(tasks.setBoard).toHaveBeenCalledWith(42, 10);
    expect(tasks.setBoardColumn).toHaveBeenCalledWith(42, 103);
  });
});
