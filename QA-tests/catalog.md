# QA catalog — Agent Space

Generated 2026-12-23T15:23:03+00:00 by /qa-my-app:init. Dev URL `http://localhost:8799/`; every task opens `/#token=${QA_TOKEN}` and reaches its view through the sidebar (no URL routing).

| View | Auth | Source | Tasks |
|---|---|---|---|
| office | token | `apps/frontend/src/office/PixelOffice.tsx` | T01-office-load-and-hud, T02-office-agent-panel, T03-office-agent-panel-actions, T04-office-zoom-and-pan, T05-office-chat-plan, T06-office-chat-approve-run |
| dashboard | token | `apps/frontend/src/ui/Dashboard.tsx` | T07-dashboard-overview-live-stats, T08-dashboard-stat-grid-layout, T09-dashboard-card-navigation, T10-dashboard-system-health-and-events, T11-dashboard-agent-panel, T12-dashboard-agent-panel-queue-task |
| agents | token | `apps/frontend/src/ui/Agents.tsx` | T13-agents-list-and-selection, T14-agents-create-agent, T15-agents-new-agent-validation, T16-agents-permission-level, T17-agents-ai-model-and-runtime, T18-agents-run-task-and-task-list, T95-agents-blocked-reason-and-recovery, T97-agents-bulk-model-and-logos |
| tasks | token | `apps/frontend/src/ui/Tasks.tsx` | T19-tasks-render-and-navigation, T20-tasks-create-task, T21-tasks-form-validation, T22-tasks-destructive-cancel, T23-tasks-card-expand, T24-tasks-responsive |
| approvals | token | `apps/frontend/src/ui/Approvals.tsx` | T25-approvals-render-and-empty-state, T26-approvals-risky-command, T27-approvals-file-change, T28-approvals-integration-action, T29-approvals-mixed-inbox-badge-live, T30-approvals-error-paths |
| comms | token | `apps/frontend/src/ui/Comms.tsx` | T31-comms-render-and-recipient, T32-comms-composer-validation, T33-comms-send-message, T34-comms-error-paths, T35-comms-responsive |
| content | token | `apps/frontend/src/ui/Content.tsx` | T37-content-tabs-and-render, T38-content-create-task, T39-content-script-and-image-generation, T40-content-video-assembly, T41-content-approval-queue, T42-content-settings-config |
| projects | token | `apps/frontend/src/ui/Projects.tsx` | T43-projects-render-and-navigation, T44-projects-add-project, T45-projects-add-validation, T46-projects-discover-and-register, T47-projects-agent-assignment, T48-projects-destructive-remove |
| files | token | `apps/frontend/src/ui/Files.tsx` | T49-files-browse-navigate, T50-files-open-text-and-binary, T51-files-edit-save, T52-files-search, T53-files-pending-changes-mocked, T54-files-machine-switch-remote-mocked |
| integrations | token | `apps/frontend/src/ui/Integrations.tsx` | T55-integrations-render-tabs-search, T56-integrations-editor-modal-keyboard, T57-integrations-save-and-test-mocked, T58-integrations-form-validation, T59-integrations-web-seed-and-remove, T60-integrations-incoming-hook-and-actions |
| terminal | token | `apps/frontend/src/ui/Terminal.tsx` | T61-terminal-render-and-folder-list, T62-terminal-run-command, T63-terminal-command-validation-and-errors, T64-terminal-command-history, T65-terminal-destructive-kill-and-approvals, T66-terminal-responsive-and-a11y |
| servers | token | `apps/frontend/src/ui/Servers.tsx` | T67-servers-render-and-empty-state, T68-servers-auth-type-conditional-fields, T69-servers-add-and-remove-server, T70-servers-form-validation, T71-servers-discovery-tailscale-ssh-config, T72-servers-server-card-actions |
| usage | token | `apps/frontend/src/ui/UsageDiag.tsx` | T73-usage-view-render, T74-usage-populated-tables, T75-usage-budget-save, T76-usage-budget-validation, T77-usage-known-defects, T78-usage-narrow-and-refresh |
| settings | token | `apps/frontend/src/ui/Settings.tsx` | T79-settings-sections-and-language, T80-settings-claude-keyless-card, T81-settings-provider-key-form-validation, T82-settings-provider-key-lifecycle-mocked, T83-settings-allowed-folders, T84-settings-security-vault-audit, T96-settings-working-mode |
| diagnostics | token | `apps/frontend/src/ui/UsageDiag.tsx` | T85-diagnostics-open-and-read-checklist, T86-diagnostics-rerun-and-error-handling, T87-diagnostics-known-defects |
| token-gate | public | `apps/frontend/src/App.tsx` | T91-token-gate-render-and-manual-unlock, T92-token-gate-invalid-and-wrong-token, T93-token-gate-deep-link-fragment, T94-token-gate-hashchange-open-tab |

16 views, 93 tasks. Run with `/qa-my-app:run-all`; check health with `/qa-my-app:status`; re-sync after code changes with `/qa-my-app:sync`.
