# approvals

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "approvals",
 "sourceFile": "apps/frontend/src/ui/Approvals.tsx",
 "relatedSources": [
  "apps/frontend/src/ui/Shell.tsx (Sidebar badge useWaiting, Topbar title)",
  "apps/frontend/src/ui/kit.tsx (btn/danger/card/Diff/Err)",
  "apps/frontend/src/App.tsx (TokenGate, lazy view switch)",
  "apps/frontend/src/store.ts (events[0].id drives reload)",
  "apps/frontend/src/api.ts (X-Agent-Space-Token header, 401 clears token and reloads)"
 ],
 "title": "Agent Space (document title). Topbar h1 'Onaylar', sub 'Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler'",
 "requiresAuth": true,
 "authFailed": false,
 "authNotes": "Open devUrl + '#token=<token>'. takeTokenFromFragment() moves it to sessionStorage key 'as_token' and strips the hash (observed: location.hash empty afterwards). The app lands on the Office view. There is no URL routing; the view lives in zustand state 'view' ('approvals'). In DEV builds window.__store is exposed and __store.getState().setView('approvals') works too. Without a token the TokenGate renders (password input + unlock button).",
 "rolesAllowed": null,
 "analyzedAsRole": "token-holder (single-user app)",
 "observedVsSource": {
  "observed": [
   "Header h1 'Onaylar', subtitle 'Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler', status chip 'Canlı'",
   "Sidebar button 'Onaylar' is active (class 'nav-item active', aria-current='page')",
   "Intro paragraph (p.intro) starting 'Ajanlar riskli bir komut çalıştırmak, bir dosyayı değiştirmek ya da bir entegrasyon üzerinden...'",
   "h2 'Kararınızı bekleyenler (0)'",
   "Empty state 'Bekleyen bir şey yok.' (color var(--text-3))",
   "No .nav-badge on the Onaylar sidebar button (count is 0)",
   "GET /api/inbox returned {commands:[],changes:[],integrations:[]}; GET /api/approvals?status=pending returned []",
   "FirstRunBanner status region ('AI sağlayıcısı ekle' button) is shown above main on every view, including this one"
  ],
  "readFromSourceOnly": [
   "All three populated card types and their approve/reject buttons",
   "Err banner (shown when a GET or POST fails)",
   "Sidebar badge rendering when count > 0",
   "Reload trigger: the inbox reloads whenever store.events[0].id changes (a new WebSocket event)"
  ]
 },
 "elements": {
  "forms": [],
  "buttons": [
   {
    "label": "Onaylar",
    "location": "sidebar nav 'Ana menü' > group 'Çalışma alanı'",
    "destructive": false,
    "opens": "view:approvals",
    "observed": true,
    "selector": "getByRole('button', { name: /^Onaylar/ }) (accessible name becomes 'Onaylar N' when the badge is present)"
   },
   {
    "label": "Onayla ve gönder",
    "context": "integration action card",
    "destructive": true,
    "action": "POST /api/integration-actions/{id}/approve then reload the inbox",
    "style": "btn (neutral)",
    "observed": false
   },
   {
    "label": "Reddet",
    "context": "integration action card",
    "destructive": true,
    "action": "POST /api/integration-actions/{id}/reject then reload the inbox",
    "style": "danger (red, var(--err-bg))",
    "observed": false
   },
   {
    "label": "Onayla ve çalıştır",
    "context": "risky command card",
    "destructive": true,
    "action": "POST /api/approvals/{id}/approve then reload the inbox",
    "style": "btn",
    "observed": false
   },
   {
    "label": "Reddet",
    "context": "risky command card",
    "destructive": true,
    "action": "POST /api/approvals/{id}/reject then reload the inbox",
    "style": "danger",
    "observed": false
   },
   {
    "label": "Kabul et",
    "context": "file change card",
    "destructive": true,
    "action": "POST /api/changes/{id}/accept then reload the inbox",
    "style": "btn",
    "observed": false
   },
   {
    "label": "Reddet",
    "context": "file change card",
    "destructive": true,
    "action": "POST /api/changes/{id}/reject then reload the inbox",
    "style": "danger",
    "observed": false
   }
  ],
  "buttonNotes": "No confirmation dialog for any approve/reject: one click immediately POSTs (irreversible: runs a command, writes a file, or sends to Slack/GitHub). All 'Reddet' buttons share the same label, so tests must scope to the card. Buttons have no aria-label/data-testid and there is no disabled/in-flight state, so double clicks are possible. Out-of-scope sidebar controls not touched: 'Kilitle (token'ı unut)' (clears token), 'Agent Space'i kapat' (only rendered when system.desktop; not present in this instance).",
  "links": [],
  "modals": [],
  "tabs": [],
  "tables": [],
  "lists": [
   {
    "id": "integration-actions",
    "source": "box.integrations (optional in response; treated as [] if missing)",
    "renderOrder": 1,
    "card": "div with card style, borderColor var(--accent-border)",
    "content": "<b>Entegrasyon: {label}</b> + span 'isteyen: {who(actor)} · işlem: {action}' + <pre> with JSON.stringify(args, null, 2) (pre-wrap, maxHeight 220, scrollable)",
    "buttons": [
     "Onayla ve gönder",
     "Reddet"
    ],
    "observed": false
   },
   {
    "id": "empty-state",
    "renderOrder": 2,
    "condition": "commands.length + changes.length + integrations.length === 0",
    "text": "Bekleyen bir şey yok.",
    "observed": true
   },
   {
    "id": "risky-commands",
    "source": "box.commands",
    "renderOrder": 3,
    "card": "card style, borderColor var(--warn-border)",
    "content": "<b>Komut</b> + span 'isteyen: {who(actor)}[ · sunucu {kind.slice(7)} if kind starts with 'remote:'] · işaretlenme nedeni: {reasons.join(', ')}' + mono line '{cwd} $ {command}'",
    "buttons": [
     "Onayla ve çalıştır",
     "Reddet"
    ],
    "observed": false
   },
   {
    "id": "file-changes",
    "source": "box.changes",
    "renderOrder": 4,
    "card": "plain card style (default border)",
    "content": "<b>Dosya değişikliği</b> + span 'öneren: {who(actor)}' + mono path + Diff <pre> (maxHeight 260; lines starting '+' green var(--ok), '-' red var(--err), '@@' var(--text-2); empty lines rendered as a space)",
    "buttons": [
     "Kabul et",
     "Reddet"
    ],
    "observed": false
   }
  ],
  "header": {
   "h2": "Kararınızı bekleyenler ({commands+changes+integrations})",
   "observedValue": "Kararınızı bekleyenler (0)"
  },
  "errorBanner": {
   "component": "Err (kit.tsx)",
   "text": "'⚠ ' + error message (backend 'detail' or statusText)",
   "trigger": "GET /api/inbox fails, or any approve/reject POST fails (the list then reloads anyway); cleared after the next successful action. Note: a failed load never resets err, and the err is only cleared by a successful act().",
   "observed": false
  },
  "sidebarBadge": {
   "selector": "nav button.nav-item (Onaylar) > span.nav-badge",
   "source": "useWaiting() in Shell.tsx: its own GET /api/inbox, count = commands + changes + integrations, reloads on every new store event",
   "rendersWhen": "count > 0 (hidden at 0)",
   "style": "margin-left auto, background var(--warn), dark text, 11px bold, pill",
   "observed": "absent (count 0); CSS rule confirmed in the stylesheet",
   "notes": "Shell.tsx comment says 'commands + file edits' but the code also counts integrations. Badge and page each fetch /api/inbox separately (2 requests per event)."
  },
  "whoMapping": "actor 'user' shows 'siz'; otherwise the 'agent:' prefix is stripped (e.g. 'agent:dev' shows 'dev')"
 },
 "flows": [
  "Navigate from Office to Onaylar via the sidebar; header and active nav state update",
  "View the empty state when nothing is pending (observed)",
  "Sidebar badge appears with the correct total when any of the three kinds is pending, and disappears after the last one is resolved",
  "Approve a risky command ('Onayla ve çalıştır'): POST /api/approvals/{id}/approve, card disappears, count decrements",
  "Reject a risky command ('Reddet' in the Komut card)",
  "Remote command card shows ' · sunucu {server}' when kind is 'remote:<server>'",
  "Accept an agent file change ('Kabul et'): POST /api/changes/{id}/accept; diff colouring verified before accepting",
  "Reject a file change",
  "Approve an integration action ('Onayla ve gönder'): POST /api/integration-actions/{id}/approve; JSON args shown in pre",
  "Reject an integration action",
  "Error path: approve/reject returns non-2xx and the Err banner shows the backend detail while the list reloads",
  "Live update: a new WebSocket event (approval.requested etc.) reloads both the list and the badge without a manual refresh",
  "A 401 from /api/inbox clears the token and reloads to the TokenGate"
 ],
 "assertions": [
  "h1 text is 'Onaylar' and the sidebar 'Onaylar' button has aria-current='page' (observed)",
  "h2 reads 'Kararınızı bekleyenler (0)' and 'Bekleyen bir şey yok.' is visible when the inbox is empty (observed)",
  "No span.nav-badge inside the Onaylar button when the inbox is empty (observed)",
  "With N seeded items, the h2 shows (N), the badge shows N, and the empty-state text is absent",
  "Render order is integrations, then commands, then changes",
  "Command card shows 'isteyen:', 'işaretlenme nedeni:' with comma-joined reasons, and '{cwd} $ {command}' in mono",
  "File change card shows the path and a Diff where '+' lines are var(--ok) and '-' lines are var(--err)",
  "Integration card shows 'Entegrasyon: {label}', 'işlem: {action}' and pretty-printed args JSON",
  "Each card has exactly two buttons with the expected labels; the reject button uses the danger style",
  "After a successful approve/reject, GET /api/inbox is re-fetched and the card is gone",
  "Failed POST shows a '⚠ ...' error banner"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "observed": true,
   "body": "{commands:[],changes:[],integrations:[]}",
   "calledBy": "Approvals.tsx load() and Shell.tsx useWaiting() (badge)"
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "observed": true,
   "body": "[]",
   "calledBy": "store.resync() on WS open (feeds the office pendingApprovals map, not this view)"
  },
  {
   "method": "POST",
   "url": "/api/approvals/{id}/approve",
   "observed": false
  },
  {
   "method": "POST",
   "url": "/api/approvals/{id}/reject",
   "observed": false
  },
  {
   "method": "POST",
   "url": "/api/changes/{id}/accept",
   "observed": false
  },
  {
   "method": "POST",
   "url": "/api/changes/{id}/reject",
   "observed": false
  },
  {
   "method": "POST",
   "url": "/api/integration-actions/{id}/approve",
   "observed": false
  },
  {
   "method": "POST",
   "url": "/api/integration-actions/{id}/reject",
   "observed": false
  },
  {
   "method": "GET",
   "url": "/api/ai-providers, /api/servers, /api/system, /api/runs, /api/projects, /api/tasks",
   "status": 200,
   "observed": true,
   "note": "shell/banner/other-view background traffic, not part of this view"
  }
 ],
 "seedingNotes": "The instance has nothing pending. Populated states need an agent to trigger a risky command, a file change or an integration action. Alternatively, a test can stub GET /api/inbox (Playwright page.route) with e.g. {commands:[{id:'a1',actor:'agent:dev',kind:'remote:srv1',reasons:['rm -rf'],cwd:'/tmp',command:'rm -rf build'}],changes:[{id:'c1',actor:'agent:dev',path:'src/x.py',diff:'@@ -1 +1 @@\\n-old\\n+new'}],integrations:[{id:'i1',actor:'user',label:'Slack',action:'post_message',args:{channel:'#x',text:'hi'}}]} and stub the POST endpoints, so nothing real runs.",
 "console": {
  "errors": [
   "One 404 for GET /src/store.ts, caused by my own read-only probe and not by the app"
  ],
  "warnings": []
 },
 "findings": [
  "Copy mismatch: the Topbar subtitle ('...komutlar ve dosya değişiklikleri') and the Shell.tsx useWaiting comment leave out integration actions, but the page and the badge both include them.",
  "Approve/reject buttons fire on one click with no confirm dialog, no disabled or loading state, and no accessible differentiation between the three 'Reddet' buttons (no aria-label or test id).",
  "A selector-based click on button:has-text(\"Onaylar\") once landed on the Görevler view right after the Office view loaded. A role-based click (getByRole('button',{name:'Onaylar'})) worked. Tests should click by role and then assert h1 'Onaylar'.",
  "The err state is only cleared by a successful action; a transient GET /api/inbox failure leaves the banner up until the user acts."
 ]
}
```
