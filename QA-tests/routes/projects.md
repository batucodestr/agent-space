# projects

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "projects",
 "navigate": "open devUrl with #token=<token> (token is moved to sessionStorage key 'as_token' and the hash is removed from the URL; lands on Office view) -> click sidebar button 'Projeler' (on viewports under 768px the sidebar is an off-canvas drawer opened by the hamburger in the top bar)",
 "sourceFile": "apps/frontend/src/ui/Projects.tsx",
 "title": "Agent Space",
 "urlAfterRedirects": "http://localhost:8799/",
 "requiresAuth": true,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "token-holder (single-user token gate, header X-Agent-Space-Token)",
 "pageHeading": "Projeler (in the top bar, not inside <main>)",
 "intro": "Paragraph (.intro): Proje, ajanların üzerinde çalışabileceği bir klasördür ... Önce Ayarlar'dan klasöre izin verin, sonra buraya ekleyin ...",
 "shellNoise": "The app shell shows a banner above the view: 'Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın...' with an 'AI sağlayıcısı ekle' button. It is outside this view's scope but takes vertical space at narrow widths.",
 "elements": {
  "forms": [
   {
    "id": "project-add",
    "label": "Proje ekle (bold text <b>, not a heading; no <form> element)",
    "isRealFormElement": false,
    "enterKeySubmits": false,
    "fields": [
     {
      "name": "path",
      "type": "text",
      "required": false,
      "label": null,
      "accessibleName": "/tam/klasör/yolu (izin verilmiş bir klasörün içinde) (from placeholder only, no <label> or aria-label)",
      "placeholder": "/tam/klasör/yolu (izin verilmiş bir klasörün içinde)",
      "maxLength": null,
      "clientValidations": [],
      "serverValidations": [
       {
        "rule": "relative path",
        "status": 400,
        "message": "absolute path required"
       },
       {
        "rule": "path outside authorized roots, or nonexistent path outside roots",
        "status": 403,
        "message": "path is outside the authorized directories"
       },
       {
        "rule": "path is not a directory",
        "status": 400,
        "message": "project path must be a directory (from source projects.py, not probed)"
       },
       {
        "rule": "path already registered",
        "status": 409,
        "message": "project already registered"
       }
      ],
      "sampleValid": "<absolute path of an existing directory inside a root authorized in Ayarlar that is not yet registered; seed one (e.g. a new subfolder of the authorized scratchpad/work root) before the test>",
      "sampleInvalid": "relative/path",
      "sampleInvalidVariants": {
       "outsideRoots": "/qa-probe-does-not-exist-xyz",
       "duplicate": "<work-root>/hesapmakinesi"
      }
     }
    ],
    "nameFieldPresent": false,
    "nameFieldNote": "The UI has no 'name' field. The backend ProjectIn accepts an optional name, but the UI sends only {path}, so the name is always the folder basename.",
    "submit": {
     "label": "Ekle",
     "destructive": false,
     "api": "POST /api/projects {path}",
     "onSuccess": "clears input, clears error, reloads list",
     "onError": "input keeps its value, red '⚠ <detail>' box appears under the buttons"
    },
    "secondaryActions": [
     {
      "label": "Git depolarını bul",
      "api": "GET /api/projects/discover",
      "readOnly": true,
      "observed": "200 with [] on this instance. The UI renders nothing: no empty-state message, no loading indicator.",
      "resultRows": "for each found repo: monospace path + 'kayıtlı' (grey text) if registered, else a 'Kaydet' button (POST /api/projects {path}; marks row registered on success)"
     }
    ],
    "errorBanner": {
     "selectorHint": "div whose text starts with '⚠ '",
     "persistence": "stays visible until a later add/remove/toggle succeeds. A successful 'Git depolarını bul' does NOT clear it, and editing the input does not clear it either.",
     "language": "server messages are in English while the UI is in Turkish"
    }
   }
  ],
  "buttons": [
   {
    "label": "Ekle",
    "destructive": false,
    "action": "POST /api/projects"
   },
   {
    "label": "Git depolarını bul",
    "destructive": false,
    "action": "GET /api/projects/discover (read-only)"
   },
   {
    "label": "Kaydet",
    "destructive": false,
    "action": "POST /api/projects {path} for a discovered repo",
    "visibleOnlyWhen": "discover returned an unregistered repo (not observed: discover returned [])"
   },
   {
    "label": "Kaldır",
    "destructive": true,
    "perProject": true,
    "confirmation": "NONE: clicking immediately sends DELETE /api/projects/{id}, with no confirm dialog (not clicked per safety rules; behavior from source)"
   }
  ],
  "links": [],
  "modals": [],
  "tabs": [],
  "tables": [],
  "lists": [
   {
    "id": "project-list",
    "itemType": "card per project, sorted by name (server)",
    "observedCount": 1,
    "observedItem": {
     "name": "hesapmakinesi",
     "path": "<work-root>/hesapmakinesi",
     "gitStatusLine": "absent. GET /api/git/status returned 400 (not a git repo). The UI swallows the error and shows nothing, with no 'not a git repo' hint.",
     "gitStatusFormatWhenPresent": "⎇ {branch} · temiz | {n} değişiklik [· ↑ahead] [· ↓behind]"
    },
    "cardElements": [
     "bold project name",
     "'Kaldır' danger button (top-right)",
     "monospace path (overflow-wrap:anywhere)",
     "optional git status line",
     "caption 'Bu projede çalışmasına izin verilen ajanlar (diğerleri reddedilir):'",
     "one checkbox per agent, wrapped in <label> '{agentName} (S{permission_level})'"
    ],
    "agentCheckboxes": {
     "count": 14,
     "accessibleNames": [
      "CEO / Orkestratör (S1)",
      "Proje Yöneticisi (S1)",
      "Yazılım Geliştirici (S2)",
      "Kıdemli Geliştirici (S2)",
      "Araştırmacı (S1)",
      "Tasarımcı (S1)",
      "DevOps Mühendisi (S1)",
      "QA Mühendisi (S1)",
      "İçerik Araştırmacısı (S1)",
      "İçerik Stratejisti (S1)",
      "Senaryo Yazarı (S1)",
      "Görsel Yönetmen (S1)",
      "Medya Yapımcısı (S1)",
      "İçerik Kalite Kontrol (S1)"
     ],
     "checkedObserved": [
      "CEO / Orkestratör (S1)",
      "Yazılım Geliştirici (S2)"
     ],
     "behavior": "each change immediately sends PUT /api/projects/{id}/agents {agent_ids} (toggled list). No save button and no undo. Server rejects unknown agent ids with 400 'unknown agent <id>'. Not toggled per safety rules.",
     "testNote": "Tests must restore the original checked set (CEO + Yazılım Geliştirici) after toggling."
    },
    "emptyState": "Henüz proje yok. Ayarlar'dan bir klasöre izin verin, sonra proje bulun veya ekleyin. (from source; not observed because 1 project exists)"
   }
  ]
 },
 "responsive": {
  "1280": {
   "horizontalOverflow": false,
   "sidebarWidth": 228,
   "addRow": "input + Ekle + Git depolarını bul on one row",
   "pathLines": 1
  },
  "768": {
   "horizontalOverflow": false,
   "sidebar": "off-canvas (hamburger)",
   "addRow": "single row",
   "pathLines": 1
  },
  "375": {
   "horizontalOverflow": false,
   "addRow": "input + Ekle on row 1, 'Git depolarını bul' wraps to row 2",
   "pathLines": 3,
   "pathWrapsMidSegment": true,
   "placeholderTruncated": true
  },
  "320": {
   "horizontalOverflow": false,
   "documentScrollWidth": 320,
   "pathLines": 3,
   "kaldirRightEdge": 281
  },
  "note": "Long paths wrap via overflow-wrap:anywhere. Breaks fall mid-word (e.g. 'hesapm|akinesi'). No page widening at any tested width. At 375px and below the placeholder text is cut off inside the input."
 },
 "flows": [
  "Navigate Office -> Projeler via sidebar (via hamburger drawer on mobile)",
  "Add a project by absolute path inside an authorized root (needs a seeded, unregistered directory) and verify the card appears, sorted by name, input cleared",
  "Add with relative path -> '⚠ absolute path required' (400), input keeps value, no new card",
  "Add with path outside authorized roots -> '⚠ path is outside the authorized directories' (403)",
  "Add an already-registered path -> '⚠ project already registered' (409)",
  "Add with a file path (not a directory) inside a root -> 'project path must be a directory' (400)",
  "Click 'Git depolarını bul' -> list of discovered repos with 'kayıtlı' or 'Kaydet'; with none found, nothing is rendered",
  "Register a discovered repo via 'Kaydet' -> row switches to 'kayıtlı' and a project card appears",
  "Toggle an agent checkbox on a project -> PUT saves immediately; reload view and verify persisted; restore original state",
  "Remove a project via 'Kaldır' (destructive, NO confirmation) -> card disappears (use a seeded throwaway project only)",
  "Project that is a git repo shows a branch/clean/ahead/behind line; a non-git project shows no git line and no error",
  "Narrow viewport (375/320): long path wraps inside the card, no horizontal scroll"
 ],
 "assertions": [
  "Projeler view shows intro paragraph, 'Proje ekle' card with path textbox, 'Ekle' and 'Git depolarını bul' buttons",
  "Project card 'hesapmakinesi' shows its full path and 14 agent checkboxes, with 'CEO / Orkestratör (S1)' and 'Yazılım Geliştirici (S2)' checked",
  "Non-git project card shows no '⎇' git line even though GET /api/git/status returns 400",
  "Pressing Enter in the path input does not submit (no POST /api/projects)",
  "Relative path + Ekle shows '⚠ absolute path required' and keeps the typed value",
  "Outside-root path + Ekle shows '⚠ path is outside the authorized directories'",
  "Duplicate path + Ekle shows '⚠ project already registered'",
  "Error box persists after a successful 'Git depolarını bul' click (current behavior, possibly a bug)",
  "'Git depolarını bul' with no repos found renders no feedback (current behavior, UX gap)",
  "At 320px and 375px document.scrollWidth equals the viewport width and the project path element stays within the card",
  "'Kaldır' has no confirmation step (destructive action fires immediately; flag as a UX risk)"
 ],
 "findings": [
  {
   "severity": "medium",
   "item": "'Kaldır' deletes the project immediately with no confirmation dialog (source line 40)."
  },
  {
   "severity": "low",
   "item": "Path input has no <label>/aria-label; its accessible name is the placeholder only."
  },
  {
   "severity": "low",
   "item": "'Git depolarını bul' gives no feedback when zero repos are found (no empty state, no loading state)."
  },
  {
   "severity": "low",
   "item": "Error banner is sticky: only a successful mutation clears it; a successful discover or input edit does not."
  },
  {
   "severity": "low",
   "item": "Server error messages are shown in English inside a Turkish UI."
  },
  {
   "severity": "low",
   "item": "Non-git project: git status 400 is silently ignored, but it also logs a console error ('Failed to load resource: 400')."
  },
  {
   "severity": "info",
   "item": "The task scope mentions a 'name' field, but the UI has none; only path is sent."
  },
  {
   "severity": "info",
   "item": "'Proje ekle' is a <b>, not a heading; the controls are not wrapped in a <form>."
  }
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/projects",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/git/status?path=<work-root-encoded>%2Fhesapmakinesi",
   "status": 400
  },
  {
   "method": "GET",
   "url": "/api/projects/discover",
   "status": 200,
   "body": []
  },
  {
   "method": "POST",
   "url": "/api/projects",
   "status": 403,
   "probe": "outside-root path, rejected, no mutation"
  },
  {
   "method": "POST",
   "url": "/api/projects",
   "status": 409,
   "probe": "duplicate path, rejected, no mutation"
  },
  {
   "method": "POST",
   "url": "/api/projects",
   "status": 400,
   "probe": "relative path, rejected, no mutation"
  },
  {
   "method": "PUT",
   "url": "/api/projects/{id}/agents",
   "status": null,
   "note": "not called (safety)"
  },
  {
   "method": "DELETE",
   "url": "/api/projects/{id}",
   "status": null,
   "note": "not called (safety)"
  },
  {
   "shellCalls": [
    "GET /api/inbox 200",
    "GET /api/ai-providers 200",
    "GET /api/servers 200",
    "GET /api/approvals?status=pending 200",
    "GET /api/runs 200",
    "GET /api/system 200"
   ]
  }
 ],
 "console": {
  "errors": [
   "Failed to load resource: the server responded with a status of 400 (Bad Request) [GET /api/git/status for the non-git project]",
   "Failed to load resource 403/409/400 for the deliberate POST /api/projects validation probes"
  ],
  "warnings": []
 },
 "analysisNotes": [
  "All work was done in a dedicated browser.newContext(), which was closed at the end.",
  "Validation probes sent POST /api/projects only with values the server is guaranteed to reject (relative, outside-root, duplicate). No project was added or removed and no checkbox was toggled.",
  "Never clicked 'Kilitle (token'ı unut)' or 'Agent Space'i kapat'.",
  "Project memory was not saved: the Write tool is not available to this agent.",
  "Narrow-width screenshot: <scratch>/projects-375.png"
 ]
}
```
