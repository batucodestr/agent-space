# tasks

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "tasks",
 "sourceFile": "apps/frontend/src/ui/Tasks.tsx",
 "title": "Agent Space — Görevler",
 "requiresAuth": true,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token-gate via #token fragment)",
 "navigation": {
  "entry": "Open devUrl with #token=<test token>. App.takeTokenFromFragment() moves the token to sessionStorage and wipes the hash. It lands on Office (view='office').",
  "reach": "Click the sidebar button nav[aria-label='Ana menü'] button:text-is('Görevler'). After the click the topbar h1 reads 'Görevler'. Use an exact-text locator: a loose has-text('Görevler') click once landed on the Approvals view (see observations).",
  "state": "There is no URL routing. A reload returns to Office. Leaving the view and coming back remounts Tasks, which resets the form (prompt, title and agent selection are cleared)."
 },
 "elements": {
  "forms": [
   {
    "id": "new-task",
    "label": "Yeni görev",
    "isHtmlForm": false,
    "note": "This is a div card, not a <form>. Enter does not submit. Submit only happens on a button click, which POSTs /api/tasks {agent_id, project_id, prompt, title|undefined}.",
    "fields": [
     {
      "name": "project",
      "type": "select",
      "selector": "select[aria-label='Proje']",
      "required": true,
      "label": "Proje (aria-label only)",
      "default": "first project from GET /api/projects (live: 'hesapmakinesi', value d1bd06421a)",
      "options": [
       "hesapmakinesi"
      ],
      "emptyState": "When there are no projects, a NoOpt placeholder reads 'Proje yok — önce Projeler ekranından ekleyin'.",
      "validations": [
       "The agent list comes from project.agent_ids filtered to agents known in the store. Changing the project resets the agent to the first choice."
      ],
      "sampleValid": "d1bd06421a",
      "sampleInvalid": "(a project with no agents assigned: the agent select becomes empty and the button stays disabled)"
     },
     {
      "name": "agent",
      "type": "select",
      "selector": "select[aria-label='Ajan']",
      "required": true,
      "label": "Ajan (aria-label only)",
      "default": "ceo ('CEO / Orkestratör')",
      "options": [
       {
        "value": "ceo",
        "text": "CEO / Orkestratör"
       },
       {
        "value": "developer",
        "text": "Yazılım Geliştirici"
       }
      ],
      "emptyState": "When there are no choices, a NoOpt placeholder reads 'Bu projede ajan yok', plus a warn-colored hint 'Bu projeye henüz ajan atanmamış (Projeler ekranından atayın).'",
      "validations": [
       "The submit button is disabled while aid is empty."
      ],
      "sampleValid": "developer",
      "sampleInvalid": ""
     },
     {
      "name": "title",
      "type": "text",
      "selector": "input[placeholder='başlık (isteğe bağlı)']",
      "required": false,
      "label": null,
      "placeholder": "başlık (isteğe bağlı)",
      "maxLength": null,
      "validations": [
       "Optional. Empty is sent as undefined. Filling it alone does not enable the button (verified)."
      ],
      "sampleValid": "README özeti",
      "sampleInvalid": "(none: free text, no client rule)"
     },
     {
      "name": "prompt",
      "type": "textarea",
      "selector": "textarea[placeholder='Ajan ne yapsın?']",
      "required": true,
      "label": null,
      "placeholder": "Ajan ne yapsın?",
      "maxLength": null,
      "validations": [
       "The button is disabled when prompt.trim() is empty (verified: whitespace-only '   ' keeps it disabled; 'README dosyasını özetle' enables it)."
      ],
      "sampleValid": "README dosyasını özetle",
      "sampleInvalid": "   "
     }
    ],
    "submit": {
     "label": "Görevi kuyruğa ekle",
     "selector": "main button:text-is('Görevi kuyruğa ekle')",
     "destructive": false,
     "disabledWhen": "!aid || !prompt.trim()",
     "disabledStyle": "cursor not-allowed, opacity 0.45",
     "initialState": "disabled (prompt empty)",
     "helperText": "ajanın doğrulanmış çalışma ortamı olup boştayken başlar",
     "onSuccess": "Clears prompt and title, clears the error, reloads /api/tasks. Project and agent are kept.",
     "onError": "The <Err> component under the form shows e.message. Not exercised, because submitting was out of scope.",
     "notSubmitted": true
    }
   }
  ],
  "buttons": [
   {
    "label": "Görevi kuyruğa ekle",
    "destructive": false,
    "opens": null,
    "note": "Not clicked (safety)."
   },
   {
    "label": "İptal et",
    "destructive": true,
    "scope": "Rendered only on cards with status queued or running. Calls POST /api/tasks/{id}/cancel with no confirm dialog.",
    "presentInLiveData": false,
    "note": "Not present now (0 queued, 0 running). Must never be clicked on this instance."
   }
  ],
  "links": [],
  "modals": [],
  "tabs": [],
  "tables": [
   {
    "id": "task-board",
    "type": "kanban (CSS grid)",
    "layout": "grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap 12px; align-items start",
    "columns": [
     {
      "header": "Kuyrukta (N)",
      "statuses": [
       "queued"
      ],
      "borderColor": "var(--text-2)",
      "liveCount": 0
     },
     {
      "header": "Çalışıyor (N)",
      "statuses": [
       "running"
      ],
      "borderColor": "var(--info)",
      "liveCount": 0
     },
     {
      "header": "Tamamlandı (N)",
      "statuses": [
       "done"
      ],
      "borderColor": "var(--ok)",
      "liveCount": 0
     },
     {
      "header": "Başarısız / iptal (N)",
      "statuses": [
       "failed",
       "cancelled"
      ],
      "borderColor": "var(--err) / var(--text-3)",
      "liveCount": 1
     }
    ],
    "emptyColumnState": "Header with (0) only. There is no empty-state text.",
    "card": {
     "header": "A clickable div (cursor pointer) that toggles expansion. Only one card can be open at a time.",
     "title": "t.title, or the first 50 chars of t.prompt",
     "meta": "'<agent name> · oluşturan: siz|<agent> · <n> araç çağrısı[ · ↳ <parent title>]'",
     "expanded": "Monospace block with the full prompt (text-2), one line per step ('✔'/'✘' + tool + '→' + first 100 chars of output, failed steps in var(--err)), a UsageLine, the result in a <pre>, and the error in var(--err).",
     "liveSample": {
      "column": "Başarısız / iptal",
      "status": "cancelled",
      "title": "hesapmakinesi klasörüne python ile basit bir hesap makinesi",
      "meta": "CEO / Orkestratör · oluşturan: siz · 0 araç çağrısı",
      "expandedContent": [
       "hesapmakinesi klasörüne python ile basit bir hesap makinesi yaz",
       "cancelled before it started"
      ],
      "borderLeft": "3px solid var(--text-3)",
      "buttons": []
     },
     "verifiedToggle": "One click expands the card, a second click collapses it."
    },
    "sortable": false,
    "filterable": false,
    "pagination": false,
    "rowActions": [
     "expand/collapse (header click)",
     "İptal et (queued/running only)"
    ]
   }
  ],
  "responsive": {
   "1280px": "4 columns of 243px each. No horizontal overflow (scrollWidth 1280).",
   "768px": "3 columns of about 233px, so the 4th column wraps to a second row. No overflow (scrollWidth 768). The hamburger .menu-btn is shown.",
   "375px": "1 column of 331px, stacked vertically. No horizontal overflow (document and main scrollWidth 375). No element extends past the viewport. The sidebar is hidden off-canvas (translateX -228px). The selects are 180px min-width and wrap. Title and textarea are full width (297px).",
   "verdict": "Columns wrap correctly and do not overflow."
  }
 },
 "flows": [
  "Navigate Office -> Görevler via the sidebar and check the h1 'Görevler' and the intro paragraph",
  "The new-task button is disabled on load (empty prompt)",
  "A whitespace-only prompt keeps the button disabled",
  "Entering a non-blank prompt with an agent selected enables the button",
  "A title alone (no prompt) keeps the button disabled",
  "Switching the agent select between ceo and developer",
  "Changing the project resets the agent to the first agent of that project, or shows an empty state with a warning hint when the project has no agents",
  "Submit a task with valid data and check that it appears in 'Kuyrukta' and that prompt and title clear (runner only, mutates state)",
  "Submit error path: the backend rejects and the Err message is shown under the form",
  "Expand and collapse a task card to show prompt, steps, usage, result and error",
  "Cancel a queued or running task with İptal et (destructive, no confirm dialog; seeded data only)",
  "The board reflows to 3 columns at 768px and 1 column at 375px with no horizontal overflow",
  "The form state resets after leaving the view and coming back"
 ],
 "assertions": [
  "Topbar h1 equals 'Görevler' after the sidebar click",
  "'Yeni görev' card shows Proje and Ajan selects, the title input, the prompt textarea and the 'Görevi kuyruğa ekle' button",
  "The Proje select defaults to the first project ('hesapmakinesi')",
  "The Ajan select has options 'CEO / Orkestratör' (ceo) and 'Yazılım Geliştirici' (developer)",
  "The button is disabled when the prompt is empty or whitespace-only, and enabled when the prompt is non-blank and an agent is selected",
  "The button is disabled when only the title is filled",
  "4 column headers are present: 'Kuyrukta (n)', 'Çalışıyor (n)', 'Tamamlandı (n)', 'Başarısız / iptal (n)', and the counts match the card counts",
  "The cancelled card sits in 'Başarısız / iptal' with a var(--text-3) left border and no İptal et button",
  "Clicking the card header shows the full prompt and the error 'cancelled before it started'; a second click hides it",
  "İptal et appears only on queued or running cards",
  "At 375px the grid has 1 track and document.scrollWidth equals innerWidth",
  "At 768px the grid has 3 tracks and the 4th column wraps"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/projects",
   "status": 200,
   "when": "on Tasks mount"
  },
  {
   "method": "GET",
   "url": "/api/tasks",
   "status": 200,
   "when": "on mount and after every WebSocket event (keyed on the latest event id)"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "when": "sidebar approvals badge, refreshed on every event"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "when": "FirstRunBanner"
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "when": "WebSocket resync"
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200,
   "when": "WebSocket resync"
  },
  {
   "method": "POST",
   "url": "/api/tasks",
   "status": null,
   "note": "not exercised"
  },
  {
   "method": "POST",
   "url": "/api/tasks/{id}/cancel",
   "status": null,
   "note": "not exercised"
  },
  {
   "method": "WS",
   "url": "/ws",
   "note": "subprotocols ['agent-space','token.<token>']"
  }
 ],
 "console": {
  "errors": [
   "Failed to load resource: 404 for http://localhost:8799/src/store.ts (see observations)"
  ],
  "warnings": []
 },
 "observations": [
  "Possible shared-browser interference: twice the view switched to Onaylar (Approvals) without a matching action of mine. The first time was right after a has-text('Görevler') click. The second was during plain textarea fill() calls, and it unmounted the Tasks view. Nothing in App.tsx, store.ts or Shell.tsx switches views automatically. A capture-phase click logger, installed after the second switch, recorded only my own click, and the view then stayed stable for 8s or more. The 404 for /src/store.ts (a dev-only path, store.ts exposes window.__store only in DEV) looks like another client trying import('/src/store.ts') in this production build. If runners share a Playwright MCP, isolate them. Otherwise test-author should assert h1 'Görevler' before each step.",
  "There is no <form> element and no <label>: the title input and the prompt textarea are identified only by placeholder (labels.length is 0, no aria-label). The selects have aria-labels. Suggested a11y bug: placeholder used as label.",
  "The card expand trigger is a plain div with onClick: no role='button', no tabindex, no aria-expanded. It is not keyboard-accessible. Suggested a11y bug.",
  "İptal et has no confirmation step. It immediately POSTs cancel, which is destructive.",
  "The task error text 'cancelled before it started' is English in a Turkish UI (backend string). Possible i18n gap.",
  "The page has no empty-state copy per column. An empty column shows only 'Name (0)'."
 ]
}
```
