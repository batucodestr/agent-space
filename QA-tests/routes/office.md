# office

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "office",
 "sourceFile": "apps/frontend/src/office/PixelOffice.tsx",
 "sourceFiles": [
  "apps/frontend/src/office/PixelOffice.tsx",
  "apps/frontend/src/office/OfficeChat.tsx",
  "apps/frontend/src/ui/AgentPanel.tsx"
 ],
 "title": "Agent Space (h1: 'Ofis', subtitle: 'Ajanlarınızın canlı çalışma görünümü; görevi buradaki sohbetten yazın', status chip 'Canlı')",
 "requiresAuth": true,
 "authFailed": false,
 "authNotes": "TokenGate: open devUrl + '#token=<test token>'. The app moves the token into sessionStorage key 'as_token' and strips the hash (URL becomes http://localhost:8799/). Office is the default view in a fresh context, and it is still the view after a reload. A reload keeps the token (sessionStorage) and the chat mode (localStorage 'as_chat_mode'), but chat messages are lost because they live only in a zustand store in memory.",
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token holder)",
 "environmentWarning": "The shared Playwright page in this MCP server was NOT isolated. Other parallel agents were clicking sidebar buttons in the same tab, and h1 flipped between Ofis, Panel, Ajanlar and Görevler within seconds without any action from me. All analysis was done in a separate browser.newContext() (viewport 1440x900) created through browser_run_code_unsafe, and that context was closed at the end. Test runners will need real per-runner isolation, otherwise view assertions will be flaky.",
 "landmarks": {
  "navigation": "Ana menü (sidebar; out of scope except the 'Ofis' button)",
  "banner": "heading 'Ofis' level 1",
  "status": "AI-provider banner 'Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın…' with button 'AI sağlayıcısı ekle' (shown while no provider is configured)",
  "main": "office canvas + HUD + zoom tools + region 'Ofis sohbeti'",
  "complementary": "aside.agent-panel, aria-label 'Ajan <agent name>' (only when an agent is selected)"
 },
 "elements": {
  "hud": [
   {
    "selector": ".office-hud .chip",
    "text": "14 ajan",
    "source": "Object.values(store.agents).length"
   },
   {
    "selector": ".office-hud .chip",
    "text": "0 çalışıyor",
    "source": "agents with status 'working'; gets class 'ok' and a pulsing dot when > 0"
   },
   {
    "selector": ".office-hud .chip.warn",
    "text": "<n> onay bekliyor",
    "conditional": "only when pendingApprovals > 0 (not present during analysis)"
   },
   {
    "selector": ".office-hud .chip",
    "text": "0 bağlı sunucu",
    "source": "GET /api/servers, polled every 20s and re-fetched on server.* events"
   }
  ],
  "canvas": {
   "description": "Isometric pixel office. Three layers: 'canvas.space' (aria-hidden starfield), the main canvas (452x286 art pixels scaled by an integer or fractional factor), and DOM overlays for room labels and agent name tags.",
   "roomLabels": [
    "Yazılım",
    "Araştırma",
    "Tasarım",
    "Kalite Laboratuvarı",
    "Komuta Merkezi",
    "Operasyon",
    "Sunucu Odası",
    "Toplantı Odası",
    "Dinlenme Alanı"
   ],
   "agentTags": "div.tag per agent (class 'quiet' unless the agent is selected, hovered, working or has a bubble; class 'sel' when selected). The tags are not interactive.",
   "agentIds": [
    "ceo",
    "project_manager",
    "developer",
    "senior_developer",
    "researcher",
    "designer",
    "devops",
    "qa",
    "content_researcher",
    "content_strategist",
    "scriptwriter",
    "visual_director",
    "media_producer",
    "content_qa"
   ],
   "agentNames": [
    "CEO / Orkestratör",
    "Proje Yöneticisi",
    "Yazılım Geliştirici",
    "Kıdemli Geliştirici",
    "Araştırmacı",
    "Tasarımcı",
    "DevOps Mühendisi",
    "QA Mühendisi",
    "İçerik Araştırmacısı",
    "İçerik Stratejisti",
    "Senaryo Yazarı",
    "Görsel Yönetmen",
    "Medya Yapımcısı",
    "İçerik Kalite Kontrol"
   ],
   "interactions": {
    "selectAgent": "A pointer click on the character opens AgentPanel. Hit targets are exposed on the main canvas element as canvas.__hits = [{id,x,y,d}] in art-pixel coordinates. Client point = rect.left + x*k, rect.top + (y-10)*k, where k = rect.width/canvas.width. A hit box is x±7, y-24..y+3 art px; on overlap the highest depth wins. The cursor changes to 'pointer' on hover over an agent and 'grab' elsewhere.",
    "deselect": "A click (no drag) on an empty part of the canvas calls select(null) and closes AgentPanel. Verified.",
    "pan": "Pointer drag on the main canvas (>5px movement) pans it, e.g. a drag of +80px x moved left from 484 to 314 (clamped/approximate). Dragging does not select or deselect. Dragging on the starfield outside the canvas does NOT pan, because the handlers live only on the canvas.",
    "wheelZoom": "Mouse wheel over .office: deltaY<0 zooms in by 1 step, deltaY>0 zooms out. Range dpr..10*dpr. Wheel zoom sets manual mode, which turns off auto-fit on resize.",
    "keyboard": "None. The canvas has no tabindex, role or aria-label, so agent selection is mouse-only. Escape does NOT close AgentPanel."
   },
   "emptyState": "When there are 0 agents: 'Henüz ajan yok. Backend gönderdiği anda burada görünürler.'"
  },
  "buttons": [
   {
    "label": "+",
    "accessibleName": "+",
    "title": "Yakınlaştır",
    "destructive": false,
    "effect": "zoom in one step (canvas CSS width 701 -> 1153 -> 1605 at dpr=1; max 10*dpr)",
    "note": "There is no aria-label; 'Yakınlaştır' is only the title. getByRole('button',{name:'Yakınlaştır'}) will not match. Use name '+' or getByTitle('Yakınlaştır')."
   },
   {
    "label": "−",
    "accessibleName": "− (U+2212 minus sign)",
    "title": "Uzaklaştır",
    "destructive": false,
    "effect": "zoom out one step; min scale 1 (canvas width 452)",
    "note": "There is no aria-label. Use getByTitle('Uzaklaştır')."
   },
   {
    "label": "(icon)",
    "accessibleName": "Pencereye sığdır (from title)",
    "title": "Pencereye sığdır",
    "destructive": false,
    "effect": "fit to window (width 701 at 1440x900), resets pan to 0,0, re-enables auto-fit"
   },
   {
    "label": "Küçült",
    "selector": "region 'Ofis sohbeti' button[aria-label=Küçült] (.close-x)",
    "destructive": false,
    "opens": "collapses the chat into a floating button.chat-fab with text 'Ofis sohbeti' (no aria-label)"
   },
   {
    "label": "Ofis sohbeti",
    "selector": "button.chat-fab",
    "conditional": "only while the chat is collapsed",
    "destructive": false,
    "effect": "reopens region 'Ofis sohbeti'"
   },
   {
    "label": "Orkestratör üzerinden",
    "group": "Yönlendirme",
    "title": "Her görev önce CEO / Orkestratöre gider; o işi bölüp ekibe dağıtır",
    "destructive": false,
    "effect": "mode=orchestrator; class 'on'; localStorage as_chat_mode='orchestrator'; hint text changes",
    "note": "No aria-pressed. The selected state is only the CSS class 'on'."
   },
   {
    "label": "Doğrudan uzman",
    "group": "Yönlendirme",
    "title": "Türü net görevler doğrudan uzman ajana gider; belirsiz olanlar yine orkestratöre",
    "destructive": false,
    "effect": "mode=direct; persisted across reload in localStorage as_chat_mode='direct'"
   },
   {
    "label": "deneme klasörüne python ile basit bir hesap makinesi yaz",
    "kind": "example chip (.chip-btn)",
    "effect": "fills the 'Görev yazın' input only; does not send",
    "conditional": "only while the chat has 0 messages"
   },
   {
    "label": "Rakiplerimizi araştır ve rapor hazırla",
    "kind": "example chip",
    "effect": "fills the input"
   },
   {
    "label": "Backend'deki hataları incele",
    "kind": "example chip",
    "effect": "fills the input"
   },
   {
    "label": "Instagram için içerik üret",
    "kind": "example chip",
    "effect": "fills the input"
   },
   {
    "label": "Gönder",
    "scope": "region 'Ofis sohbeti'",
    "destructive": false,
    "disabledWhen": "busy || text.trim()===''",
    "effect": "POST /api/dispatch/plan {text, mode}; clears the input; adds a user bubble and a plan card"
   },
   {
    "label": "Ofis (sidebar)",
    "effect": "navigates to this view (the only way to reach it besides the default)"
   }
  ],
  "forms": [
   {
    "id": "office-chat-input",
    "label": "Ofis sohbeti (region)",
    "fields": [
     {
      "name": "Görev yazın",
      "type": "text",
      "required": false,
      "label": "aria-label 'Görev yazın'",
      "placeholder": "Örn. deneme klasörüne python ile hesap makinesi yaz…",
      "maxLength": null,
      "validations": [
       "trimmed value must be non-empty: Gönder is disabled and Enter is a no-op for whitespace-only input (verified, 0 messages added)"
      ],
      "sampleValid": "Rakiplerimizi araştır ve rapor hazırla",
      "sampleInvalid": "   "
     }
    ],
    "submit": {
     "label": "Gönder (or Enter key in the input)",
     "destructive": false,
     "endpoint": "POST /api/dispatch/plan"
    },
    "errorPath": "If plan fails, an error bubble appears: 'Yönlendirme başarısız: <message>' (.chat-msg.err). Not triggered."
   },
   {
    "id": "agent-panel-assign-task",
    "label": "AgentPanel > Eylemler (only if the agent belongs to ≥1 project, e.g. ceo -> project 'hesapmakinesi')",
    "fields": [
     {
      "name": "Proje",
      "type": "select",
      "required": true,
      "label": "aria-label 'Proje'",
      "options": [
       "hesapmakinesi"
      ],
      "default": "first project the agent belongs to",
      "sampleValid": "hesapmakinesi",
      "sampleInvalid": ""
     },
     {
      "name": "prompt",
      "type": "textarea",
      "required": true,
      "label": "none (placeholder only)",
      "placeholder": "<agent name> için görev…",
      "validations": [
       "trimmed non-empty and a project selected, otherwise 'Görevi kuyruğa ekle' is disabled"
      ],
      "sampleValid": "README dosyasını özetle",
      "sampleInvalid": "  "
     }
    ],
    "submit": {
     "label": "Görevi kuyruğa ekle",
     "destructive": false,
     "mutates": true,
     "endpoint": "POST /api/tasks {agent_id, project_id, prompt}",
     "success": "'Görev kuyruğa eklendi.'",
     "note": "NOT clicked (creates a task)."
    },
    "emptyState": "Agents with no project show 'Henüz bir projeye atanmamış, bu yüzden görev alamaz. Projeler ekranından atayın.' instead of select/textarea (e.g. content_qa)."
   },
   {
    "id": "agent-panel-message",
    "label": "AgentPanel > Eylemler message row",
    "fields": [
     {
      "name": "Mesaj gönder",
      "type": "text",
      "required": true,
      "label": "none (placeholder 'Mesaj gönder' only; no aria-label)",
      "validations": [
       "trimmed non-empty, otherwise Gönder is disabled (verified: 'test' enables it, '   ' disables it); Enter sends only when trimmed non-empty"
      ],
      "sampleValid": "Merhaba, durum nedir?",
      "sampleInvalid": "   "
     }
    ],
    "submit": {
     "label": "Gönder (scoped inside aside.agent-panel)",
     "destructive": false,
     "mutates": true,
     "endpoint": "POST /api/messages {to, text}",
     "success": "'Mesaj gönderildi.'",
     "note": "NOT clicked. Two buttons named 'Gönder' exist when the panel is open; scope locators to the aside or the region."
    }
   }
  ],
  "links": [],
  "modals": [
   {
    "id": "agent-panel",
    "kind": "side panel (aside, role complementary), non-modal; the office and chat reflow left of it (panel x=1100..1440 at 1440 wide; zoom tools and chat stay clickable)",
    "title": "Ajan <agent name>",
    "openedBy": "clicking an agent character on the canvas",
    "closedBy": [
     "button 'Kapat' (aria-label)",
     "clicking empty canvas"
    ],
    "notClosedBy": [
     "Escape"
    ],
    "elements": {
     "header": "avatar canvas, h3 agent name, '<department TR> · <role id>', status chip (e.g. 'çevrimdışı', plus ' · onay bekliyor' when the agent has pending approvals)",
     "sections": [
      {
       "h4": "Genel bakış",
       "kv": [
        "Mevcut görev",
        "Yetki (Seviye n / 4)",
        "Çalışma ortamı ('ayarlanmamış' when there is no provider)",
        "Yetenekler"
       ],
       "plus": "system_instructions text"
      },
      {
       "h4": "Atanan görevler",
       "content": "skeleton, then up to 5 tasks (status chip + title + '<n> araç çağrısı · <error>'), or 'Bu ajan için henüz görev yok.'; button 'Tüm görevler' when there are >5 (navigates to the Görevler view)",
       "observed": "ceo has 1 cancelled task 'hesapmakinesi klasörüne python ile basit bir hesap makinesi'"
      },
      {
       "h4": "Kayıtlar",
       "content": "up to 14 session events, or 'Bu oturumda bu ajandan olay yok.'"
      },
      {
       "h4": "Eylemler",
       "content": "assign-task form (see forms), message row, button 'Çalışma ortamı ve yetkiler…' (navigates to the Ajanlar view)"
      }
     ],
     "feedback": "Err component for API errors; green ok text"
    }
   }
  ],
  "planCards": {
   "description": "Rendered in the chat after each Gönder (.chat-msg.plan). One card per plan response.",
   "variants": [
    {
     "name": "orchestrator",
     "badge": "Orkestratör",
     "flow": "CEO / Orkestratör → <team…>",
     "kv": "Proje <name>",
     "buttons": [
      "Onayla ve başlat",
      "Vazgeç"
     ],
     "example": "'Rakiplerimizi araştır ve rapor hazırla' -> category Araştırma, dept Yönetim, ceo → Araştırmacı, project hesapmakinesi"
    },
    {
     "name": "direct specialist",
     "badge": "Uzman",
     "buttons": [
      "Onayla ve başlat",
      "Orkestratöre ver",
      "Vazgeç"
     ],
     "example": "direct + 'Instagram için içerik üret' -> İçerik üretimi · Tasarım / İçerik, Senaryo Yazarı, project hesapmakinesi"
    },
    {
     "name": "folder target",
     "kv": "Proje 'deneme (yeni klasör)' + Klasör <absolute path>",
     "notes": "'deneme' klasörü yok; oluşturulacak: … — onaylayınca proje olarak eklenir.",
     "example": "'deneme klasörüne python ile basit bir hesap makinesi yaz' -> project_id null, folder {name:'deneme', exists:false}; ceo → Yazılım Geliştirici. The plan call did not create the folder (exists stayed false)."
    },
    {
     "name": "ambiguous",
     "example": "'qwzx' -> ok:true, 'Genel görev — Orkestratör', ceo → Yazılım Geliştirici, Araştırmacı, Tasarımcı, QA Mühendisi, DevOps Mühendisi; note 'Görev türü net değil: …'"
    },
    {
     "name": "project picker (not reached)",
     "condition": "agent_id set AND no project_id AND no folder AND assignable_projects non-empty",
     "elements": [
      "select aria-label 'Proje'",
      "button 'Bu projede başlat' (disabled when busy or no pid)"
     ],
     "note": "Could not be triggered with current data: the planner auto-picks project 'hesapmakinesi' or a folder. Needs a seeded state or a mocked /api/dispatch/plan response."
    },
    {
     "name": "no agent",
     "condition": "plan.agent_id falsy",
     "content": "only plan.message as .sub text, no action buttons (not reached)"
    }
   ],
   "commonElements": [
    "notes as .sub.warn lines (e.g. runtime-not-verified warning, 'Onaylayınca şu ajanlar projeye atanır: …')",
    "footer 'Yönlendirme anahtar kelime kurallarıyla yapılır (yapay zekâ modeli değildir); …'"
   ],
   "states": {
    "open": "buttons visible",
    "cancelled": "after Vazgeç or after a replan: class 'dim', buttons removed, text 'Kapatıldı.'",
    "done": "after Onayla: 'Görev oluşturuldu.' plus a TaskCard (NOT exercised)"
   },
   "buttonEffects": {
    "Onayla ve başlat": "POST /api/dispatch/run {text,title,agent_id,project_id,folder_path,assign} — MUTATES (creates a task, may create a folder/project). NOT clicked.",
    "Orkestratöre ver": "POST /api/dispatch/plan {text, mode:'orchestrator'}; the old card becomes 'Kapatıldı.' and a new orchestrator card is appended (verified)",
    "Vazgeç": "client-only; the card becomes cancelled (verified)",
    "Bu projede başlat": "POST /api/dispatch/run with the chosen project_id — MUTATES"
   },
   "taskCard": "After a run: agent name, status (Kuyrukta/Çalışıyor/Tamamlandı/Başarısız/İptal edildi), title, '<n> araç çağrısı', subtasks list 'Orkestratörün dağıttığı alt görevler', usage line, result/error, link button 'Görevler ekranında aç →'. Fetches GET /api/tasks/{id} and GET /api/tasks?parent_id={id}. Not exercised.",
   "afterFirstMessage": "The intro hint and the example chips disappear once msgs.length > 0."
  },
  "tabs": [],
  "tables": []
 },
 "flows": [
  "Open the app with #token and land on the Office view by default (token moved to sessionStorage)",
  "Read the HUD chips (agent count, working count, connected servers, optional pending approvals)",
  "Select an agent by clicking its character on the canvas, which opens AgentPanel; close it with Kapat or by clicking empty canvas",
  "Inspect AgentPanel sections; for an agent with a project, compose a task (select project + textarea) — mutation, runner-only",
  "Send a direct message to an agent from AgentPanel — mutation, runner-only",
  "Zoom in/out with the +/− buttons and the mouse wheel; Pencereye sığdır restores the fit and resets pan",
  "Pan the office by dragging on the canvas",
  "Collapse the chat with Küçült and reopen it with the 'Ofis sohbeti' floating button",
  "Switch the routing mode (Orkestratör üzerinden / Doğrudan uzman); the choice persists across reload",
  "Click an example chip to prefill the task input",
  "Type a task and send it (button or Enter) to get a plan card",
  "Cancel a plan with Vazgeç",
  "From a direct-specialist plan, hand off to the orchestrator with 'Orkestratöre ver' (replan)",
  "Plan with a folder name ('deneme klasörüne …') shows the new-folder target and path",
  "Approve and start a plan (Onayla ve başlat), which yields a TaskCard with live status and subtasks — destructive/mutating, use a seeded throwaway project only"
 ],
 "assertions": [
  "h1 is 'Ofis' after unlocking in a fresh context",
  "HUD shows '14 ajan', '0 çalışıyor', '0 bağlı sunucu' with seeded data and no servers; the 'onay bekliyor' chip is absent when there are no pending approvals",
  "9 room labels render: Yazılım, Araştırma, Tasarım, Kalite Laboratuvarı, Komuta Merkezi, Operasyon, Sunucu Odası, Toplantı Odası, Dinlenme Alanı",
  "canvas.__hits has 14 entries matching the agent ids",
  "Clicking the 'ceo' hit point opens complementary 'Ajan CEO / Orkestratör' with headings Genel bakış / Atanan görevler / Kayıtlar / Eylemler, and the ceo tag gets class 'sel'",
  "AgentPanel for content_qa shows 'Henüz bir projeye atanmamış…' and no Proje select",
  "'Görevi kuyruğa ekle' is disabled while the textarea is empty",
  "AgentPanel 'Gönder' is disabled for '' and '   ' and enabled for 'test'",
  "The Kapat button removes the aside; clicking empty canvas removes the aside; Escape does not",
  "+ increases canvas CSS width (701 -> 1153 at 1440x900); − decreases it down to a minimum of 452; Pencereye sığdır returns to 701",
  "Dragging on the canvas shifts its left offset without opening or closing the panel",
  "Küçült removes region 'Ofis sohbeti' and shows button.chat-fab 'Ofis sohbeti'; clicking it restores the region",
  "Doğrudan uzman gets class 'on', localStorage.as_chat_mode === 'direct', the hint reads 'Görev türüne göre doğru uzmana gider (belirsizse orkestratöre)', and the mode survives reload",
  "Chat Gönder is disabled initially and for whitespace-only input; Enter with whitespace adds no message",
  "Clicking an example chip sets the input value to the chip text and enables Gönder",
  "Sending clears the input, hides the hint and chips, shows the user bubble, and POST /api/dispatch/plan {text, mode} returns 200",
  "The orchestrator plan for 'Rakiplerimizi araştır ve rapor hazırla' shows badge 'Orkestratör', 'Araştırma', 'CEO / Orkestratör → Araştırmacı', 'Proje hesapmakinesi', and buttons 'Onayla ve başlat' + 'Vazgeç' (no 'Orkestratöre ver')",
  "A direct plan shows badge 'Uzman' and an extra 'Orkestratöre ver' button",
  "Vazgeç turns the card into 'Kapatıldı.' with class 'dim' and no buttons",
  "The folder plan shows 'deneme (yeni klasör)' and a 'Klasör' row with the path",
  "The footer disclaimer 'Yönlendirme anahtar kelime kurallarıyla yapılır…' is present on every plan card"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "when": "app load"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "when": "app load (x2)"
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200,
   "when": "office mount + every 20s"
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "when": "app load"
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200,
   "when": "app load"
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200,
   "when": "app load"
  },
  {
   "method": "WS",
   "url": "ws://localhost:8799/ws",
   "status": 101,
   "when": "app load; agents and events stream over it (no REST agents call observed)"
  },
  {
   "method": "GET",
   "url": "/api/projects",
   "status": 200,
   "when": "AgentPanel open"
  },
  {
   "method": "GET",
   "url": "/api/tasks?agent_id={id}",
   "status": 200,
   "when": "AgentPanel open (250ms debounce, refetch on new events)"
  },
  {
   "method": "POST",
   "url": "/api/dispatch/plan",
   "status": 200,
   "when": "chat Gönder / Enter / Orkestratöre ver",
   "body": "{text, mode:'orchestrator'|'direct'}",
   "response": "{router:'rule-based keywords (not an LLM)', ok, reason, category, category_label, department, agent_id, agent_name, orchestrated, why, team[], assign[], runtime_verified, project_id, project_name, folder{path,exists,name}|null, assignable_projects[], notes[], message, title, text, scores}"
  },
  {
   "method": "POST",
   "url": "/api/dispatch/run",
   "status": null,
   "when": "Onayla ve başlat / Bu projede başlat — not called (mutating)"
  },
  {
   "method": "GET",
   "url": "/api/tasks/{id}",
   "status": null,
   "when": "TaskCard after run — not called"
  },
  {
   "method": "GET",
   "url": "/api/tasks?parent_id={id}",
   "status": null,
   "when": "TaskCard subtasks — not called"
  },
  {
   "method": "POST",
   "url": "/api/tasks",
   "status": null,
   "when": "AgentPanel 'Görevi kuyruğa ekle' — not called (mutating)"
  },
  {
   "method": "POST",
   "url": "/api/messages",
   "status": null,
   "when": "AgentPanel message Gönder — not called (mutating)"
  }
 ],
 "console": {
  "errors": [],
  "warnings": []
 },
 "a11yFindings": [
  "The zoom buttons' accessible names are '+' and '−'; 'Yakınlaştır'/'Uzaklaştır' are only title attributes, not aria-labels (the route brief assumed aria-labels). Only 'Pencereye sığdır' gets its name from the title, because it is an icon-only button.",
  "The canvas is not focusable and has no role or label, so agent selection cannot be done by keyboard or screen reader.",
  "The routing segmented buttons have no aria-pressed; the selected state is only the CSS class 'on'.",
  "AgentPanel textarea and 'Mesaj gönder' input have no labels (placeholder only).",
  "The collapsed chat FAB has no aria-label, but its text 'Ofis sohbeti' names it.",
  "Escape does not close AgentPanel."
 ],
 "testDataNotes": [
  "The seeded state has one project 'hesapmakinesi' (id d1bd06421a) with ceo as a member; all 14 agents are offline with runtime 'ayarlanmamış'; no AI provider is configured (banner visible); 0 servers.",
  "The backend work root for folder-plans resolves to a scratchpad 'work/' directory; 'deneme' did not exist at analysis time.",
  "The project-picker plan variant and the TaskCard need either a mocked plan/run response or a throwaway seeded project to test safely."
 ]
}
```
