import { describe, expect, it, vi } from "vitest";
import { GetBoardSnapshot } from "./GetBoardSnapshot.js";
import { BoardAliasResolver } from "../aliases/BoardAliasResolver.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import type { Config } from "../../infrastructure/config/Config.js";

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

const projects = {
  boards: vi.fn(async () => [{ id: 10, name: "Site", projectId: 1 }]),
  columns: vi.fn(async () => [
    { id: 101, name: "Todo", boardId: 10 },
    { id: 102, name: "In progress", boardId: 10 },
    { id: 103, name: "Review", boardId: 10 },
    { id: 104, name: "Done", boardId: 10 },
  ]),
} as unknown as ProjectRepository;

const names = {
  resolveUsers: vi.fn(async () => ({})),
  resolveTags: vi.fn(async () => ({})),
} as unknown as NameResolver;

function tasksRepo() {
  const find = vi.fn(async (filter: Parameters<TaskRepository["find"]>[0]) => ({
    items: [
      {
        id: 1,
        title: "Task",
        description: null,
        type: "action" as const,
        priority: null,
        isCompleted: false,
        isDeleted: false,
        isPrivate: false,
        authorId: "u1",
        assignees: [],
        subscribers: [],
        tags: [],
        subTaskIds: [],
        locations: [{ projectId: 1, boardId: 10, boardColumnId: filter.boardColumnId ?? 101 }],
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
      },
    ],
    hasMore: false,
    offset: 0,
    perPage: filter.perPage ?? 20,
  }));
  return { repo: { find } as unknown as TaskRepository, find };
}

function snapshot(tasks: TaskRepository) {
  return new GetBoardSnapshot(projects, tasks, config, names, new BoardAliasResolver(config));
}

describe("GetBoardSnapshot aliases and stages", () => {
  it("returns only the requested stage columns", async () => {
    const { repo, find } = tasksRepo();

    const result = await snapshot(repo).execute({ board: "site", stage: "active" });

    expect(find.mock.calls.map(([filter]) => filter.boardColumnId)).toEqual([101, 102]);
    expect(result.structured.stage).toBe("active");
    expect(
      (result.structured.columns as Array<{ id: number }>).map((column) => column.id),
    ).toEqual([101, 102]);
    expect(result.markdown).toContain("stage active");
  });

  it("keeps the full board when no stage is requested", async () => {
    const { repo, find } = tasksRepo();

    const result = await snapshot(repo).execute({ board: "site" });

    expect(find).toHaveBeenCalledTimes(4);
    expect(result.structured.stage).toBeUndefined();
    expect((result.structured.columns as Array<{ id: number }>)).toHaveLength(4);
  });

  it("stays backward compatible with numeric boardId", async () => {
    const { repo, find } = tasksRepo();

    const result = await snapshot(repo).execute({ projectId: 1, boardId: 10 });

    expect(find).toHaveBeenCalledTimes(4);
    expect(result.structured.board).toEqual({ id: 10, name: "Site", projectId: 1 });
  });

  it("throws a clear error when the board has no requested stage", async () => {
    const { repo, find } = tasksRepo();

    await expect(snapshot(repo).execute({ board: "site", stage: "done" })).rejects.toThrow(
      /Board alias "site" \(board #10\) has no stage "done" configured\. Available stages: todo \(#101\), in_progress \(#102\), review \(#103\)\./,
    );
    expect(find).not.toHaveBeenCalled();
  });

  it("requires boardId or board", async () => {
    const { repo } = tasksRepo();

    await expect(snapshot(repo).execute({ projectId: 1 })).rejects.toThrow(
      /Provide boardId or board alias/,
    );
  });

  it("rejects mismatched boardId and board alias", async () => {
    const { repo } = tasksRepo();

    await expect(
      snapshot(repo).execute({ boardId: 99, board: "site" }),
    ).rejects.toThrow(/does not match board alias "site"/);
  });
});
