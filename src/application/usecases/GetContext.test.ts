import { describe, expect, it, vi } from "vitest";
import { GetContext } from "./GetContext.js";
import { BoardAliasResolver } from "../aliases/BoardAliasResolver.js";
import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { SessionCommentRepository } from "../../domain/ports/SessionCommentRepository.js";
import type { Config } from "../../infrastructure/config/Config.js";

const directory = {
  me: vi.fn(async () => ({ id: "u1", email: "user@example.com", firstName: "Test", lastName: "" })),
  workspace: vi.fn(async () => ({ id: 1, title: "Workspace" })),
} as unknown as DirectoryRepository;

const projects = {
  list: vi.fn(async () => [
    { id: 1, name: "Project One", isPrivate: false },
    { id: 2, name: "Project Two", isPrivate: false },
  ]),
} as unknown as ProjectRepository;

const sessionProbe = {
  probe: vi.fn(async () => ({ ok: true })),
} as unknown as SessionCommentRepository;

function configWithAliases(): Config {
  return {
    defaultProjectId: 1,
    projectAliases: {},
    readOnlyProjects: [],
    writeProjects: [],
    allowWrite: false,
    maxAttachmentBytes: 1,
    boardAliases: {
      site: {
        boardId: 10,
        name: "Site",
        projectId: 1,
        stages: { todo: 101, in_progress: 102 },
      },
      ecd: {
        boardId: 20,
        projectId: 2,
        stages: { todo: 201 },
      },
    },
  } as unknown as Config;
}

describe("GetContext board aliases", () => {
  it("includes a compact boards map for the default project", async () => {
    const config = configWithAliases();
    const result = await new GetContext(
      directory,
      projects,
      config,
      sessionProbe,
      new BoardAliasResolver(config),
    ).execute();

    expect(result.structured.boards).toEqual({
      site: {
        boardId: 10,
        name: "Site",
        projectId: 1,
        stages: { todo: 101, in_progress: 102 },
      },
    });
    expect(result.markdown).toContain("## Boards (aliases)");
    expect(result.markdown).toContain("`site` → board #10");
    expect(result.markdown).not.toContain("board #20");
    expect(result.markdown).toContain("weeek_queue");
  });

  it("omits the boards section when no aliases are configured", async () => {
    const config = { ...configWithAliases(), boardAliases: undefined } as Config;
    const result = await new GetContext(
      directory,
      projects,
      config,
      sessionProbe,
      new BoardAliasResolver(config),
    ).execute();

    expect(result.structured.boards).toEqual({});
    expect(result.markdown).not.toContain("## Boards (aliases)");
  });
});
