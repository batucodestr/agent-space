# files

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "files",
 "sourceFile": "apps/frontend/src/ui/Files.tsx",
 "title": "Agent Space",
 "pageHeading": "Dosyalar",
 "requiresAuth": true,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token-gated)",
 "access": {
  "entry": "Open http://localhost:8799/#token=<TOKEN>. The app lands on the Office view, then click getByRole('button', { name: 'Dosyalar', exact: true }) in navigation 'Ana menü'. The URL stays at http://localhost:8799/ because there is no URL routing.",
  "authTransport": "The token from the hash is sent on every API call as the request header 'x-agent-space-token'.",
  "doNotClick": [
   "Kilitle (token'ı unut)",
   "Agent Space'i kapat",
   "Kaydet",
   "Kabul et",
   "Reddet"
  ]
 },
 "environmentStateObserved": {
  "remoteServers": "GET /api/servers returned []. The 'Makine' select has only the 'Bu makine (yerel)' option.",
  "roots": "GET /api/roots returned one root: <scratchpad>/work, level 2.",
  "rootListing": "Contains only the 'hesapmakinesi' dir (blocked:false, symlink:false).",
  "hesapmakinesiListing": "Empty (GET fs/list returned []). There were no files to open, so the file viewer, the Kaydet button and the binary-file card could not be seen live.",
  "pendingChanges": "GET /api/changes?status=pending returned []. The pending-edits section is not rendered."
 },
 "elements": {
  "forms": [
   {
    "id": "file-search",
    "label": "Search in current directory (no <form> element; an input plus a button)",
    "fields": [
     {
      "name": "search",
      "type": "text",
      "required": false,
      "label": null,
      "accessibleName": "ad/içerik ara (from the placeholder only; no aria-label, id or name)",
      "placeholder": "ad/içerik ara",
      "maxLength": null,
      "validations": [],
      "sampleValid": "hesap",
      "sampleInvalid": "",
      "notes": "No client-side validation. An empty query is sent as q= and returns 200 []. Locally the request is GET /api/fs/search?path=<dir>&q=<q>&content=true. On a remote server it is GET /api/servers/{sid}/fs/search?path=<dir>&q=<q>, with no content flag."
     }
    ],
    "submit": {
     "label": "Ara",
     "destructive": false,
     "disabledWhen": "dir is empty (only before the first fs/list succeeds); it was enabled once loaded",
     "trigger": "click only; pressing Enter in the input does nothing because there is no form"
    },
    "results": "When hits.length > 0, a mono list of clickable divs is shown, each with text path.replace(dir,'') plus ':line' if present. Clicking one opens the file via fs/read. A 'temizle' <a> with no href clears the hits. When there are 0 hits nothing is shown (no empty state)."
   },
   {
    "id": "file-editor",
    "label": "File viewer / editor (right pane)",
    "fields": [
     {
      "name": "content",
      "type": "textarea",
      "required": false,
      "label": null,
      "accessibleName": "none (unlabelled textbox; no aria-label or placeholder)",
      "readOnly": false,
      "spellCheck": false,
      "validations": [],
      "sampleValid": "print('merhaba')\n",
      "sampleInvalid": null,
      "notes": "Always rendered and editable even with no file selected; it holds an empty value then. It is replaced by the card 'İkili dosya ({size} bayt)' when file.binary is true."
     }
    ],
    "submit": {
     "label": "Kaydet",
     "destructive": true,
     "visibleWhen": "a file is open and it is not binary",
     "request": "PUT {base}/fs/write with body {path, content, expected_sha: file.sha}",
     "onSuccess": "Shows the heading 'Son değişiklik' with a Diff of r.diff and updates file.sha.",
     "onError": "Err banner (for example a sha conflict)",
     "probed": false,
     "reason": "Inventory only; must not write."
    },
    "header": "A span shows file.path, or 'Bir dosya seçin' when no file is open."
   }
  ],
  "selects": [
   {
    "ariaLabel": "Makine",
    "options": [
     "Bu makine (yerel)  [value '']",
     "<server.name> (uzak)  [value server.id], one per /api/servers entry; none present"
    ],
    "effect": "Sets sid. base becomes /api/servers/{sid}. Resets dir, entries, file, hits and err, then GETs {base}/roots and auto-opens roots[0]."
   },
   {
    "ariaLabel": "İzinli klasöre git",
    "controlledValue": "always '' (it resets to the placeholder after each choice)",
    "options": [
     "İzinli klasöre git… [value '']",
     "<scratchpad>/work"
    ],
    "effect": "Choosing a root calls GET {base}/fs/list?path=<root> and clears err."
   }
  ],
  "buttons": [
   {
    "label": "Ara",
    "destructive": false,
    "opens": null,
    "action": "GET {base}/fs/search"
   },
   {
    "label": "Kaydet",
    "destructive": true,
    "opens": null,
    "action": "PUT {base}/fs/write",
    "conditional": "file open and not binary"
   },
   {
    "label": "Kabul et",
    "destructive": true,
    "opens": null,
    "action": "POST /api/changes/{id}/accept, then reload pending",
    "conditional": "per pending change; none present"
   },
   {
    "label": "Reddet",
    "destructive": true,
    "opens": null,
    "action": "POST /api/changes/{id}/reject, then reload pending",
    "conditional": "per pending change; none present"
   }
  ],
  "clickableNonButtons": [
   {
    "text": "..",
    "role": "none (div, cursor:pointer)",
    "action": "open(up) where up = dir minus its last segment, or '/'",
    "notes": "Always shown when dir is set, including at the allowed root. Clicking it at the root returns 403 and the error '⚠ path is outside the authorized directories'."
   },
   {
    "text": "▸ <dirName>",
    "role": "none (div)",
    "action": "GET fs/list for <dir>/<name>",
    "style": "color var(--info)"
   },
   {
    "text": "  <fileName>",
    "role": "none (div)",
    "action": "GET fs/read for <dir>/<name>",
    "style": "color var(--text)"
   },
   {
    "text": "<name> 🔒",
    "role": "none (div)",
    "action": "none (blocked entry, cursor not-allowed, color var(--text-3))",
    "observed": false
   },
   {
    "text": "<search hit path>[:line]",
    "role": "none (div)",
    "action": "openFile(hit.path)"
   },
   {
    "text": "temizle",
    "role": "a without href (not focusable)",
    "action": "clears search hits"
   }
  ],
  "links": [],
  "sidebarNav": [
   "Ofis",
   "Panel",
   "Ajanlar",
   "Görevler",
   "Onaylar",
   "İletişim",
   "İçerik Stüdyosu",
   "Projeler",
   "Dosyalar",
   "Entegrasyonlar",
   "Terminal",
   "Sunucular",
   "Kullanım ve Maliyet",
   "Sistem Tanılama",
   "Ayarlar",
   "Kilitle (token'ı unut) [DO NOT CLICK]"
  ],
  "globalBanner": {
   "role": "status",
   "text": "Prompt to connect your own AI provider",
   "button": "AI sağlayıcısı ekle"
  },
  "modals": [],
  "tabs": [],
  "tables": [],
  "lists": [
   {
    "id": "dir-entries",
    "itemSelectorHint": "main div whose text starts with '▸ ' (dir) or two spaces (file)",
    "sortable": false,
    "filterable": false,
    "pagination": false
   },
   {
    "id": "pending-agent-changes",
    "heading": "İncelemenizi bekleyen ajan düzenlemeleri ({n})",
    "rendered": "only when pending.length > 0 (not present now)",
    "item": "A card with '{actor} → {path}', a Diff, and the buttons 'Kabul et' and 'Reddet'.",
    "rowActions": [
     "Kabul et",
     "Reddet"
    ]
   }
  ],
  "feedback": [
   {
    "type": "error-banner",
    "component": "Err",
    "format": "'⚠ ' plus the backend error message (English)",
    "observedText": "⚠ path is outside the authorized directories",
    "clearedBy": "any successful open, openFile or save, or a machine change"
   },
   {
    "type": "diff",
    "heading": "Son değişiklik",
    "conditional": "after a successful save"
   }
  ]
 },
 "validationProbes": [
  {
   "action": "Click '..' while at the allowed root",
   "result": "GET /api/fs/list?path=<scratchpad> returned 403. The UI showed '⚠ path is outside the authorized directories'. dir and entries stayed unchanged."
  },
  {
   "action": "Search 'hesap' at the root",
   "result": "200 []. No hits rendered and no empty-state message."
  },
  {
   "action": "Search 'zzqq_nomatch_123'",
   "result": "200 []. No hits rendered and no empty-state message."
  },
  {
   "action": "Search with an empty query",
   "result": "Request sent with q= and returned 200 []. Nothing rendered and no client validation."
  },
  {
   "action": "Search 'a' inside the empty hesapmakinesi",
   "result": "200 []"
  }
 ],
 "flows": [
  "Open the Files view from the sidebar. roots load and roots[0] is auto-listed.",
  "Switch machine via the 'Makine' select (local or remote). base switches to /api/servers/{sid} and state resets.",
  "Jump to an allowed root via the 'İzinli klasöre git' select. The select resets to its placeholder.",
  "Drill into a directory ('▸ hesapmakinesi'). The path label updates and the entries list refreshes.",
  "Navigate up with '..'. Above the root this produces a 403 error banner.",
  "Open a text file and see its path in the header, its content in the textarea and the Kaydet button.",
  "Open a binary file and see the 'İkili dosya (N bayt)' card with no Kaydet.",
  "Edit and save a file: PUT fs/write with expected_sha shows the 'Son değişiklik' diff, and a sha mismatch shows the Err banner (destructive; needs a seeded scratch file).",
  "Search by name or content in the current dir, open a hit, and clear the hits with 'temizle'.",
  "Review pending agent edits: diff card with Kabul et and Reddet (destructive; needs a seeded pending change)."
 ],
 "assertions": [
  "Heading 'Dosyalar' (h1) is visible after clicking sidebar 'Dosyalar'.",
  "Intro paragraph begins 'İzin verilen klasörlerdeki dosyalara göz atın'.",
  "The 'Makine' combobox defaults to 'Bu makine (yerel)'.",
  "The 'İzinli klasöre git' combobox lists every path from GET /api/roots, and its value stays ''.",
  "On load the path label equals roots[0].path, and the entries include '▸ hesapmakinesi'.",
  "Clicking '▸ hesapmakinesi' changes the path label to '<root>/hesapmakinesi'. The listing is currently empty apart from '..'.",
  "Clicking '..' from hesapmakinesi returns to the root path.",
  "Clicking '..' at the root shows the text '⚠ path is outside the authorized directories' and the path label is unchanged.",
  "Choosing the root in the 'İzinli klasöre git' select clears the error banner.",
  "With no file open the header reads 'Bir dosya seçin' and there is no 'Kaydet' button.",
  "The Ara button is enabled once a directory is loaded.",
  "Search requests include content=true for local and omit it for remote.",
  "With 0 pending changes the heading 'İncelemenizi bekleyen ajan düzenlemeleri' is absent.",
  "No uncaught page errors during browse and search."
 ],
 "observedIssues": [
  "UX: '..' is offered at the allowed root and leads straight to a 403 error banner.",
  "UX: a search with zero results shows no empty-state message, so it can't be told apart from 'search not run'.",
  "UX: an empty search query is allowed and sent to the backend (q=).",
  "i18n: the backend error text is in English ('path is outside the authorized directories') inside a Turkish UI.",
  "Behavior: search hits are not cleared when navigating to another directory with open(). Only a machine change or 'temizle' clears them, so stale relative paths may show.",
  "A11y: the search input has no label (placeholder only). The editor textarea has no accessible name. Directory entries, '..' and search hits are clickable divs with no role or keyboard support. 'temizle' is an <a> without href, so it is not focusable.",
  "A11y: the editor textarea is editable and rendered even when no file is selected.",
  "Search does not run on Enter because there is no form wrapper."
 ],
 "testDataNeeds": [
  "Seed at least one text file and one binary file inside <root>/hesapmakinesi to cover the file viewer, the Kaydet visibility and the binary card.",
  "Seed a blocked entry to cover the 🔒 / not-allowed style.",
  "Seed a pending change (agent-proposed edit) to cover the pending list. Accept and reject only against scratch data.",
  "Register a remote server to cover the 'Makine' remote option and the /api/servers/{sid}/... base."
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200,
   "body": "[]"
  },
  {
   "method": "GET",
   "url": "/api/changes?status=pending",
   "status": 200,
   "body": "[]"
  },
  {
   "method": "GET",
   "url": "/api/roots",
   "status": 200,
   "body": "[{path:<scratchpad>/work, level:2}]"
  },
  {
   "method": "GET",
   "url": "/api/fs/list?path=<scratchpad>/work",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/fs/list?path=<scratchpad>/work/hesapmakinesi",
   "status": 200,
   "body": "[]"
  },
  {
   "method": "GET",
   "url": "/api/fs/list?path=<scratchpad>",
   "status": 403
  },
  {
   "method": "GET",
   "url": "/api/fs/search?path=<dir>&q=<q>&content=true",
   "status": 200,
   "body": "[]"
  },
  {
   "method": "GET",
   "url": "/api/fs/read?path=",
   "status": null,
   "note": "not exercised (no files present)"
  },
  {
   "method": "PUT",
   "url": "/api/fs/write",
   "status": null,
   "note": "not exercised (safety)"
  },
  {
   "method": "POST",
   "url": "/api/changes/{id}/accept|reject",
   "status": null,
   "note": "not exercised (safety; none pending)"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers, /api/inbox, /api/approvals?status=pending, /api/runs, /api/system",
   "status": 200,
   "note": "global shell calls, not specific to Files"
  }
 ],
 "console": {
  "errors": [
   "Failed to load resource: the server responded with a status of 403 (Forbidden) (expected; from the '..'-above-root probe)"
  ],
  "warnings": []
 },
 "analysisNotes": [
  "All work was done in fresh browser.newContext() instances, each closed in a finally block. No files were saved, nothing was accepted or rejected, and no lock/close/token controls were clicked.",
  "An extra browser context from my first call may still be open, because globals do not persist between run_code calls. I could not tell it apart from other agents' contexts, so I left it open. It holds no mutations.",
  "I could not save project memory because the Write tool is not available to this agent."
 ]
}
```
