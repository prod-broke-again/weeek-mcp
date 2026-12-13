import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { SessionCommentRepository } from "../../domain/ports/SessionCommentRepository.js";
import type { Config } from "../../infrastructure/config/Config.js";
import { aliasForProject, presentProjects } from "../presenters/ProjectPresenter.js";
import { memberDisplayName } from "../../domain/workspace/entities.js";
import { BoardAliasResolver } from "../aliases/BoardAliasResolver.js";

export class GetContext {
  private readonly boardAliases: BoardAliasResolver;

  constructor(
    private readonly directory: DirectoryRepository,
    private readonly projects: ProjectRepository,
    private readonly config: Config,
    private readonly sessionProbe: SessionCommentRepository,
    boardAliases?: BoardAliasResolver,
  ) {
    this.boardAliases = boardAliases ?? new BoardAliasResolver(config);
  }

  async execute() {
    const [me, workspace, projects, sessionReady] = await Promise.all([
      this.directory.me(),
      this.directory.workspace(),
      this.projects.list(),
      this.sessionProbe.probe().then((p) => p.ok),
    ]);

    const sessionDocuments = sessionReady ? "ready" : "missing";
    const defaultProjectBoards =
      this.config.defaultProjectId === undefined
        ? this.boardAliases.list()
        : this.boardAliases.listForProject(this.config.defaultProjectId);
    const boards = Object.fromEntries(
      defaultProjectBoards.map((board) => [
        board.alias ?? String(board.boardId),
        {
          boardId: board.boardId,
          ...(board.name !== undefined ? { name: board.name } : {}),
          ...(board.projectId !== undefined ? { projectId: board.projectId } : {}),
          stages: board.stages,
        },
      ]),
    );

    const markdown = [
      "# Weeek MCP context",
      "",
      `**User:** ${memberDisplayName(me)} <${me.email}> (\`${me.id}\`)`,
      `**Workspace:** ${workspace.title} (#${workspace.id})`,
      `**Default project:** ${this.config.defaultProjectId ?? "(not set — pass projectId or alias)"}`,
      `**Read whitelist:** ${this.config.readOnlyProjects.length ? this.config.readOnlyProjects.join(", ") : "(all visible projects)"}`,
      `**Write whitelist:** ${
        !this.config.allowWrite
          ? "(writes disabled)"
          : this.config.writeProjects.length
            ? this.config.writeProjects.join(", ")
            : "(any readable project)"
      }`,
      `**Write tools:** ${this.config.allowWrite ? "enabled" : "disabled (WEEEK_ALLOW_WRITE=false)"}`,
      `**Browser session (for project documents):** ${sessionDocuments}${sessionDocuments === "missing" ? " — call `weeek_auth_status`" : ""}`,
      `**Max attachment:** ${this.config.maxAttachmentBytes} bytes`,
      "",
      "## Write policy",
      "- Call write tools only after the user explicitly asked for this change or confirmed your proposal (“да” / “yes”).",
      "- Never create, edit, move, or delete tasks or comments on your own initiative.",
      "- Write tools (`weeek_create_task`, `weeek_update_task`, `weeek_move_task`, `weeek_delete_task`, `weeek_add_comment`, `weeek_delete_comment`) execute directly in one step; a second confirmation is not required.",
      "",
      "## API limits (honest)",
      "- Task comments (read/create/delete): official Weeek Public API (no browser session needed)",
      "- Project documents / Knowledge Base (`weeek_get_project_documents`): via browser session only (not in Public API)",
      "- Attachment URLs (service=weeek) expire in ~1 hour",
      "",
      "## Projects",
      presentProjects(projects, this.config),
      "",
      ...(defaultProjectBoards.length > 0
        ? [
            "## Boards (aliases)",
            "- Use `weeek_queue` with `board=<alias>` and `stage=todo|in_progress|review|active|done`.",
            ...defaultProjectBoards.map((board) => `- ${this.boardAliases.describe(board)}`),
            "",
          ]
        : []),
      "## Suggested next calls",
      "1. `weeek_queue` — one-call queue for a board alias + stage",
      "2. `weeek_search_tasks` — find work",
      "3. `weeek_get_task` — full card + comments + attachment ids",
      "4. `weeek_read_attachment` — view image/text",
    ].join("\n");

    return {
      markdown,
      structured: {
        user: { id: me.id, email: me.email, name: memberDisplayName(me) },
        workspace: { id: workspace.id, title: workspace.title },
        defaultProjectId: this.config.defaultProjectId ?? null,
        readOnlyProjects: this.config.readOnlyProjects,
        writeProjects: this.config.writeProjects,
        allowWrite: this.config.allowWrite,
        sessionDocuments,
        boards,
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          alias: aliasForProject(this.config, p.id) ?? null,
          isDefault: this.config.defaultProjectId === p.id,
        })),
        capabilities: {
          comments: true,
          weeekDocs: sessionReady,
          attachments: true,
          write: this.config.allowWrite,
        },
        writeFlow: "direct",
      },
    };
  }
}
