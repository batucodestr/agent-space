# usage

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/ (view: usage)",
 "sourceFile": "apps/frontend/src/ui/UsageDiag.tsx",
 "exportName": "Usage",
 "title": "Agent Space",
 "pageHeading": "Kullanım ve Maliyet",
 "subheading": "Token tüketimi, sağlayıcı bazında kullanım ve bütçe limiti",
 "navigate": "Open devUrl with #token=<test token>; it lands on Office view; click getByRole('button', { name: 'Kullanım ve Maliyet', exact: true }). URL stays http://localhost:8799/ (hash is consumed, no routing).",
 "requiresAuth": true,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token-gated single user)",
 "guards": [
  "TokenGate"
 ],
 "dataStateObserved": "EMPTY: month.tokens=0, cost_usd=0, budget={mode:'off', monthly_tokens:null, monthly_usd:null}, every breakdown array empty",
 "elements": {
  "landmarks": {
   "navigation": "Ana menü (sidebar). Includes 'Kilitle (token'ı unut)', which is forbidden to click",
   "banner": "h1 'Kullanım ve Maliyet' + subheading + 'Canlı' live indicator; at width < ~768 a 'Menüyü aç' button appears",
   "status": "Global provider-onboarding notice ('Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın...') with button 'AI sağlayıcısı ekle' (opens provider flow; not part of this view, not clicked)",
   "main": "Usage view content"
  },
  "loadingState": "Before GET /api/usage resolves: text 'Yükleniyor…'. If the GET fails: Err box '⚠ <detail>' and no 'Yükleniyor…'",
  "summaryCard": {
   "title": "Bu ay",
   "value": "'<tokens tr-TR formatted> token', e.g. '0 token'",
   "costSuffix": "' · $X.XXXX (bildirilen)' shown only when month.cost_usd > 0 (hidden in current empty state)",
   "note": "Token sayıları ve maliyet sağlayıcının yanıtından alınır. Maliyet yalnızca sağlayıcı bildirdiğinde (ör. OpenRouter) toplanır; tahmin yapılmaz."
  },
  "forms": [
   {
    "id": "budget-limit",
    "label": "Bütçe limiti (aylık)",
    "isHtmlForm": false,
    "note": "The controls are NOT inside a <form>. Native min/step constraints are never enforced on save: Kaydet sends whatever the inputs hold.",
    "fields": [
     {
      "name": "mode",
      "role": "combobox",
      "ariaLabel": "Limit modu",
      "type": "select",
      "required": true,
      "default": "off (from GET budget.mode)",
      "options": [
       {
        "value": "off",
        "text": "Limit yok"
       },
       {
        "value": "block",
        "text": "Limit dolunca yeni görevi engelle"
       }
      ],
      "validations": [
       "server: mode must be off|block -> 400 'mode must be one of off, block'",
       "server: mode=block with both limits null -> 400 'set a token or dollar limit, or choose 'off''"
      ],
      "sampleValid": "block (with monthly_tokens set)",
      "sampleInvalid": "block with both limits empty"
     },
     {
      "name": "monthly_tokens",
      "role": "spinbutton",
      "ariaLabel": "Aylık token limiti",
      "type": "number",
      "required": false,
      "min": 1,
      "step": "any integer (default step 1)",
      "placeholder": "aylık token limiti",
      "default": "'' (null from GET)",
      "widthPx": 170,
      "payload": "'' -> null, else +value (Number)",
      "validations": [
       "native (not enforced on save): 0 and -5 give rangeUnderflow 'Değer 1 veya daha büyük olmalıdır.'",
       "native (not enforced): 1.5 gives stepMismatch 'Lütfen geçerli bir değer girin. En yakın iki geçerli değer şunlardır: 1 ve 2.'",
       "typing letters 'abc' leaves the value empty",
       "server: <1 or not an int -> 400 'monthly_tokens must be a positive whole number'",
       "server: non-integer float such as 1.5 -> pydantic 422 with an array detail; the UI then shows '⚠ [object Object]' (suspected bug)"
      ],
      "sampleValid": "100000",
      "sampleInvalid": "0"
     },
     {
      "name": "monthly_usd",
      "role": "spinbutton",
      "ariaLabel": "Aylık dolar limiti",
      "type": "number",
      "required": false,
      "min": 0,
      "step": 0.5,
      "placeholder": "aylık $ (yalnızca bildirilen)",
      "default": "'' (null from GET)",
      "widthPx": 190,
      "payload": "'' -> null, else +value",
      "validations": [
       "native (not enforced): -1 gives rangeUnderflow 'Değer 0 veya daha büyük olmalıdır.'",
       "native (not enforced): 0.3 gives stepMismatch '...En yakın iki geçerli değer şunlardır: 0 ve 0,5.' (the server accepts 0.3)",
       "0 is valid both natively and on the server",
       "server: negative -> 400 'monthly_usd cannot be negative'"
      ],
      "sampleValid": "10",
      "sampleInvalid": "-1"
     }
    ],
    "submit": {
     "label": "Kaydet",
     "role": "button",
     "htmlType": "submit (outside any form)",
     "disabled": false,
     "destructive": false,
     "action": "PUT /api/usage/budget {mode, monthly_tokens, monthly_usd}, then reloads GET /api/usage",
     "successFeedback": "text 'Kaydedildi.' (green, var(--ok)); stays visible until a later save fails",
     "errorFeedback": "Err div '⚠ <server detail>' (plain div, no role=alert/aria-live)",
     "notClicked": "per safety instructions, the budget was never saved"
    },
    "helpText": "Limit dolduğunda yeni görevler başlamaz; çalışan görev kesilmez. Şu an \"onay iste\" modu yok, yalnızca engelleme."
   }
  ],
  "buttons": [
   {
    "label": "Kaydet",
    "destructive": false,
    "opens": null,
    "mutates": "PUT /api/usage/budget"
   },
   {
    "label": "AI sağlayıcısı ekle",
    "destructive": false,
    "scope": "global status banner, outside this view"
   },
   {
    "label": "Menüyü aç",
    "destructive": false,
    "visibleAt": "narrow width only; opens the off-canvas sidebar"
   },
   {
    "label": "Kilitle (token'ı unut)",
    "destructive": true,
    "doNotClick": true
   },
   {
    "label": "Agent Space'i kapat",
    "destructive": true,
    "doNotClick": true,
    "note": "not seen in this view's snapshot"
   }
  ],
  "links": [],
  "modals": [],
  "tabs": [],
  "tables": [
   {
    "id": "by-agent",
    "title": "Ajan bazında",
    "columns": [
     "Ad",
     "Görev",
     "Giriş token",
     "Çıkış token",
     "Maliyet (sağlayıcı bildirdi)"
    ],
    "nameMapping": "agentNameById(agents, key)",
    "sortable": false,
    "filterable": false,
    "pagination": false,
    "rowActions": [],
    "emptyState": "Henüz kayıt yok.",
    "costFormat": "null -> 'bilgi yok', else '$X.XXXX'"
   },
   {
    "id": "by-provider",
    "title": "Sağlayıcı bazında",
    "columns": [
     "Ad",
     "Görev",
     "Giriş token",
     "Çıkış token",
     "Maliyet (sağlayıcı bildirdi)"
    ],
    "sortable": false,
    "filterable": false,
    "pagination": false,
    "rowActions": [],
    "emptyState": "Henüz kayıt yok."
   },
   {
    "id": "by-model",
    "title": "Model bazında",
    "columns": [
     "Ad",
     "Görev",
     "Giriş token",
     "Çıkış token",
     "Maliyet (sağlayıcı bildirdi)"
    ],
    "sortable": false,
    "filterable": false,
    "pagination": false,
    "rowActions": [],
    "emptyState": "Henüz kayıt yok."
   },
   {
    "id": "by-day",
    "title": "Günlük",
    "columns": [
     "Ad",
     "Görev",
     "Giriş token",
     "Çıkış token",
     "Maliyet (sağlayıcı bildirdi)"
    ],
    "note": "server caps it at 31 rows",
    "emptyState": "Henüz kayıt yok."
   },
   {
    "id": "by-month",
    "title": "Aylık",
    "columns": [
     "Ad",
     "Görev",
     "Giriş token",
     "Çıkış token",
     "Maliyet (sağlayıcı bildirdi)"
    ],
    "emptyState": "Henüz kayıt yok."
   }
  ],
  "lists": [
   {
    "id": "recent-tasks",
    "title": "Son görevler",
    "rowFormat": "<title> | <agent name> · <provider> · <model> | <input+output> token · <cost or 'bilgi yok'>",
    "serverLimit": 50,
    "emptyState": "Henüz kayıt yok."
   }
  ]
 },
 "narrowLayout": {
  "viewport": "375x812",
  "horizontalOverflow": false,
  "documentScrollWidth": 375,
  "sidebar": "off-canvas (nav at x=-228, width 228); the banner shows a 'Menüyü aç' button; the subheading is hidden",
  "budgetRowWraps": "yes, flex-wrap: select (233px) on its own row, token input (170px) on the next, usd input (190px) + Kaydet (x=237, w=69) on a third row; all inside the viewport",
  "tables": "empty state only, so overflow of 5-column tables with data on narrow screens is unverified (risk: no overflow wrapper)",
  "screenshots": [
   "<scratch>/usage-375.png",
   "<scratch>/usage-1280.png"
  ]
 },
 "flows": [
  "Navigate to Kullanım ve Maliyet from the sidebar and see the 'Bu ay 0 token' summary plus empty states in all 5 tables and in Son görevler",
  "Set budget: mode=block plus a token limit, Kaydet, see 'Kaydedildi.' and the reloaded values persist (mutating; run only against seeded/throwaway data and restore mode=off after)",
  "Set budget: mode=block plus a USD limit only",
  "Validation: mode=block with both limits empty, Kaydet, expect '⚠ set a token or dollar limit, or choose 'off''",
  "Validation: token limit 0, Kaydet, expect '⚠ monthly_tokens must be a positive whole number'",
  "Validation: USD -1, Kaydet, expect '⚠ monthly_usd cannot be negative'",
  "Validation: token limit 1.5, Kaydet, expect 422 surfaced as '⚠ [object Object]' (likely bug: unreadable error)",
  "Clear both limits and set mode=off, Kaydet, expect the payload {mode:'off', monthly_tokens:null, monthly_usd:null}",
  "Enforcement: with block and a token limit <= current usage, starting a task gives 409 'aylık token limiti doldu (X / Y). Kullanım ve Maliyet sayfasından limiti değiştirin' (cross-view)",
  "Data populated: after tasks run, tables show rows with agent names resolved, and cost shows 'bilgi yok' when the provider gives no cost",
  "Auto-refresh: view reloads /api/usage when a new event arrives (useEffect on events[0].id)",
  "Narrow width 375px: budget controls wrap, no horizontal scroll, sidebar collapses behind 'Menüyü aç'"
 ],
 "assertions": [
  "h1 'Kullanım ve Maliyet' is visible after clicking the sidebar button",
  "'Bu ay' card shows '0 token' and no '(bildirilen)' cost suffix when cost_usd=0",
  "Combobox 'Limit modu' defaults to 'off' / 'Limit yok' and has exactly 2 options",
  "Spinbuttons 'Aylık token limiti' (min=1) and 'Aylık dolar limiti' (min=0, step=0.5) are empty when the budget limits are null",
  "Each of the 6 sections (Ajan bazında, Sağlayıcı bazında, Model bazında, Günlük, Aylık, Son görevler) shows 'Henüz kayıt yok.' in the empty state",
  "'Kaydedildi.' is not visible before any save",
  "After a successful save, 'Kaydedildi.' is visible and no ⚠ error is shown",
  "After a failed save, '⚠ <detail>' is visible and 'Kaydedildi.' is hidden",
  "Help text 'Limit dolduğunda yeni görevler başlamaz' is visible",
  "At 375px, document.scrollWidth equals 375 and Kaydet stays within the viewport"
 ],
 "findings": [
  "Native constraints are ignored: the inputs are not inside a <form>, so min/step are only advisory and invalid values (0, -5, 1.5, 0.3) are sent to the server",
  "Non-integer token limit (e.g. 1.5) gets a pydantic 422 with an array detail; api.ts does new Error(array), so the UI shows '⚠ [object Object]'",
  "USD step=0.5 natively flags 0.3 as invalid, but the server accepts it (inconsistent)",
  "mode=block with monthly_usd=0 passes validation and blocks every new task at once (cost_usd >= 0)",
  "The Err component has no role=alert/aria-live, so save errors are not announced to screen readers",
  "The 'Kaydet' button has no busy/disabled state during the PUT (double-submit possible)",
  "The 'Kaydedildi.' message stays after later edits (saved flag is reset only when a save fails)"
 ],
 "backendRefs": {
  "routes": "apps/backend/app/main.py:395-401 (BudgetIn at 177-180)",
  "validation": "apps/backend/app/usage.py:45-62 (set_budget), enforce at 64-73, report at 91-116",
  "enforcementCallSite": "apps/backend/app/runtimes.py:382 (_validate)",
  "existingTest": "apps/backend/tests/test_usage_diag_vault.py:71-78"
 },
 "api": [
  {
   "method": "GET",
   "url": "/api/usage",
   "status": 200,
   "view": true
  },
  {
   "method": "PUT",
   "url": "/api/usage/budget",
   "status": "not called (inventory only)",
   "view": true
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "view": false
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "view": false
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200,
   "view": false
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "view": false
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200,
   "view": false
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200,
   "view": false
  }
 ],
 "console": {
  "errors": [],
  "warnings": []
 },
 "harnessNotes": [
  "globalThis does not persist between browser_run_code_unsafe calls. My first exploratory call created a browser.newContext() that I could not reference again to close, and I could not tell it apart from other agents' contexts (it is one of the 1280x900 contexts). The second, complete analysis context was closed in a finally block. No state was mutated in either context.",
  "No budget save, lock, or shutdown actions were performed."
 ]
}
```
