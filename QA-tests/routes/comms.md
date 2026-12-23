# comms

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "comms",
 "sourceFile": "apps/frontend/src/ui/Comms.tsx",
 "title": "Agent Space",
 "h1": "İletişim",
 "subtitle": "Sizinle ajanlar arasındaki mesajlar",
 "requiresAuth": true,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token gate passed via #token= hash; token is persisted to localStorage key 'as_token')",
 "analysisNotes": [
  "The shared MCP page was being driven by another agent at the same time: the view changed to 'Onaylar' and refs went stale. All analysis ran in an isolated browser.newContext() (viewport 1280x800), and that context was closed afterwards.",
  "Navigation: the app loads on 'Ofis' (h1 'Ofis'). Clicking the sidebar button 'İletişim' (getByRole('button',{name:'İletişim',exact:true})) switches to this view. The URL stays http://localhost:8799/ because there is no URL routing.",
  "No message was sent. The Gönder button was never clicked. No destructive controls were touched."
 ],
 "elements": {
  "forms": [
   {
    "id": "comms-compose",
    "label": "Message composer (a div card, not a <form>)",
    "isRealForm": false,
    "fields": [
     {
      "name": "recipient",
      "type": "select",
      "locator": "getByRole('combobox',{name:'Alıcı'})",
      "label": "Alıcı (aria-label only, no visible label)",
      "required": false,
      "defaultValue": "developer",
      "defaultText": "Yazılım Geliştirici",
      "options": [
       {
        "value": "ceo",
        "text": "CEO / Orkestratör"
       },
       {
        "value": "project_manager",
        "text": "Proje Yöneticisi"
       },
       {
        "value": "developer",
        "text": "Yazılım Geliştirici"
       },
       {
        "value": "senior_developer",
        "text": "Kıdemli Geliştirici"
       },
       {
        "value": "researcher",
        "text": "Araştırmacı"
       },
       {
        "value": "designer",
        "text": "Tasarımcı"
       },
       {
        "value": "devops",
        "text": "DevOps Mühendisi"
       },
       {
        "value": "qa",
        "text": "QA Mühendisi"
       },
       {
        "value": "content_researcher",
        "text": "İçerik Araştırmacısı"
       },
       {
        "value": "content_strategist",
        "text": "İçerik Stratejisti"
       },
       {
        "value": "scriptwriter",
        "text": "Senaryo Yazarı"
       },
       {
        "value": "visual_director",
        "text": "Görsel Yönetmen"
       },
       {
        "value": "media_producer",
        "text": "Medya Yapımcısı"
       },
       {
        "value": "content_qa",
        "text": "İçerik Kalite Kontrol"
       }
      ],
      "optionsSource": "Object.values(store.agents) rendered with agentName(); 14 agents seeded",
      "validations": [],
      "sourceRisk": "State is hardcoded with useState('developer') and there is no placeholder or NoOpt. If the agents list is empty or has no 'developer', the select shows a blank or different option while 'to' is still 'developer'.",
      "sampleValid": "qa",
      "sampleInvalid": null,
      "probe": "selectOption('qa') gave the value 'qa', and selecting index 2 restored 'developer'. Verified."
     },
     {
      "name": "text",
      "type": "text",
      "locator": "getByPlaceholder('ajana mesaj (sonraki görevle birlikte iletilir)')",
      "label": null,
      "placeholder": "ajana mesaj (sonraki görevle birlikte iletilir)",
      "required": false,
      "maxLength": null,
      "htmlName": "",
      "id": "",
      "validations": [
       "Client: Gönder is disabled while text.trim() is empty. There is no error message, only the disabled state."
      ],
      "sampleValid": "Merhaba, QA testi icin kisa not",
      "sampleInvalid": "   ",
      "a11yNote": "No aria-label and no <label>. The accessible name comes from the placeholder only. At 375px the placeholder is visibly cut off ('ajana mesaj (sonraki görevle birlik')."
     }
    ],
    "submit": {
     "label": "Gönder",
     "locator": "getByRole('button',{name:'Gönder',exact:true})",
     "destructive": false,
     "mutates": true,
     "action": "post('/api/messages', { to, text }). On success it runs setText(''), setErr(null) and load() (GET /api/messages). On error it runs setErr(e.message) and the error shows in <Err> as '⚠ {message}'.",
     "htmlType": "submit (default, but there is no enclosing <form>)",
     "disabledRule": "disabled={!text.trim()}",
     "disabledProbeResults": {
      "emptyOnLoad": "disabled",
      "spacesOnly '   '": "disabled",
      "tabOnly '\\t'": "disabled",
      "singleChar 'x'": "enabled",
      "padded '  merhaba  '": "enabled",
      "5000 chars": "enabled (input accepted all 5000 chars, no client max)",
      "clearedAfterTyping": "disabled again"
     },
     "disabledStyle": {
      "cursor": "not-allowed",
      "opacity": "0.45"
     },
     "enabledStyle": {
      "cursor": "pointer",
      "opacity": "1"
     },
     "enterKeyBehavior": "Pressing Enter in the input does NOT send. There is no form and no key handler, no POST was observed, and the input value was kept.",
     "trimNote": "The text is sent untrimmed ({to, text} uses the raw value), so '  merhaba  ' would be posted with its spaces."
    }
   }
  ],
  "buttons": [
   {
    "label": "Gönder",
    "destructive": false,
    "opens": null,
    "note": "mutating; inventory only, not clicked"
   },
   {
    "label": "Menüyü aç",
    "destructive": false,
    "opens": "sidebar drawer (narrow widths)",
    "note": "Visible at 375 and 768. Opens the nav drawer (x 0, width 228). Escape closed it during the probe."
   },
   {
    "label": "AI sağlayıcısı ekle",
    "destructive": false,
    "opens": "global AI-provider banner CTA (not part of Comms; not clicked)"
   },
   {
    "label": "İletişim",
    "destructive": false,
    "opens": "view:comms (sidebar)"
   },
   {
    "label": "Kilitle (token'ı unut)",
    "destructive": true,
    "note": "global sidebar; forbidden; not clicked"
   }
  ],
  "links": [],
  "modals": [],
  "tabs": [],
  "tables": [],
  "lists": [
   {
    "id": "message-list",
    "source": "GET /api/messages, reloaded whenever the newest store event id changes (useEffect on events[0].id), so it updates live",
    "itemShape": "card: '{sender} → {recipient} · {toLocaleTimeString(ts*1000)} · okundu|okunmadı' and below it the message text. The sender/recipient 'user' renders as 'siz'; other ids go through agentNameById.",
    "ordering": "as returned by the API (no client sort)",
    "pagination": false,
    "rowActions": [],
    "emptyState": "Henüz mesaj yok.",
    "observedState": "empty (0 messages); empty-state text visible",
    "sourceNote": "Rows use key=m.id. There are no row actions (no delete or mark-read)."
   }
  ],
  "staticText": {
   "intro": "Ajanlara kısa mesaj bırakın; mesaj ajanın bir sonraki görevinde kendisine iletilir. Ajanların birbirine ve size yazdıkları da burada görünür.",
   "liveBadge": "Canlı",
   "errorBox": "<Err> renders '⚠ {error}' with role-less styled div; shown when GET or POST /api/messages fails"
  }
 },
 "layout": {
  "1280x800": {
   "sidebar": "visible (x0, w228)",
   "select": [
    267,
    224,
    154,
    34
   ],
   "input": [
    427,
    224,
    488,
    34
   ],
   "button": [
    921,
    224,
    72,
    34
   ],
   "rows": "select, input and button on one row",
   "horizontalOverflow": false
  },
  "768x1024": {
   "sidebar": "hidden off-canvas (x -228), hamburger 'Menüyü aç'",
   "select": [
    39,
    241,
    154,
    34
   ],
   "input": [
    199,
    241,
    452,
    34
   ],
   "button": [
    657,
    241,
    72,
    34
   ],
   "rows": "one row",
   "horizontalOverflow": false
  },
  "375x812": {
   "sidebar": "hidden off-canvas, hamburger 'Menüyü aç'",
   "select": [
    39,
    325,
    154,
    34
   ],
   "input": [
    39,
    365,
    219,
    32
   ],
   "button": [
    264,
    365,
    72,
    32
   ],
   "rows": "wraps: select on row 1, input and Gönder on row 2",
   "horizontalOverflow": false,
   "note": "Placeholder is cut off. The AI-provider banner pushes the composer down to y≈310."
  },
  "container": "card with flex-wrap, gap 6, maxWidth 760. The input is flex '1 1 200px' with minWidth 0."
 },
 "flows": [
  "Open Comms from the sidebar 'İletişim' and see the intro, the composer and the empty state",
  "Pick a recipient agent from the Alıcı select (14 options, default Yazılım Geliştirici)",
  "Type a message and watch Gönder go from disabled to enabled; clear it or use whitespace only and it is disabled again",
  "Send a message (mutating, test runner only): POST /api/messages {to,text}, the input clears, the list reloads and shows 'siz → {agent} · time · okunmadı'",
  "Error path: a failed POST or GET shows a '⚠ …' error box",
  "Narrow width: open and close the sidebar with 'Menüyü aç'; the composer wraps without horizontal scroll",
  "Live refresh: a new store event triggers a GET /api/messages reload"
 ],
 "assertions": [
  "h1 reads 'İletişim' after clicking the sidebar 'İletişim' button",
  "The Alıcı combobox has 14 options and 'developer' (Yazılım Geliştirici) is selected by default",
  "Gönder is disabled on load, with cursor not-allowed and opacity 0.45",
  "Gönder stays disabled for '   ' and '\\t' (whitespace only)",
  "Gönder becomes enabled after typing one non-whitespace character",
  "Pressing Enter in the message input does not send a POST and keeps the text",
  "With no messages, 'Henüz mesaj yok.' is visible",
  "After a successful send: the input is empty, Gönder is disabled, and a new card shows 'siz → {recipient name}' and 'okunmadı'",
  "At 375px there is no horizontal overflow (scrollWidth == 375), the select wraps above the input and button, and 'Menüyü aç' is visible",
  "If POST /api/messages fails (e.g. a mocked 500), an error box starting with '⚠' appears and the input text is kept"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/messages",
   "status": "200 (observed via resource timing; returned empty list)",
   "trigger": "mount + each new store event"
  },
  {
   "method": "POST",
   "url": "/api/messages",
   "status": null,
   "trigger": "Gönder click",
   "body": "{ to: <agentId>, text: <raw untrimmed string> }",
   "note": "not exercised (read-only analysis)"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": "observed on app load (global)"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": "observed on app load (global)"
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": "observed on app load (global)"
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": "observed on app load (global)"
  },
  {
   "method": "GET",
   "url": "/api/approvals",
   "status": "observed on app load (global)"
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": "observed on app load (global)"
  }
 ],
 "console": {
  "errors": [],
  "warnings": []
 },
 "findings": [
  "a11y: the message input has no label (placeholder only) and the recipient select has no visible label (aria-label 'Alıcı' only)",
  "UX: Enter does not send the message; only the button does",
  "Data: the text is posted untrimmed and the client sets no maxlength (a 5000-char input was accepted with Gönder enabled); the backend limit was not checked",
  "Robustness: the recipient state defaults to the hardcoded 'developer' and there is no empty-agents placeholder",
  "Narrow width: the placeholder is cut off at 375px"
 ],
 "artifacts": [
  "<scratch>/comms-375.png"
 ]
}
```
