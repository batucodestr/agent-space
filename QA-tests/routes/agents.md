# agents

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "agents",
 "sourceFile": "apps/frontend/src/ui/Agents.tsx",
 "title": "Agent Space - Ajanlar (h1 'Ajanlar', subtitle 'Ajan rolleri, çalışma ortamları ve yetki seviyeleri')",
 "requiresAuth": true,
 "authFailed": false,
 "authNotes": "Opened devUrl with #token=<redacted>. App.tsx takeTokenFromFragment() stores it in sessionStorage 'as_token' and strips the hash with replaceState. The SPA has no URL routing: the view lives in zustand store.view, which starts as 'office' and is never persisted, so any reload lands on Ofis and you have to click sidebar 'Ajanlar' again. Full reloads happen on: a hashchange to #token= (App.tsx:52), a 401 from any API call (api.ts:8, clears token, then shows TokenGate), TokenGate submit (App.tsx:30), and the Lock button (Shell.tsx:42).",
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token holder)",
 "environmentWarning": "The Playwright browser was NOT isolated during this run. With no action from me, the page did a 'reload'-type navigation, and the h1 later changed to 'Ofis' and then 'Panel'. That fits another agent driving the same browser and re-opening the #token URL (hashchange -> location.reload()). Element refs kept going stale, so I did the probes as single atomic browser_evaluate calls. Test runners should expect this when several runners share one browser.",
 "elements": {
  "landmarks": [
   "navigation 'Ana menü' (sidebar)",
   "banner (h1 + 'Canlı' indicator)",
   "status banner: AI-provider warning with button 'AI sağlayıcısı ekle'",
   "main"
  ],
  "forms": [
   {
    "id": "new-agent",
    "label": "Yeni ajan (opened via '+ Yeni ajan oluştur')",
    "isHtmlForm": false,
    "fields": [
     {
      "name": "name",
      "ariaLabel": "Ajan adı",
      "type": "text",
      "required": true,
      "requiredMechanism": "the Oluştur button stays disabled while name.trim() is empty; there is no error text",
      "placeholder": "Ad (ör. Mobil Geliştirici)",
      "maxLength": null,
      "validations": [
       "non-empty after trim (button-disable only)"
      ],
      "sampleValid": "QA Test Ajanı",
      "sampleInvalid": "   "
     },
     {
      "name": "role",
      "ariaLabel": "Rol",
      "type": "text",
      "required": false,
      "placeholder": "Rol (isteğe bağlı)",
      "validations": [],
      "notes": "When empty, falls back to name.trim() in the POST body",
      "sampleValid": "Mobil Geliştirici",
      "sampleInvalid": null
     },
     {
      "name": "department",
      "ariaLabel": "Departman",
      "type": "select",
      "required": true,
      "default": "development",
      "options": [
       {
        "value": "management",
        "label": "Yönetim"
       },
       {
        "value": "development",
        "label": "Yazılım"
       },
       {
        "value": "research",
        "label": "Araştırma"
       },
       {
        "value": "design",
        "label": "Tasarım / İçerik"
       },
       {
        "value": "qa",
        "label": "Kalite (QA)"
       },
       {
        "value": "operations",
        "label": "Operasyon"
       }
      ],
      "validations": [],
      "sampleValid": "qa",
      "sampleInvalid": null
     },
     {
      "name": "instr",
      "ariaLabel": "Talimatlar",
      "type": "textarea",
      "required": false,
      "placeholder": "Bu ajan ne yapar, nelere dikkat eder? (isteğe bağlı)",
      "validations": [],
      "notes": "Sent as system_instructions",
      "sampleValid": "Mobil uygulama hatalarını inceler.",
      "sampleInvalid": null
     }
    ],
    "helpText": "Yeni ajan 1. seviye (yalnızca okuma) yetkisiyle başlar ve çevrimdışıdır; runtime'ı ayarlanınca çalışır.",
    "submit": {
     "label": "Oluştur",
     "destructive": false,
     "initiallyDisabled": true,
     "api": "POST /api/agents {name, role, department, system_instructions}",
     "onSuccess": "form closes and resets, new agent becomes selected",
     "onError": "<Err> shows e.message below the buttons"
    },
    "secondary": [
     {
      "label": "Vazgeç",
      "effect": "closes the form WITHOUT resetting the fields"
     }
    ],
    "observed": {
     "whitespaceNameKeepsOluşturDisabled": true,
     "nonEmptyNameEnablesOluştur": true,
     "enterKeySubmits": false,
     "draftPersistsAfterVazgeçAndReopen": true,
     "notSubmitted": true
    }
   },
   {
    "id": "agent-ai-model",
    "label": "AI modeli (kendi sağlayıcı anahtarınızla) (selected-agent detail)",
    "isHtmlForm": false,
    "fields": [
     {
      "name": "provider_id",
      "ariaLabel": "AI sağlayıcısı",
      "type": "select",
      "required": true,
      "options": [
       {
        "value": "",
        "label": "Sağlayıcı seçin",
        "disabled": true
       },
       {
        "value": "openai",
        "label": "OpenAI (anahtar yok)",
        "disabled": true
       },
       {
        "value": "gemini",
        "label": "Google Gemini (anahtar yok)",
        "disabled": true
       },
       {
        "value": "anthropic",
        "label": "Anthropic Claude (anahtar yok)",
        "disabled": true
       },
       {
        "value": "openrouter",
        "label": "OpenRouter (anahtar yok)",
        "disabled": true
       },
       {
        "value": "claude_account",
        "label": "Claude hesabıyla giriş (anahtarsız) (giriş yapılmadı)",
        "disabled": true
       }
      ],
      "notes": "Every provider is disabled in this instance because none has a key. Picking one triggers GET /api/ai-providers/{id}/models and sets model to the provider's default_model.",
      "sampleValid": "anthropic (once a key exists)",
      "sampleInvalid": ""
     },
     {
      "name": "model",
      "ariaLabel": "Model",
      "type": "select",
      "required": true,
      "disabledUntil": "a provider is selected",
      "placeholderOption": "Önce sağlayıcı seçin / Modeller yükleniyor… / Model seçin",
      "sampleValid": "<first id from the models endpoint>",
      "sampleInvalid": ""
     },
     {
      "name": "temperature",
      "ariaLabel": "Sıcaklık",
      "type": "number",
      "required": false,
      "min": 0,
      "max": 2,
      "step": 0.1,
      "placeholder": "sıcaklık (0–2)",
      "validations": [
       "native min/max/step only; not enforced by JS, and there is no form so no native message appears"
      ],
      "observed": "value 5 -> validity.rangeOverflow=true, no visible error",
      "sampleValid": "0.7",
      "sampleInvalid": "5"
     },
     {
      "name": "max_tokens",
      "ariaLabel": "En fazla çıktı token",
      "type": "number",
      "required": false,
      "min": 1,
      "placeholder": "maks. çıktı token",
      "observed": "value 0 -> validity.rangeUnderflow=true, no visible error",
      "sampleValid": "1024",
      "sampleInvalid": "0"
     },
     {
      "name": "system",
      "ariaLabel": "Sistem istemi",
      "type": "textarea",
      "required": false,
      "placeholder": "Sistem istemi (ajanın rolü ve çalışma kuralları)",
      "prefill": "the agent's system_instructions (e.g. Yazılım Geliştirici: 'Reads and writes code, fixes bugs, runs tests.'; CEO: 'Breaks down instructions, delegates, tracks progress.')",
      "sampleValid": "Kod yazar ve test eder.",
      "sampleInvalid": null
     }
    ],
    "statusLine": "Bu ajan için sağlayıcı seçilmedi: ajan çevrimdışı kalır. (or 'Şu an: <label> · <model> · doğrulandı|DOĞRULANMADI · sıcaklık X')",
    "warning": "Önce Ayarlar › AI Sağlayıcıları bölümünden Claude hesabınızla giriş yapın ya da kendi API anahtarınızı ekleyin. Geliştiricinin anahtarları kullanılmaz. (shown when no provider has a key)",
    "submit": {
     "label": "Kaydet ve doğrula",
     "destructive": false,
     "disabledWhen": "!provider_id || !model",
     "api": [
      "PUT /api/agents/{id}/ai",
      "POST /api/agents/{id}/runtime/check"
     ],
     "result": "aiNote: 'Kaydedildi ve sağlayıcıya gerçek bir istekle doğrulandı. Ajan hazır.' or 'Kaydedildi ama doğrulanamadı: <last_error>'",
     "sideEffect": "makes a real, billable provider call",
     "notSubmitted": true
    }
   },
   {
    "id": "agent-runtime-advanced",
    "label": "Gelişmiş: özel çalışma ortamı (Ollama, LM Studio, CLI…)",
    "isHtmlForm": false,
    "fields": [
     {
      "name": "provider",
      "ariaLabel": "Sağlayıcı",
      "type": "select",
      "default": "openai_compat",
      "options": [
       {
        "value": "openai_compat",
        "label": "OpenAI uyumlu (OpenAI, Ollama, LM Studio…)"
       },
       {
        "value": "anthropic",
        "label": "Anthropic API"
       },
       {
        "value": "cli",
        "label": "Harici CLI (Claude Code, Hermes, OpenClaw…)"
       }
      ],
      "sampleValid": "openai_compat",
      "sampleInvalid": null
     },
     {
      "name": "model",
      "ariaLabel": null,
      "placeholder": "model adı",
      "type": "text",
      "visibleWhen": "provider != cli",
      "sampleValid": "llama3",
      "sampleInvalid": null
     },
     {
      "name": "base_url",
      "ariaLabel": null,
      "type": "text",
      "visibleWhen": "provider != cli",
      "placeholder": "adres, ör. http://localhost:11434/v1 (anthropic: 'adres (varsayılan api.anthropic.com)')",
      "validations": [
       "none client-side"
      ],
      "sampleValid": "http://localhost:11434/v1",
      "sampleInvalid": "not-a-url"
     },
     {
      "name": "api_key",
      "ariaLabel": null,
      "type": "password",
      "autocomplete": "off",
      "visibleWhen": "provider != cli",
      "placeholder": "API anahtarı (or 'API anahtarı (saklı olanı korumak için boş bırakın)' when has_secret)",
      "notes": "Only sent when non-empty, cleared after save",
      "sampleValid": "<test key from project fixtures>",
      "sampleInvalid": null
     },
     {
      "name": "preset",
      "ariaLabel": "Hazır ayar",
      "type": "select",
      "visibleWhen": "provider == cli",
      "options": [
       {
        "value": "",
        "label": "özel komut"
       },
       {
        "value": "claude_code",
        "label": "claude_code"
       }
      ],
      "notes": "Options come from GET /api/runtimes cli_presets; uninstalled ones get the suffix ' (bu makinede kurulu değil)'",
      "sampleValid": "claude_code",
      "sampleInvalid": null
     },
     {
      "name": "argv",
      "ariaLabel": null,
      "type": "text (monospace)",
      "visibleWhen": "provider == cli && preset == ''",
      "placeholder": "komut, ör. /yol/ajan --headless",
      "notes": "Split on whitespace; hidden when a preset is chosen (verified)",
      "sampleValid": "/usr/local/bin/agent --headless",
      "sampleInvalid": ""
     }
    ],
    "cliWarning": "Harici bir CLI dosyaları kendi araçlarıyla değiştirir: Agent Space yalnızca çalışma klasörünü sınırlar (seviye 3 gerekir), yaptığı düzenlemeleri inceleyemez.",
    "statusLine": "ayarlanmamış: ajan çevrimdışı kalır (or '<provider> · doğrulandı|DOĞRULANMADI · anahtar saklı (gizli) · <last_error>')",
    "submit": {
     "label": "Ortamı kaydet",
     "destructive": false,
     "alwaysEnabled": true,
     "api": "PUT /api/agents/{id}/runtime",
     "notSubmitted": true
    },
    "secondary": [
     {
      "label": "Doğrula (gerçek çağrı)",
      "disabledWhen": "!rt.provider",
      "api": "POST /api/agents/{id}/runtime/check",
      "notClicked": true
     }
    ]
   },
   {
    "id": "agent-run-task",
    "label": "Görev çalıştır",
    "isHtmlForm": false,
    "fields": [
     {
      "name": "project",
      "ariaLabel": "Proje",
      "type": "select",
      "options": "the agent's assigned projects from GET /api/projects (filtered by agent_ids). Observed: 'hesapmakinesi' (d1bd06421a) for developer and ceo. When there are none, a 'Atanmış proje yok' option plus the warning 'önce bu ajanı bir projeye atayın (Projeler ekranı)'. Remote projects get the suffix ' (uzak)'.",
      "sampleValid": "d1bd06421a",
      "sampleInvalid": ""
     },
     {
      "name": "prompt",
      "ariaLabel": null,
      "type": "textarea",
      "placeholder": "Bu ajan ne yapsın?",
      "required": true,
      "validations": [
       "non-empty after trim (button-disable only)"
      ],
      "observed": "empty -> Başlat disabled; '   ' -> disabled; 'test' -> enabled",
      "sampleValid": "README dosyasını özetle",
      "sampleInvalid": "   "
     }
    ],
    "submit": {
     "label": "Başlat",
     "destructive": false,
     "disabledWhen": "!pid || !prompt.trim()",
     "api": "POST /api/agents/{id}/tasks {prompt, project_id}",
     "notSubmitted": true
    },
    "secondary": [
     {
      "label": "İptal et",
      "destructive": true,
      "visibleWhen": "agent.status=='working' && tasks[0].status=='running'",
      "api": "POST /api/tasks/{id}/cancel",
      "notClicked": true,
      "observed": "not visible (all agents offline)"
     }
    ],
    "errorSlot": "<Err> below the buttons shows API error messages"
   }
  ],
  "standaloneInputs": [
   {
    "ariaLabel": "Yetki seviyesi",
    "type": "select",
    "location": "detail header card",
    "options": [
     {
      "value": "1",
      "label": "1 okuma"
     },
     {
      "value": "2",
      "label": "2 yazma (öneri olarak)"
     },
     {
      "value": "3",
      "label": "3 çalıştırma"
     }
    ],
    "autoSaves": "onChange -> PUT /api/agents/{id}/permission {level}. Persists immediately, with no confirm.",
    "helpText": "yönetici (4) seviyesi asla verilmez",
    "observed": "developer=2, ceo=1",
    "notChanged": true
   }
  ],
  "buttons": [
   {
    "label": "+ Yeni ajan oluştur",
    "destructive": false,
    "opens": "inline form new-agent (replaces the button)"
   },
   {
    "label": "Oluştur",
    "destructive": false,
    "mutates": true
   },
   {
    "label": "Vazgeç",
    "destructive": false
   },
   {
    "label": "Kaydet ve doğrula",
    "destructive": false,
    "mutates": true,
    "externalCall": true
   },
   {
    "label": "Ortamı kaydet",
    "destructive": false,
    "mutates": true
   },
   {
    "label": "Doğrula (gerçek çağrı)",
    "destructive": false,
    "externalCall": true
   },
   {
    "label": "Başlat",
    "destructive": false,
    "mutates": true
   },
   {
    "label": "İptal et",
    "destructive": true,
    "conditional": true,
    "confirm": false
   },
   {
    "label": "AI sağlayıcısı ekle",
    "location": "global status banner",
    "destructive": false,
    "notClicked": true
   },
   {
    "label": "Kilitle (token'ı unut)",
    "location": "sidebar",
    "destructive": true,
    "doNotClick": true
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
   "Ayarlar"
  ],
  "modals": [],
  "tabs": [],
  "lists": [
   {
    "id": "agent-list",
    "itemCount": 14,
    "items": [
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
    "itemFormat": "● <name> / '<status> · S<level> · <provider|ayarlanmamış>'; all observed 'çevrimdışı · ayarlanmamış'",
    "selection": "Clicking a card sets sel. The selected card gets borderColor var(--accent-border) (verified). Initial selection comes from useStore.selected, so it can be preselected; otherwise the empty state 'Soldan bir ajan seçin.' shows.",
    "a11y": "Cards are plain divs with onClick: no role, tabIndex -1, not keyboard-reachable"
   },
   {
    "id": "agent-task-list",
    "header": "Görevler",
    "empty": "Henüz görev yok.",
    "rowFormat": "<status> · <prompt first 90 chars> · <n> araç çağrısı; clicking a row toggles expansion with steps (✔/✘ tool(args) → output), result <pre>, error",
    "observed": "developer: empty. ceo: 1 row 'cancelled · hesapmakinesi klasörüne python ile basit bir hesap makinesi yaz · 0 araç çağrısı', which expands to 'cancelled before it started' and collapses again (verified)",
    "refresh": "Refetched on id change and on every new store event (events[0].id)"
   }
  ]
 },
 "flows": [
  "Navigate: open the app with the token, click sidebar 'Ajanlar', see the agent list and the empty detail 'Soldan bir ajan seçin.'",
  "Select an agent from the list: the detail loads (name, status, permission, AI model, runtime, task form, tasks) and the card is highlighted",
  "Create a new agent: '+ Yeni ajan oluştur', fill Ad/Rol/Departman/Talimatlar, Oluştur. The new agent appears and is auto-selected at S1, offline.",
  "Cancel new-agent creation with Vazgeç (the form closes; the draft survives a reopen)",
  "Change permission level via the 'Yetki seviyesi' select (auto-saves, no confirm)",
  "Configure the AI model: pick a provider (needs a key from Ayarlar), pick a model, optional temperature/max tokens/system prompt, then 'Kaydet ve doğrula'",
  "Configure an advanced runtime: openai_compat or anthropic (model/base_url/api_key), or cli (preset or custom argv), then 'Ortamı kaydet', then 'Doğrula (gerçek çağrı)'",
  "Run a task: pick a project, enter a prompt, Başlat. The task appears in Görevler. While it runs, 'İptal et' cancels it (destructive).",
  "Expand or collapse a task row to see its steps, result and error"
 ],
 "assertions": [
  "The Ajanlar view shows h1 'Ajanlar' and 14 seeded agent cards",
  "With no selection, the right pane shows 'Soldan bir ajan seçin.'",
  "Clicking a card highlights it (border var(--accent-border)) and shows the agent name in the detail header",
  "'+ Yeni ajan oluştur' reveals the form with Ajan adı, Rol, Departman (default 'Yazılım'), Talimatlar, and buttons Oluştur (disabled) and Vazgeç",
  "Oluştur stays disabled for an empty or whitespace-only name and enables for a non-empty name",
  "Successful create closes the form, adds the agent to the list and selects it; the new agent shows 'S1' and 'ayarlanmamış'",
  "Yetki seviyesi offers only levels 1-3 and shows 'yönetici (4) seviyesi asla verilmez'",
  "With no keyed providers, every AI sağlayıcısı option is disabled, the warning text shows, Model is disabled with 'Önce sağlayıcı seçin', and 'Kaydet ve doğrula' is disabled",
  "Runtime Sağlayıcı=cli shows the 'Hazır ayar' select (özel komut, claude_code), the argv input and the CLI warning; choosing a preset hides argv",
  "Runtime Sağlayıcı=anthropic changes the base_url placeholder to 'adres (varsayılan api.anthropic.com)'",
  "'Doğrula (gerçek çağrı)' is disabled when the agent has no runtime provider",
  "Başlat is disabled until a project is selected and the prompt is non-whitespace",
  "An agent with no assigned projects shows 'Atanmış proje yok' and the 'önce bu ajanı bir projeye atayın (Projeler ekranı)' warning",
  "An agent with no tasks shows 'Henüz görev yok.'; a task row toggles its details on click",
  "API errors appear in the Err slot of the task card and the new-agent form"
 ],
 "potentialIssues": [
  "A11y: agent list cards are clickable divs (no role, tabIndex -1), so you cannot select an agent with the keyboard",
  "Vazgeç does not reset the new-agent draft; reopening shows the old values (verified)",
  "Sıcaklık (0-2) and max tokens (min 1) have native constraints that are never enforced or shown, because there is no <form> or JS check. Out-of-range values (5, 0) would be sent to PUT /api/agents/{id}/ai.",
  "From source: the Detail component's runtime form state (f) and AI form state (provider_id/model/temperature/max_tokens) are not reset when the selected agent changes. Only system is reset, and f is only overwritten if the new agent has a runtime provider, so values typed for one agent can carry over to another.",
  "Advanced runtime inputs (model adı, adres, API anahtarı, argv) and the task prompt textarea have no aria-label or label; they are identifiable only by placeholder",
  "Changing 'Yetki seviyesi' persists immediately with no confirmation, including raising to level 3 (execute)",
  "'İptal et' has no confirmation dialog",
  "The current view is not persisted, so any reload (401, hashchange token handoff) sends the user back to Ofis"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/runtimes",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/projects",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/agents/developer/runtime",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/agents/ceo/runtime",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/tasks?agent_id=developer",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/tasks?agent_id=ceo",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/tasks?agent_id=qa",
   "status": 200,
   "note": "QA agent was selected by another browser driver"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "note": "polled frequently, app-wide"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "note": "app-wide poll"
  },
  {
   "method": "GET",
   "url": "/api/audit/verify",
   "status": 200,
   "note": "app-wide poll"
  },
  {
   "method": "GET",
   "url": "/api/tasks",
   "status": 200,
   "note": "app-wide poll"
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200,
   "note": "app-wide poll"
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200
  },
  {
   "method": "POST",
   "url": "/api/agents",
   "status": null,
   "note": "not called (inventory only)"
  },
  {
   "method": "PUT",
   "url": "/api/agents/{id}/ai",
   "status": null,
   "note": "not called"
  },
  {
   "method": "PUT",
   "url": "/api/agents/{id}/permission",
   "status": null,
   "note": "not called"
  },
  {
   "method": "PUT",
   "url": "/api/agents/{id}/runtime",
   "status": null,
   "note": "not called"
  },
  {
   "method": "POST",
   "url": "/api/agents/{id}/runtime/check",
   "status": null,
   "note": "not called"
  },
  {
   "method": "POST",
   "url": "/api/agents/{id}/tasks",
   "status": null,
   "note": "not called"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers/{providerId}/models",
   "status": null,
   "note": "not reachable: all providers disabled"
  },
  {
   "method": "POST",
   "url": "/api/tasks/{id}/cancel",
   "status": null,
   "note": "not called"
  }
 ],
 "console": {
  "errors": [],
  "warnings": []
 },
 "safety": "Nothing was submitted or mutated. Oluştur, Kaydet ve doğrula, Ortamı kaydet, Doğrula, Başlat, İptal et, the permission select, Kilitle and the shutdown control were never activated. Probe values were set and then cleared in local React state only.",
 "memoryNotSaved": "This agent has no Write tool, so the project memory (auth flow, shared-browser observation) was not persisted."
}
```
