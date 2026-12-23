# dashboard

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "dashboard",
 "sourceFile": "apps/frontend/src/ui/Dashboard.tsx",
 "subComponents": [
  "apps/frontend/src/ui/AgentPanel.tsx"
 ],
 "title": "Agent Space",
 "viewHeading": "Panel",
 "viewSubtitle": "Ajan, görev, onay ve sistem sağlığının özeti",
 "requiresAuth": true,
 "authFailed": false,
 "authNotes": "Got in through the token gate with the #token= hash. The app removes the hash from the URL (it becomes http://localhost:8799/). The navigate call returned net::ERR_ABORTED because of this redirect, but the page loaded fine. There is no URL routing. The view lives in the zustand store `view` and changes only through setView. In DEV builds the store is exposed as window.__store, which tests can use to drive views.",
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token holder)",
 "navigation": {
  "howToReach": "Click sidebar nav button 'Panel' (nav[aria-label='Ana menü'] button.nav-item). When active it has aria-current='page' and h1 is 'Panel'.",
  "landingView": "office (store default)",
  "warning": "The view changed by itself twice while I was working (once on first load, once while the AgentPanel was open). The only tab ended up on 'Ajanlar' with nothing clicked by me. Most likely another agent was driving the same browser at the same time. Runners should check that h1 = 'Panel' before each assertion."
 },
 "elements": {
  "forms": [],
  "intro": "Paragraph (Intro component) starting 'Şirketinizin anlık özeti: ...' saying the cards link to their screens and all numbers are live backend data.",
  "banner": {
   "role": "status",
   "text": "Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın ...",
   "button": {
    "label": "AI sağlayıcısı ekle",
    "destructive": false,
    "note": "Shell-level banner, not part of Dashboard. Not clicked."
   }
  },
  "statCells": [
   {
    "label": "Toplam ajan",
    "selector": ".stat-grid button.stat:nth-child(1)",
    "observedValue": "14",
    "hint": "{n} çevrimdışı (observed '14 çevrimdışı')",
    "source": "Object.values(store.agents).length",
    "opens": "view:agents (h1 'Ajanlar')",
    "verified": true
   },
   {
    "label": "Aktif ajan",
    "observedValue": "0",
    "hint": "{n} engelli (observed '0 engelli')",
    "source": "agents with status=working; hint counts status=blocked",
    "opens": "view:office (h1 'Ofis')",
    "verified": true
   },
   {
    "label": "Çalışan görev",
    "observedValue": "0",
    "hint": "{n} kuyrukta (observed '0 kuyrukta')",
    "source": "GET /api/tasks, status=running; hint status=queued",
    "opens": "view:tasks (h1 'Görevler')",
    "verified": true,
    "loadingState": "skeleton (.skeleton 70x34) while tasks===null"
   },
   {
    "label": "Tamamlanan görev",
    "observedValue": "0",
    "hint": "{failed+cancelled} başarısız/iptal (observed '1 başarısız/iptal')",
    "source": "GET /api/tasks, status=done",
    "opens": "view:tasks (h1 'Görevler')",
    "verified": true,
    "loadingState": "skeleton while tasks===null"
   },
   {
    "label": "Bekleyen onay",
    "observedValue": "0",
    "hint": "'sizi bekliyor' if >0 else 'bekleyen yok' (observed 'bekleyen yok')",
    "source": "useWaiting() from Shell (store.pendingApprovals, resynced from GET /api/approvals?status=pending)",
    "opens": "view:approvals (h1 'Onaylar')",
    "verified": true
   },
   {
    "label": "Bağlı sunucu",
    "observedValue": "0",
    "hint": "{servers.length} tanımlı (observed '0 tanımlı')",
    "source": "GET /api/servers, status=online",
    "opens": "view:servers (h1 'Sunucular')",
    "verified": true,
    "loadingState": "skeleton while servers===null"
   }
  ],
  "buttons": [
   {
    "label": "yönet",
    "context": "Ajanlar panel header (first 'yönet' chip)",
    "destructive": false,
    "opens": "view:agents",
    "verified": true
   },
   {
    "label": "yönet",
    "context": "Sunucular panel header (second 'yönet' chip)",
    "destructive": false,
    "opens": "view:servers",
    "verified": true
   },
   {
    "label": "Agent row buttons (14) e.g. '● CEO / Orkestratör çevrimdışı'",
    "selector": "section.panel button.feed-item",
    "destructive": false,
    "opens": "store.select(agent.id) + view:office, which shows AgentPanel (aside.agent-panel, aria-label 'Ajan {name}')",
    "verified": true,
    "rowContent": "status dot colored by status (idle=info, working=ok, blocked=err, offline=text-3), bold agentName, status label from ST map plus ' · {current_task[0..56]}' when there is a current task"
   }
  ],
  "links": [],
  "panels": [
   {
    "id": "recent-events",
    "heading": "Son etkinlikler",
    "chip": "'canlı' with dot.ok.pulse when the WebSocket is connected, dot.err when not",
    "emptyState": "Henüz etkinlik yok. Ajanlar yalnızca gerçek bir çalışma ortamı görev çalıştırdığında durum değiştirir.",
    "observed": "empty state shown (no events this session)",
    "populated": ".feed > .feed-item rows: <time>{ago(ts)}</time>, ● colored by tone (ok/warn/err/info/dim), text from describe(event). Max 40 items. Events with no description are filtered out. Newest first (WS events are prepended)."
   },
   {
    "id": "system-health",
    "heading": "Sistem sağlığı",
    "chip": "'backend çevrimiçi' (chip.ok) when connected, 'backend çevrimdışı' (chip.err) when not",
    "hostLine": "'{hostname} · {os} {os_version} · {arch} · {cpu_count} çekirdek' (observed '... · Darwin 25.6.0 · arm64 · 8 çekirdek'). Only shown when store.system is loaded from GET /api/system.",
    "meters": [
     {
      "label": "CPU",
      "observed": "13%"
     },
     {
      "label": "Bellek",
      "observed": "59%"
     },
     {
      "label": "Disk",
      "observed": "15%"
     }
    ],
    "meterRules": "Value shown as '{v.toFixed(0)}%' or '—' when missing. Bar color: >85 err, >65 warn, else ok. Width = v%. Updated live by server.metrics WS events without a server_id.",
    "auditIntegrity": {
     "label": "Denetim kaydı bütünlüğü",
     "observed": "doğrulandı · 12 kayıt (chip.ok)",
     "failState": "ZİNCİR BOZUK (chip.err)",
     "loading": "skeleton 90x20",
     "source": "GET /api/audit/verify, fetched once on mount"
    },
    "toolChips": {
     "observed": [
      "✓ git",
      "✓ node",
      "✓ npm",
      "✓ pnpm",
      "✓ python",
      "✓ docker",
      "✓ ssh",
      "✕ tailscale",
      "✓ claude"
     ],
     "rule": "chip.ok + '✓' when installed, else '✕'. The title attribute holds the version string (e.g. 'git version 2.54.0'). Source: system.tools."
    }
   },
   {
    "id": "agents-list",
    "heading": "Ajanlar",
    "observed": "14 rows, all çevrimdışı: CEO / Orkestratör, Proje Yöneticisi, Yazılım Geliştirici, Kıdemli Geliştirici, Araştırmacı, Tasarımcı, DevOps Mühendisi, QA Mühendisi, İçerik Araştırmacısı, İçerik Stratejisti, Senaryo Yazarı, Görsel Yönetmen, Medya Yapımcısı, İçerik Kalite Kontrol",
    "emptyState": "Henüz ajan yok."
   },
   {
    "id": "servers-list",
    "heading": "Sunucular",
    "observed": "empty state 'Bağlı uzak sunucu yok. Sunucular ekranından (SSH/VPS) ekleyin.'",
    "loading": "skeleton height 52 while servers===null",
    "populated": "row: dot (ok if online, err if error), bold name, host in mono font, status text or 'bilinmiyor'"
   }
  ],
  "modals": [
   {
    "id": "agent-panel",
    "type": "side panel (aside.agent-panel, role complementary, aria-label 'Ajan {agentName}'). It is not a dialog. It renders over the Office view after a dashboard agent row is clicked.",
    "title": "{agentName} (h3)",
    "elements": {
     "header": "canvas avatar (dimmed if offline), h3 name, '{department label} · {role}' (e.g. 'Yazılım · developer', 'Kalite (QA) · qa'), status chip with ' · onay bekliyor' added when the agent has pending approvals",
     "closeButton": {
      "label": "Kapat",
      "aria-label": "Kapat",
      "selector": "button.close-x",
      "effect": "select(null). The panel unmounts and the view stays office.",
      "verified": true
     },
     "sections": [
      {
       "heading": "Genel bakış",
       "kv": [
        "Mevcut görev (— if none)",
        "Yetki: 'Seviye {n} / 4' (developer observed 'Seviye 2 / 4')",
        "Çalışma ortamı: 'ayarlanmamış' when provider is unconfigured, else '{provider} / {model}'",
        "Yetenekler (comma-joined; developer 'coding, debugging')"
       ],
       "extra": "system_instructions text, max-height 74, scrollable"
      },
      {
       "heading": "Atanan görevler",
       "empty": "Bu ajan için henüz görev yok.",
       "populated": "up to 5 .task-mini items (status chip, title or first 44 chars of prompt, '{steps.length} araç çağrısı' with error snippet). A 'Tüm görevler' button (opens view:tasks) appears when there are more than 5.",
       "source": "GET /api/tasks?agent_id={id}"
      },
      {
       "heading": "Kayıtlar",
       "empty": "Bu oturumda bu ajandan olay yok.",
       "populated": "up to 14 feed items for events from or to this agent"
      },
      {
       "heading": "Eylemler",
       "noProjectState": "Warning text 'Henüz bir projeye atanmamış, bu yüzden görev alamaz. Projeler ekranından atayın.' when the agent has no projects (observed for QA Mühendisi). The select, textarea and queue button are then hidden.",
       "elements": [
        {
         "type": "select",
         "aria-label": "Proje",
         "options": "projects that include this agent (observed for developer: 'hesapmakinesi', selected by default)",
         "source": "GET /api/projects filtered by agent_ids"
        },
        {
         "type": "textarea",
         "placeholder": "{agentName} için görev…",
         "required": true,
         "validations": [
          "Queue button disabled while prompt.trim() is empty or no project is selected"
         ],
         "sampleValid": "QA test: list files in the project root",
         "sampleInvalid": "   "
        },
        {
         "type": "button",
         "label": "Görevi kuyruğa ekle",
         "destructive": false,
         "mutates": "POST /api/tasks {agent_id, project_id, prompt}. Creates a task. NOT clicked.",
         "observed": "disabled when empty and when whitespace-only (verified)"
        },
        {
         "type": "input",
         "placeholder": "Mesaj gönder",
         "validations": [
          "Gönder disabled while msg.trim() is empty",
          "Enter key sends only when msg.trim() is non-empty"
         ],
         "sampleValid": "Merhaba",
         "sampleInvalid": "   "
        },
        {
         "type": "button",
         "label": "Gönder",
         "destructive": false,
         "mutates": "POST /api/messages {to, text}. Sends a message. NOT clicked.",
         "observed": "disabled when whitespace-only (verified)"
        },
        {
         "type": "button",
         "label": "Çalışma ortamı ve yetkiler…",
         "opens": "view:agents (not clicked, from source)"
        },
        {
         "feedback": "Success text 'Görev kuyruğa eklendi.' or 'Mesaj gönderildi.' (color ok). Errors are shown through the Err component."
        }
       ]
      }
     ]
    }
   }
  ],
  "tabs": [],
  "tables": []
 },
 "flows": [
  "Open Panel from the sidebar and check that all 6 stat cells show live numbers (skeletons first, then values)",
  "Click each stat cell and check that it opens the right view: Toplam ajan->Ajanlar, Aktif ajan->Ofis, Çalışan görev->Görevler, Tamamlanan görev->Görevler, Bekleyen onay->Onaylar, Bağlı sunucu->Sunucular",
  "Click 'yönet' in the Ajanlar panel (->Ajanlar) and in the Sunucular panel (->Sunucular)",
  "Click an agent row: the view switches to Ofis and AgentPanel opens for that agent. 'Kapat' closes it.",
  "AgentPanel for an agent with a project: the project select is pre-filled, and the queue button stays disabled for empty or whitespace-only prompts",
  "AgentPanel for an agent with no project: the warning text is shown instead of the task form",
  "AgentPanel message input: Gönder stays disabled for empty or whitespace-only text",
  "Recent events feed shows the empty state when there are no events, and fills live from WebSocket events (newest first, max 40)",
  "System health: connection chip, host line, CPU/Bellek/Disk meters with color thresholds, audit chain chip, tool chips with version tooltips",
  "Backend disconnect: 'canlı' dot turns err, and the chip reads 'backend çevrimdışı'"
 ],
 "assertions": [
  "h1 reads 'Panel' and the subtitle reads 'Ajan, görev, onay ve sistem sağlığının özeti' after clicking nav 'Panel'",
  "Toplam ajan value equals the number of agent rows in the Ajanlar panel (14 seeded)",
  "Toplam ajan hint '{n} çevrimdışı' matches the number of offline rows",
  "Tamamlanan görev hint matches the failed+cancelled count from /api/tasks (observed 1)",
  "Bekleyen onay hint is 'bekleyen yok' when the count is 0",
  "Bağlı sunucu hint is '{servers.length} tanımlı', and the Sunucular panel shows the empty state when there are 0 servers",
  "Audit chip reads 'doğrulandı · {checked} kayıt' when /api/audit/verify returns ok:true",
  "Each meter shows an integer percentage, or '—' when there are no metrics",
  "Tool chip title attribute equals the tool version; uninstalled tools show '✕' with no ok class",
  "Clicking an agent row opens aside[aria-label='Ajan {name}'] while h1 reads 'Ofis'",
  "Görevi kuyruğa ekle and Gönder are disabled for '' and '   '",
  "Clicking Kapat removes aside.agent-panel from the DOM"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/tasks",
   "status": 200,
   "note": "refetched 300ms after each new event id"
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/audit/verify",
   "status": 200,
   "note": "once per mount"
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200,
   "note": "store connect()"
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "note": "resync on WS open"
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200,
   "note": "resync on WS open"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "note": "shell"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "note": "shell banner"
  },
  {
   "method": "GET",
   "url": "/api/projects",
   "status": 200,
   "note": "AgentPanel"
  },
  {
   "method": "GET",
   "url": "/api/tasks?agent_id=developer",
   "status": 200,
   "note": "AgentPanel"
  },
  {
   "method": "WS",
   "url": "/ws",
   "status": null,
   "note": "subprotocols ['agent-space','token.{token}']; snapshot + bus events"
  },
  {
   "method": "POST",
   "url": "/api/tasks",
   "status": null,
   "note": "AgentPanel queue button; not exercised"
  },
  {
   "method": "POST",
   "url": "/api/messages",
   "status": null,
   "note": "AgentPanel Gönder; not exercised"
  }
 ],
 "console": {
  "errors": [],
  "warnings": [],
  "verbose": [
   "[DOM] Password field is not contained in a form (x3). It comes from a Shell or other view (likely the token gate or settings), not from Dashboard."
  ]
 },
 "safetyLog": "No mutations were made. No POST, DELETE, cancel or token action was triggered. Kilitle, Agent Space'i kapat, Görevi kuyruğa ekle and Gönder were not clicked. Whitespace was typed into the AgentPanel inputs only to check the disabled state, and was discarded when the panel unmounted. Memory was not saved because this spawn has no Write tool."
}
```
