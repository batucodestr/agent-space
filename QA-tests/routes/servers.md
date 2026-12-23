# servers

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/ (view: servers, reached via sidebar button 'Sunucular')",
 "sourceFile": "apps/frontend/src/ui/Servers.tsx",
 "title": "Agent Space",
 "pageHeading": "Sunucular (h1 in banner) + subtitle 'SSH ve VPS bağlantıları' + live badge 'Canlı'",
 "requiresAuth": true,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "token-holder (TokenGate via #token= hash; URL hash is stripped after load, final URL http://localhost:8799/)",
 "navigation": "Load devUrl with the #token= hash, wait ~3s (lands on Office), click getByRole('button', { name: 'Sunucular', exact: true }). No URL change: SPA view switch.",
 "landmarks": [
  "navigation 'Ana menü' (sidebar)",
  "banner (h1 Sunucular)",
  "status (AI provider callout with button 'AI sağlayıcısı ekle', shown because no provider is configured)",
  "main"
 ],
 "elements": {
  "forms": [
   {
    "id": "server-add",
    "label": "Sunucu ekle",
    "isRealFormElement": false,
    "notes": "This is not a <form>: document.querySelectorAll('form').length === 0 and there are no <label> elements. Pressing Enter in a field does nothing (verified: no network request). Submission only happens by clicking 'Sunucuyu ekle'. No field has an id, name, required, maxlength or pattern. The accessible name of each text field comes from its placeholder. The card is capped at max-width 640px.",
    "fields": [
     {
      "name": "name",
      "locator": "getByPlaceholder('ad', { exact: true })",
      "type": "text",
      "required": false,
      "label": null,
      "placeholder": "ad",
      "default": "",
      "validations": [
       "none client-side; server-side errors surface via <Err> below the submit button"
      ],
      "sampleValid": "qa-test-sunucu",
      "sampleInvalid": ""
     },
     {
      "name": "host",
      "locator": "getByPlaceholder('adres veya IP')",
      "type": "text",
      "required": false,
      "label": null,
      "placeholder": "adres veya IP",
      "default": "",
      "validations": [
       "none client-side"
      ],
      "sampleValid": "192.0.2.10",
      "sampleInvalid": ""
     },
     {
      "name": "port",
      "locator": "getByPlaceholder('port', { exact: true })",
      "type": "text (not number)",
      "required": false,
      "label": null,
      "placeholder": "port",
      "default": "22",
      "width": "fixed 70px",
      "validations": [
       "none client-side: accepts 'abc' (verified). On submit it is sent as +f.port, so 'abc' becomes NaN, which is serialized as null in JSON"
      ],
      "sampleValid": "2222",
      "sampleInvalid": "abc"
     },
     {
      "name": "username",
      "locator": "getByPlaceholder('kullanıcı adı (root değil)')",
      "type": "text",
      "required": false,
      "label": null,
      "placeholder": "kullanıcı adı (root değil)",
      "default": "",
      "validations": [
       "placeholder advises not using root; no client-side enforcement (any server-side rejection is unverified)"
      ],
      "sampleValid": "deploy",
      "sampleInvalid": "root"
     },
     {
      "name": "auth_type",
      "locator": "getByRole('combobox', { name: 'Kimlik doğrulama türü' })",
      "type": "select",
      "required": true,
      "label": "aria-label 'Kimlik doğrulama türü'",
      "default": "password",
      "options": [
       {
        "value": "password",
        "text": "parola"
       },
       {
        "value": "key",
        "text": "özel anahtar"
       },
       {
        "value": "agent",
        "text": "ssh-agent"
       }
      ],
      "conditional": "password shows the 'parola' field; key shows the key path input and the key textarea; agent shows no extra fields",
      "sampleValid": "agent",
      "sampleInvalid": null
     },
     {
      "name": "max_level",
      "locator": "getByRole('combobox', { name: 'Yetki sınırı' })",
      "type": "select",
      "required": true,
      "label": "aria-label 'Yetki sınırı'",
      "default": "1",
      "options": [
       {
        "value": "1",
        "text": "sınır: salt okuma"
       },
       {
        "value": "2",
        "text": "sınır: okuma+yazma"
       },
       {
        "value": "3",
        "text": "sınır: çalıştırma"
       }
      ],
      "sampleValid": "1",
      "sampleInvalid": null
     },
     {
      "name": "password",
      "visibleWhen": "auth_type=password",
      "locator": "getByPlaceholder('parola', { exact: true })",
      "type": "password",
      "autocomplete": "off",
      "required": false,
      "label": null,
      "placeholder": "parola",
      "default": "",
      "validations": [
       "none client-side"
      ],
      "sampleValid": "FAKE-test-only-pw",
      "sampleInvalid": ""
     },
     {
      "name": "key_path",
      "visibleWhen": "auth_type=key",
      "locator": "getByPlaceholder(/özel anahtar yolu/)",
      "type": "text (monospace)",
      "required": false,
      "label": null,
      "placeholder": "bu makinedeki özel anahtar yolu, ör. ~/.ssh/id_ed25519",
      "default": "",
      "validations": [
       "only sent when private_key is empty (private_key takes precedence)"
      ],
      "sampleValid": "~/.ssh/fake_test_key",
      "sampleInvalid": ""
     },
     {
      "name": "private_key",
      "visibleWhen": "auth_type=key",
      "locator": "page.locator('main textarea')",
      "type": "textarea (60px tall, monospace)",
      "required": false,
      "label": null,
      "placeholder": "…ya da özel anahtarı yapıştırın (şifreli saklanır)",
      "default": "",
      "validations": [
       "if non-empty it is sent instead of key_path"
      ],
      "sampleValid": "FAKE-KEY-TEXT",
      "sampleInvalid": ""
     }
    ],
    "conditionalBehaviourVerified": [
     "password to key: the parola input is removed; key path input and textarea appear",
     "key to agent: both key fields are removed; no credential field is shown",
     "agent to password: the parola input reappears and still holds the value typed earlier, because state is kept in f and not cleared",
     "password to key again: key_path and private_key reappear with their earlier values"
    ],
    "payloadShape": "POST /api/servers { name, host, port:+port, username, auth_type, max_level:+max_level, password? (only for password), private_key | key_path (only for key) }. On success the form resets to empty (port back to 22) and the list reloads. On error the message is shown in <Err> below the button.",
    "submit": {
     "label": "Sunucuyu ekle",
     "destructive": false,
     "mutates": true,
     "note": "NOT clicked (inventory only)"
    }
   }
  ],
  "buttons": [
   {
    "label": "Sunucuyu ekle",
    "destructive": false,
    "action": "POST /api/servers",
    "clicked": false
   },
   {
    "label": "Tailscale cihazlarını bul",
    "destructive": false,
    "action": "GET /api/discovery/tailscale, then renders a result block below",
    "clicked": true,
    "observedResult": "status 200, text 'tailscale CLI bulunamadı.' (available=false)"
   },
   {
    "label": "~/.ssh/config sunucularını oku",
    "destructive": false,
    "action": "GET /api/discovery/ssh-config, then renders the list below",
    "clicked": true,
    "observedResult": "status 200, one entry of the form '<alias> → <user>@<host>:<port>' (the user field was root; host redacted here)"
   },
   {
    "label": "AI sağlayıcısı ekle",
    "scope": "global status callout, not part of the Servers view",
    "destructive": false,
    "clicked": false
   }
  ],
  "serverCardButtons_fromSource_notRendered": [
   {
    "label": "Sunucu anahtarını getir / Sunucu anahtarını yeniden doğrula (when pinned_fp is set)",
    "action": "POST /api/servers/{id}/probe, then shows a fingerprint panel",
    "destructive": false
   },
   {
    "label": "Bağlantıyı dene",
    "action": "GET /api/servers/{id} then POST /api/servers/{id}/check, then reload",
    "destructive": false
   },
   {
    "label": "select aria-label 'Sunucu yetki sınırı' (1 salt okuma / 2 okuma+yazma / 3 çalıştırma)",
    "action": "PUT /api/servers/{id} {max_level} immediately on change",
    "destructive": false
   },
   {
    "label": "Projeleri bul",
    "disabledWhen": "roots.length === 0",
    "action": "GET /api/servers/{id}/projects/discover",
    "destructive": false
   },
   {
    "label": "Kaldır",
    "destructive": true,
    "confirm": "native window.confirm('<name> kaldırılsın mı? Saklanan kimlik bilgileri silinir.')",
    "action": "DELETE /api/servers/{id}"
   },
   {
    "label": "Bu anahtara güven (inside the fingerprint panel)",
    "action": "POST /api/servers/{id}/trust {fingerprint}",
    "extra": "a red warning '⚠ kayıtlı anahtardan farklı …' appears when pinned_fp differs from the probed fp"
   },
   {
    "label": "İzin ver (roots row: path input placeholder '/srv/projem (asla / ya da tüm ev klasörü değil)' + unlabeled select 1 okuma/2 yazma/3 çalıştırma)",
    "action": "POST /api/servers/{id}/roots {path, level}"
   },
   {
    "label": "link 'izni kaldır' per root (an <a> with no href)",
    "destructive": true,
    "confirm": "none",
    "action": "DELETE /api/servers/{id}/roots?path="
   },
   {
    "label": "link 'kaydet' per discovered project (an <a> with no href)",
    "action": "POST /api/servers/{id}/projects {path,name}; the row then shows '✔ kayıtlı'"
   }
  ],
  "links": [],
  "modals": [
   {
    "id": "native-confirm-server-remove",
    "type": "window.confirm (not a DOM dialog)",
    "title": "<name> kaldırılsın mı? Saklanan kimlik bilgileri silinir.",
    "trigger": "Kaldır on a server card",
    "observed": false,
    "note": "No server cards exist, so it could not be opened"
   }
  ],
  "tabs": [],
  "tables": [],
  "lists": [
   {
    "id": "server-cards",
    "observedState": "empty: shows 'Henüz sunucu yok.'",
    "cardShape_fromSource": "status dot (online=--ok, error=--err, else --text-3) + bold name + mono 'user@host:port' + right text '<çevrimiçi|hata|çevrimdışı|bilinmiyor> · sınır S<max_level> · N proje · N aktif ajan · N çalıştırma'; fingerprint line 'sunucu anahtarı <fp>' or warning 'sunucu anahtarına henüz güvenilmedi'; when info.hostname is set, a 4-column metrics grid (Sunucu/hostname+os, CPU (n çekirdek, yük bazlı) %, Bellek %, Disk / % + ip) using live store.serverMetrics[id] in place of s.info; 'son hata: …' when last_error is set; button row (flex-wrap); 'Bu sunucuda izin verilen klasörler' + root rows 'path · L<level>'; add-root row; discovered projects list ('İzin verilen klasörlerde git projesi bulunamadı.' when empty); <Err>"
   },
   {
    "id": "tailscale-results",
    "renderStates": [
     "'tailscale CLI bulunamadı.' (observed)",
     "'tailscale çalışmıyor. <error>'",
     "'Cihaz yok.'",
     "peer rows '● |○ <name> <ip> <os>' (online in green); clicking a row fills host = ips[0] or name, and name = host_name"
    ],
    "a11y": "the rows are clickable <div>s with no role and no tabindex, so they cannot be reached by keyboard"
   },
   {
    "id": "ssh-config-results",
    "renderStates": [
     "'Sunucu bulunamadı.'",
     "rows '<alias> → <user|?>@<host>:<port>' in --info colour (observed: 1 row)"
    ],
    "rowClick": "replaces the whole form: name=alias, host, port, username (or ''), auth_type = key if identity_file else password, key_path = identity_file. Not clicked, per scope",
    "a11y": "clickable <div>s, tabIndex -1, no role, so they cannot be reached by keyboard"
   }
  ]
 },
 "responsive": {
  "checkedWidths": [
   1280,
   768,
   480,
   375,
   320
  ],
  "horizontalOverflow": "none at any width (scrollWidth equals clientWidth)",
  "wrapping": {
   "1280/768": "row 1: ad | adres veya IP | port; row 2: kullanıcı adı | auth select | limit select; then a full-width parola field; discovery buttons on one line",
   "480": "row 2 wraps: the limit select moves to its own line; discovery buttons stay on one line",
   "375": "port wraps under ad + adres; the limit select is on its own line; the discovery buttons stack",
   "320": "every field is on its own line except adres + port; buttons stacked; the sidebar collapses to a hamburger"
  }
 },
 "flows": [
  "Open the Servers view from the sidebar and see the intro text plus the empty state 'Henüz sunucu yok.'",
  "Switch auth type parola / özel anahtar / ssh-agent and check that the conditional fields appear and disappear",
  "Confirm that values typed under one auth type persist after switching away and back",
  "Fill the add-server form with fake data and submit (mutating: use a throwaway instance and remove the server afterwards)",
  "Submit the add-server form empty and check that the server error appears in <Err>",
  "Run Tailscale discovery and check one of the result states",
  "Read ~/.ssh/config and check the result list; clicking a row prefills the form (no submit)",
  "Server card actions (need a seeded server): probe fingerprint and trust, test the connection, change the limit, add and remove a root folder, find and register projects, remove the server through the native confirm (cancel path)",
  "Responsive: the form wraps without horizontal overflow down to 320px"
 ],
 "assertions": [
  "Sidebar 'Sunucular' click shows h1 'Sunucular' and the text 'Henüz sunucu yok.' when GET /api/servers returns []",
  "The add-server card shows a bold 'Sunucu ekle', port defaults to '22', auth defaults to 'password' and the limit defaults to '1'",
  "With auth=password exactly one input[type=password] with placeholder 'parola' and autocomplete=off is visible",
  "With auth=key the key path input and the textarea are visible and the parola input is gone",
  "With auth=agent none of the parola, key path or textarea fields are visible",
  "Pressing Enter in any field sends no network request",
  "'Tailscale cihazlarını bul' fires GET /api/discovery/tailscale and renders one of: 'tailscale CLI bulunamadı.' / 'tailscale çalışmıyor.' / 'Cihaz yok.' / peer rows",
  "'~/.ssh/config sunucularını oku' fires GET /api/discovery/ssh-config and renders 'Sunucu bulunamadı.' or alias rows formatted '<alias> → <user>@<host>:<port>'",
  "Clicking an ssh-config row prefills name/host/port/username and sets auth_type to key when an identity_file exists",
  "On a successful add (seeded), the form resets and a server card appears with the warning 'sunucu anahtarına henüz güvenilmedi'",
  "'Projeleri bul' is disabled while the server has no allowed roots",
  "No horizontal scroll at 375px and 320px"
 ],
 "findings": [
  "Port has no client-side validation and is type=text. A non-numeric value is sent as NaN, which becomes null in JSON. The server response to this is unverified.",
  "Text inputs have no <label> or aria-label; the placeholder is the only accessible name.",
  "The discovery result rows (Tailscale peers, ssh-config hosts) are clickable <div>s with no role or tabindex, so they are keyboard-inaccessible.",
  "The root 'izni kaldır' and project 'kaydet' links are <a> elements with no href, so they are not keyboard-focusable; 'izni kaldır' deletes without confirmation.",
  "The ssh-config row prefill can set username to root, contradicting the placeholder hint 'root değil'. There is no client-side warning.",
  "The add-root select in server cards has no aria-label (the limit select does have one)."
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200,
   "note": "returned an empty list"
  },
  {
   "method": "GET",
   "url": "/api/discovery/tailscale",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/discovery/ssh-config",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "note": "global shell"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "note": "global shell"
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200,
   "note": "global shell"
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "note": "global shell"
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200,
   "note": "global shell"
  }
 ],
 "console": {
  "errors": [],
  "warnings": []
 },
 "safetyLog": "No server was added, edited, checked, probed, trusted or deleted, and no discovery result was applied. Only fake values were typed and they were cleared afterwards; nothing was submitted. Lock and shutdown buttons were not touched.",
 "housekeepingNote": "My first browser_run_code call created a newContext that was NOT closed: the handle did not persist between calls, and closing contexts by enumeration was blocked by auto mode because it could hit other agents' contexts. It is an idle context on the Servers view with an empty form. The second analysis context was closed properly. Screenshot at 375px: <scratch>/servers-375.png. Project memory was not written because this agent has no Write tool."
}
```
