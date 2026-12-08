import type { SessionCommentRepository } from "../../domain/ports/SessionCommentRepository.js";
import type { SessionStore } from "../../infrastructure/session/SessionStore.js";
import { authOnboardingMarkdown } from "../../infrastructure/session/consoleSnippet.js";

export class GetAuthStatus {
  constructor(
    private readonly sessionProbe: SessionCommentRepository,
    private readonly store: SessionStore,
  ) {}

  async execute() {
    const configured = await this.sessionProbe.hasSessionConfigured();
    const probe = configured
      ? await this.sessionProbe.probe()
      : { ok: false as const, reason: "no_session" };
    const ready = probe.ok;

    const lines = [
      "# Weeek session auth (project documents)",
      "",
      `- Configured: ${configured ? "yes" : "no"}`,
      `- Valid: ${ready ? "yes" : "no"}`,
      `- Workspace: ${probe.workspaceId ?? "—"}`,
      `- Session file: \`${this.store.filePath}\``,
      "",
    ];

    if (ready) {
      lines.push(
        "Session is ready for `weeek_get_project_documents`. (Task comments use the official Public API and do not require a browser session.)",
      );
    } else {
      lines.push(authOnboardingMarkdown(this.store.filePath));
    }

    return {
      markdown: lines.join("\n"),
      structured: {
        sessionDocuments: ready ? "ready" : "missing",
        configured,
        valid: ready,
        workspaceId: probe.workspaceId ?? null,
        sessionFilePath: this.store.filePath,
        reason: ready ? null : (probe.reason ?? "no_session"),
      },
    };
  }
}
