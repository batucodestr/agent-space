# terminal

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "terminal",
 "sourceFile": "apps/frontend/src/ui/Terminal.tsx",
 "title": "Agent Space (h1: Terminal, subtitle 'Komut çalıştırın, çıktıyı canlı izleyin', live badge 'Canlı')",
 "urlAfterLoad": "http://localhost:8799/ (token hash is stripped from URL after load; token kept in sessionStorage 'as_token', sent as header X-Agent-Space-Token)",
 "requiresAuth": true,
 "authFailed": false,
 "guards": [
  "TokenGate"
 ],
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token holder)",
 "navigation": "Open devUrl with #token=<token>, lands on Office ('Ofis'), click getByRole('button', { name: 'Terminal', exact: true }) in navigation 'Ana menü' (group 'Altyapı').",
 "observedState": {
  "servers": 0,
  "roots": [
   {
    "path": "<scratchpad>/work",
    "level": 2
   }
  ],
  "projects": [
   {
    "path": "<scratchpad>/work/hesapmakinesi",
    "server_id": null
   }
  ],
  "runs": 0,
  "pendingApprovals": 0,
  "globalBanner": "status region above main: AI provider not configured, button 'AI sağlayıcısı ekle' (outside this view's scope)"
 },
 "elements": {
  "forms": [
   {
    "id": "terminal-exec",
    "label": "Command runner (not a <form>; inputs plus button in a flex row)",
    "fields": [
     {
      "name": "Makine",
      "type": "select",
      "locator": "getByRole('combobox', { name: 'Makine' })",
      "required": false,
      "default": "",
      "options": [
       {
        "value": "",
        "label": "yerel"
       },
       "...one option per /api/servers entry (value = server id, label = name)"
      ],
      "behavior": "On change, refetches GET /api/projects and, for a server, GET /api/servers/{sid}/roots (otherwise GET /api/roots), then rebuilds the folder list and resets cwd to its first entry",
      "validations": [],
      "sampleValid": "",
      "sampleInvalid": null
     },
     {
      "name": "Çalışma klasörü",
      "type": "select",
      "locator": "getByRole('combobox', { name: 'Çalışma klasörü' })",
      "required": "implicit (backend enforces)",
      "default": "first entry of the list",
      "optionsSource": "project paths whose server_id matches the selected machine, plus root paths with level >= 3, deduplicated",
      "emptyState": "disabled option 'İzinli klasör yok — Ayarlar'dan ekleyin' (NoOpt) when the list is empty",
      "observedOptions": [
       "<scratchpad>/work/hesapmakinesi"
      ],
      "validations": [
       "backend: the folder's root must grant level >= 3, otherwise 403 with detail 'this directory grants level N; the operation needs level 3'"
      ],
      "sampleValid": "a folder under a level-3 root (none exists in the current seed)",
      "sampleInvalid": "<scratchpad>/work/hesapmakinesi (under the level-2 root, gives 403)"
     },
     {
      "name": "komut",
      "type": "text",
      "locator": "getByRole('textbox', { name: 'komut (seçili klasörde sizin adınıza çalışır)' }) (accessible name comes only from the placeholder: no label or aria-label)",
      "required": "client-side: whitespace-only is a silent no-op",
      "placeholder": "komut (seçili klasörde sizin adınıza çalışır)",
      "maxLength": null,
      "keyboard": {
       "Enter": "runs the command",
       "ArrowUp": "recalls an older history entry",
       "ArrowDown": "recalls a newer entry, or clears the input past the newest"
      },
      "history": "in-memory per mount (lost on view change); the newest entry is pushed on every run attempt, even a failed one",
      "validations": [
       "empty or whitespace-only: no request sent and no error shown (verified: click and Enter with '   ' gave 0 POSTs)",
       "backend risk check: response status 'pending_approval' shows Err 'Onayınız gerekiyor: <reasons>'"
      ],
      "sampleValid": "echo qa-probe",
      "sampleInvalid": "   "
     }
    ],
    "submit": {
     "label": "Çalıştır",
     "locator": "getByRole('button', { name: 'Çalıştır', exact: true })",
     "destructive": false,
     "request": "POST /api/exec {command, cwd, server_id?}"
    },
    "errorDisplay": "Err component below the row: text prefixed with '⚠', red box, no role='alert' or aria-live"
   }
  ],
  "buttons": [
   {
    "label": "Çalıştır",
    "destructive": false,
    "action": "POST /api/exec; on success selects run_id, clears the input and refreshes runs and approvals"
   },
   {
    "label": "Durdur",
    "destructive": true,
    "visibleWhen": "the selected run has status 'running' and no done event yet",
    "action": "POST /api/runs/{id}/kill then refresh",
    "observed": false
   },
   {
    "label": "Onayla ve çalıştır",
    "destructive": true,
    "visibleWhen": "a pending approval exists (one card per approval)",
    "action": "POST /api/approvals/{id}/approve; selects r.run.run_id if returned",
    "observed": false
   },
   {
    "label": "Reddet",
    "destructive": true,
    "visibleWhen": "a pending approval exists",
    "action": "POST /api/approvals/{id}/reject then refresh (no .catch, so errors are swallowed)",
    "observed": false
   },
   {
    "label": "Hamburger / menu toggle",
    "destructive": false,
    "visibleWhen": "viewport <= 820px",
    "action": "opens the off-canvas sidebar (.sidebar.open plus .scrim.open)"
   }
  ],
  "links": [],
  "modals": [],
  "tabs": [],
  "lists": [
   {
    "id": "runs-list",
    "title": "Çalıştırmalar",
    "emptyState": "Henüz çalıştırma yok.",
    "row": "clickable div (not a button: no role and no keyboard focus): prefix '● ' if running, '✔ ' if exit 0, else '✘ '; then '⇄ ' for remote runs; then the command cut to 28 chars",
    "selectedStyle": "color var(--info)",
    "onClick": "selects the run; fetches GET /api/runs/{id} for its output if not cached in the store"
   },
   {
    "id": "pending-approvals-inline",
    "title": "Onay gerekli",
    "content": "(actor: reasons), then mono '<cwd> $ <command>', then the Onayla ve çalıştır and Reddet buttons",
    "source": "GET /api/approvals?status=pending, refreshed whenever a new store event arrives"
   }
  ],
  "outputPane": {
   "header": "'Bir çalıştırma seçin ya da başlatın' when nothing is selected; otherwise '<command> — <status> (çıkış kodu N)'",
   "body": "<pre> of the output lines joined with newlines, pre-wrap, scrollable; live lines come from the store (runOutput/runDone, fed by the event stream)",
   "killButton": "Durdur, shown inline in the header while running"
  },
  "layout": {
   "container": ".split-2 grid: 'var(--split, 260px) minmax(0,1fr)'",
   "wide1280": "columns '260px 756px' (runs on the left, controls and output on the right)",
   "narrow800": "single column 776px; the runs card stacks above the controls and output; no horizontal overflow (scrollWidth 800); sidebar becomes off-canvas behind a menu button",
   "mobile375": "single column 351px; Makine and folder select on one row, command input and Çalıştır on the next; no horizontal overflow; the output card shrinks to about 55px tall because the page column has overflow hidden",
   "screenshots": [
    "<scratch>/terminal-800.png",
    "<scratch>/terminal-375.png"
   ]
  }
 },
 "probeResult": {
  "command": "echo qa-probe (the only command attempted)",
  "cwd": "<scratchpad>/work/hesapmakinesi (the only option offered)",
  "response": "POST /api/exec returned 403, detail 'this directory grants level 2; the operation needs level 3'",
  "ui": "Err shown with that English text; no run created (list still says 'Henüz çalıştırma yok.'); input keeps 'echo qa-probe' because it is cleared only on success; the entry is still pushed to history",
  "liveOutputFlow": "not observable: no run could start in the only offered folder"
 },
 "findings": [
  {
   "severity": "high",
   "title": "Folder dropdown offers a folder where commands cannot run",
   "detail": "cwds = project paths (not filtered by level) plus roots with level >= 3. The project 'hesapmakinesi' sits under a level-2 root, so the only offered folder always gives 403 on exec. Root paths are filtered by level but project paths are not.",
   "where": "Terminal.tsx line 14"
  },
  {
   "severity": "medium",
   "title": "Command history gets stuck after pressing ArrowDown past the newest entry",
   "detail": "ArrowDown decrements hi with no lower bound (-1, -2, -3, ...). ArrowUp computes min(hi+1, len-1), which is still negative, so hist[i] is undefined and hi is never updated. Verified: after Down x2 (on top of earlier Downs), three ArrowUp presses all left the input empty. Recall stays broken until the next run resets hi.",
   "where": "Terminal.tsx line 45"
  },
  {
   "severity": "low",
   "title": "Backend error text is English inside a Turkish UI",
   "detail": "Err shows the raw backend detail 'this directory grants level 2; the operation needs level 3'."
  },
  {
   "severity": "low",
   "title": "Accessibility gaps",
   "detail": "The command input has no label or aria-label (its name comes only from the placeholder). Run rows are clickable divs that cannot be reached by keyboard. Err has no role='alert' or aria-live."
  },
  {
   "severity": "low",
   "title": "Reject errors are swallowed",
   "detail": "The Reddet POST has no .catch, so a failure is invisible to the user."
  },
  {
   "severity": "low",
   "title": "Live output pane is tiny at mobile width",
   "detail": "At 375px the output card is about 55px tall."
  }
 ],
 "flows": [
  "Navigate to Terminal via the sidebar and see the intro, runs list, controls and empty output pane",
  "Run a command in an allowed (level >= 3) folder; the run is auto-selected, the input clears and live output streams into the pane with status and exit code",
  "Run in a folder below level 3 and get a 403 error message (currently the default state)",
  "Submit an empty or whitespace command: no request, no error",
  "Recall earlier commands with ArrowUp and ArrowDown",
  "Select an earlier run from the list to load its output (GET /api/runs/{id})",
  "Kill a running run with Durdur (destructive; not exercised)",
  "A risky command goes to pending_approval, shows 'Onayınız gerekiyor: ...' and an inline 'Onay gerekli' card; approve (runs it and selects it) or reject (not exercised)",
  "Switch Makine to a remote server: the folder list reloads from /api/servers/{sid}/roots (no servers configured now)",
  "Responsive: at 820px or less the two columns stack and the sidebar becomes off-canvas"
 ],
 "assertions": [
  "h1 'Terminal' is visible after clicking the sidebar button",
  "'Çalıştırmalar' list shows 'Henüz çalıştırma yok.' when GET /api/runs returns []",
  "Makine select defaults to 'yerel'",
  "Çalışma klasörü shows only folders where exec is allowed (currently FAILS: it offers a level-2 project folder)",
  "Clicking Çalıştır or pressing Enter with an empty or whitespace command sends no POST /api/exec",
  "A 403 exec shows '⚠ this directory grants level 2; the operation needs level 3' and creates no run",
  "After one run attempt, ArrowUp fills the input with the last command and ArrowDown clears it",
  "After pressing ArrowDown several times, ArrowUp still recalls the last command (currently FAILS)",
  "The output header reads 'Bir çalıştırma seçin ya da başlatın' when nothing is selected",
  "At width 800 the .split-2 grid has 1 column and the runs card sits above the output column, with no horizontal scroll",
  "At width 1280 the .split-2 grid columns are '260px 1fr'",
  "Durdur appears only for a running, selected run",
  "Pending approval cards show the 'Onayla ve çalıştır' and 'Reddet' buttons"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "note": "app shell"
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200,
   "note": "requested twice on view mount"
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200,
   "note": "requested twice on mount: initial refresh plus the events effect"
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "note": "requested twice on mount"
  },
  {
   "method": "GET",
   "url": "/api/roots",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/projects",
   "status": 200
  },
  {
   "method": "POST",
   "url": "/api/exec",
   "status": 403,
   "note": "echo qa-probe in the offered level-2 folder"
  },
  {
   "method": "GET",
   "url": "/api/runs/{id}",
   "status": null,
   "note": "not observed (no run to select)"
  },
  {
   "method": "GET",
   "url": "/api/servers/{sid}/roots",
   "status": null,
   "note": "not observed (no servers)"
  },
  {
   "method": "POST",
   "url": "/api/runs/{id}/kill",
   "status": null,
   "note": "not exercised"
  },
  {
   "method": "POST",
   "url": "/api/approvals/{id}/approve",
   "status": null,
   "note": "not exercised"
  },
  {
   "method": "POST",
   "url": "/api/approvals/{id}/reject",
   "status": null,
   "note": "not exercised"
  }
 ],
 "seedingNotes": "Testing a real run needs either a level-3 root (Ayarlar) or a project under one. A pending approval needs a command the backend flags as risky. Killing a run needs a long-running command.",
 "console": {
  "errors": [
   "Failed to load resource: the server responded with a status of 403 (Forbidden) (from POST /api/exec)"
  ],
  "warnings": []
 },
 "notes": "All work ran in a dedicated browser.newContext(), which was closed at the end. Only 'echo qa-probe' was attempted, and the backend refused it (403), so no command actually ran. Nothing was killed, approved or rejected; Kilitle and the close button were not touched. Memory was not persisted: this agent has no Write tool."
}
```
