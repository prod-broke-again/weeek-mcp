import type { SessionStore } from "../../infrastructure/session/SessionStore.js";
import type { WeeekSessionCommentRepository } from "../../infrastructure/weeek/repositories/WeeekSessionCommentRepository.js";
import { DomainError } from "../../domain/shared/errors.js";

export class ImportSession {
  constructor(
    private readonly store: SessionStore,
    private readonly sessionProbe: WeeekSessionCommentRepository,
  ) {}

  async execute(input: { payload: string }) {
    const data = this.store.parseImportPayload(input.payload);
    await this.store.save(data);
    this.sessionProbe.resetProbeCache();

    const probe = await this.sessionProbe.probe();
    if (!probe.ok) {
      throw new DomainError(
        "UNAUTHORIZED",
        "Session saved but probe failed (cookie expired or wrong workspace). Copy a fresh JSON from app.weeek.net console snippet and import again.",
        { details: { workspaceId: data.workspaceId, reason: probe.reason } },
      );
    }

    return {
      markdown: [
        "# Session imported",
        "",
        `- Workspace: ${probe.workspaceId}`,
        `- Saved to: \`${this.store.filePath}\``,
        "",
        "Project documents are now available via `weeek_get_project_documents`.",
      ].join("\n"),
      structured: {
        sessionDocuments: "ready" as const,
        workspaceId: probe.workspaceId ?? data.workspaceId,
        sessionFilePath: this.store.filePath,
      },
    };
  }
}
