# settings

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/ (view: settings, reached via sidebar button 'Ayarlar')",
 "sourceFile": "apps/frontend/src/ui/Settings.tsx",
 "sourceFiles": [
  "apps/frontend/src/ui/Settings.tsx",
  "apps/frontend/src/ui/AIProviders.tsx",
  "apps/frontend/src/ui/Vault.tsx",
  "apps/frontend/src/api.ts"
 ],
 "title": "Agent Space (h1 'Ayarlar', subtitle 'AI sağlayıcı anahtarları, klasör izinleri, güvenlik', status pill 'Canlı')",
 "urlAfterNavigation": "http://localhost:8799/ (hash token is consumed; no URL change when switching views)",
 "requiresAuth": true,
 "authFailed": false,
 "authNotes": "TokenGate. Open devUrl with '#token=<token>'; the app stores it in sessionStorage 'as_token' and sends it as header 'X-Agent-Space-Token'. A 401 on any api() call clears the token and reloads the page. Lands on the Office view; then getByRole('button', { name: 'Ayarlar', exact: true }).",
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (single token user)",
 "landmarks": [
  "navigation 'Ana menü' (sidebar; also holds 'Kilitle (token'ı unut)' and the 'Backend bağlı' indicator)",
  "banner (h1 'Ayarlar')",
  "main"
 ],
 "sectionOrder": [
  "Intro paragraph",
  "Arayüz dili (LanguageCard)",
  "AI Sağlayıcıları (info card, then Claude sign-in card, then 4 API-key cards)",
  "Anahtar kasası (VaultCard)",
  "Güvenlik",
  "İzin verilen klasörler",
  "Denetim kaydı"
 ],
 "observedState": {
  "providers": [
   {
    "id": "claude_account",
    "label": "Claude hesabıyla giriş (anahtarsız)",
    "signin": true,
    "has_key": false,
    "verified": false
   },
   {
    "id": "openai",
    "label": "OpenAI",
    "has_key": false,
    "keyUrl": "https://platform.openai.com/api-keys"
   },
   {
    "id": "gemini",
    "label": "Google Gemini",
    "has_key": false,
    "keyUrl": "https://aistudio.google.com/apikey"
   },
   {
    "id": "anthropic",
    "label": "Anthropic Claude",
    "has_key": false,
    "keyUrl": "https://console.anthropic.com/settings/keys"
   },
   {
    "id": "openrouter",
    "label": "OpenRouter",
    "has_key": false,
    "keyUrl": "https://openrouter.ai/keys"
   }
  ],
  "claudeSignin": {
   "installed": false,
   "signed_in": false,
   "installKeys": [
    "brew",
    "curl",
    "windows"
   ],
   "chip": "ant kurulu değil",
   "claudeCodeNote": "(Claude Code bu bilgisayarda kurulu)."
  },
  "vault": {
   "backend": "file",
   "os_available": true,
   "file_backup_present": false,
   "visibleButton": "Ana anahtarı işletim sistemi kasasına taşı (enabled)"
  },
  "roots": [
   {
    "path": "<scratchpad>/work",
    "level": 2
   }
  ],
  "auditLinesRendered": 20,
  "language": "tr (html lang='tr')"
 },
 "elements": {
  "forms": [
   {
    "id": "allowed-folder-add",
    "label": "İzin verilen klasörler, add row (no <form> element; inputs plus a button)",
    "fields": [
     {
      "name": "path",
      "type": "text",
      "required": false,
      "label": null,
      "ariaLabel": null,
      "placeholder": "/tam/yol/proje-klasörü",
      "locator": "getByRole('textbox', { name: '/tam/yol/proje-klasörü' }) (the accessible name comes only from the placeholder)",
      "validations": [
       "No client-side validation. The server decides. Errors show via <Err> under the section (setErr(e.message) from the response 'detail')."
      ],
      "sampleValid": "<an existing absolute dir, e.g. a fresh temp dir inside the scratchpad>",
      "sampleInvalid": "relative/path or ~/.ssh (credential dirs are documented as blocked)"
     },
     {
      "name": "level",
      "type": "select",
      "required": true,
      "ariaLabel": "Seviye",
      "default": "1",
      "options": [
       {
        "value": "1",
        "text": "1 · OKUMA"
       },
       {
        "value": "2",
        "text": "2 · YAZMA"
       },
       {
        "value": "3",
        "text": "3 · ÇALIŞTIRMA"
       }
      ],
      "validations": [
       "Level 4 (admin) is never offered (UI copy says so)"
      ],
      "sampleValid": "1",
      "sampleInvalid": "n/a (fixed options)"
     }
    ],
    "submit": {
     "label": "İzin ver",
     "destructive": false,
     "enabledWhenEmpty": true,
     "request": "POST /api/roots {path, level}",
     "onSuccess": "clears the path, reloads roots and audit"
    },
    "notProbed": "Not submitted (no root changes allowed). Even an empty-path submit sends a real POST."
   },
   {
    "id": "provider-key-<id>",
    "label": "One card per provider: OpenAI, Google Gemini, Anthropic Claude, OpenRouter",
    "fields": [
     {
      "name": "api_key",
      "type": "password (switches to text when Göster is on)",
      "ariaLabel": "<label> API anahtarı (e.g. 'OpenAI API anahtarı')",
      "required": false,
      "autocomplete": "off",
      "spellcheck": false,
      "maxLength": null,
      "placeholder": "API anahtarınızı yapıştırın (when has_key: 'Yeni anahtar (değiştirmek için)')",
      "validations": [
       "Kaydet stays disabled while key.trim() is empty (verified: whitespace only means disabled, any text means enabled, cleared means disabled)",
       "Kaydet is also disabled while any action on the card is busy"
      ],
      "sampleValid": "sk-test-FAKE-0000 (fake; never submit)",
      "sampleInvalid": "'   ' (whitespace only, Kaydet stays disabled)"
     },
     {
      "name": "default_model",
      "type": "select",
      "ariaLabel": "<label> varsayılan model",
      "disabledWhen": "the models list is empty (always, with no key)",
      "placeholderOption": "Önce bağlantıyı test edin (not verified) / Modeller yükleniyor… (verified, still loading) / Varsayılan model seçin",
      "onChange": "PUT /api/ai-providers/{id} {default_model}"
     }
    ],
    "submit": {
     "label": "Kaydet",
     "destructive": false,
     "request": "PUT /api/ai-providers/{id} {api_key}",
     "successNote": "Anahtar şifreli kaydedildi. Şimdi bağlantıyı test edin."
    },
    "notProbed": "No save, test or delete was done (safety)."
   }
  ],
  "standaloneInputs": [
   {
    "label": "Arayüz dili",
    "type": "select",
    "ariaLabel": "Arayüz dili",
    "options": [
     {
      "value": "tr",
      "text": "Türkçe",
      "selected": true
     },
     {
      "value": "en",
      "text": "English"
     }
    ],
    "effect": "Client-side language switch (useLang). Not changed during analysis."
   },
   {
    "label": "Seviye (per existing root)",
    "type": "select",
    "ariaLabel": "Seviye",
    "options": [
     "1 · OKUMA",
     "2 · YAZMA",
     "3 · ÇALIŞTIRMA"
    ],
    "effect": "Fires immediately on change: POST /api/roots {path, level}. Not changed.",
    "note": "Same aria-label 'Seviye' as the add-row select. Use nth()/row scoping."
   },
   {
    "label": "Claude varsayılan model",
    "type": "select",
    "ariaLabel": "Claude varsayılan model",
    "renderedWhen": "Claude account is signed_in only (not rendered now)",
    "effect": "PUT /api/ai-providers/claude_account {default_model}"
   }
  ],
  "buttons": [
   {
    "label": "Kontrol et",
    "section": "Claude sign-in card",
    "class": "ghost-btn",
    "destructive": false,
    "readOnly": true,
    "request": "GET /api/claude-signin/status (plus POST /api/ai-providers/claude_account/test if signed_in)",
    "probed": "Clicked: 200, chip stayed 'ant kurulu değil', no error"
   },
   {
    "label": "Claude ile giriş yap",
    "section": "Claude sign-in card",
    "class": "primary-btn",
    "renderedWhen": "installed && !signed_in (NOT rendered now because ant is not installed)",
    "destructive": false,
    "sideEffect": "POST /api/claude-signin/login opens a browser login, then polls status every 2s for about 3 min. Busy label: 'Tarayıcıda giriş bekleniyor…'. NEVER CLICK."
   },
   {
    "label": "Göster / Gizle",
    "section": "each provider key card",
    "destructive": false,
    "ariaPressed": true,
    "probed": "Göster: aria-pressed=false and type=password. After click: label 'Gizle', aria-pressed=true, type=text. Click again goes back."
   },
   {
    "label": "Kaydet",
    "section": "each provider key card",
    "destructive": false,
    "disabledWhen": "!key.trim() || busy"
   },
   {
    "label": "Bağlantıyı test et",
    "section": "each provider key card",
    "destructive": false,
    "disabledWhen": "!has_key || busy (disabled now)",
    "busyLabel": "Test ediliyor…",
    "request": "POST /api/ai-providers/{id}/test",
    "successNote": "Bağlantı başarılı: N model erişilebilir."
   },
   {
    "label": "Anahtarı sil",
    "section": "each provider key card",
    "destructive": true,
    "disabledWhen": "!has_key || busy (disabled now)",
    "confirm": "window.confirm('<label> anahtarı silinsin mi? Bu sağlayıcıyı kullanan ajanların yapılandırması da temizlenir ve çevrimdışı olurlar.')",
    "request": "DELETE /api/ai-providers/{id}",
    "successNote": "Anahtar silindi[, N ajanın yapılandırması temizlendi]."
   },
   {
    "label": "Ana anahtarı işletim sistemi kasasına taşı",
    "section": "Anahtar kasası",
    "destructive": true,
    "renderedWhen": "backend==='file' (disabled if !os_available or busy). Enabled now.",
    "confirm": "window.confirm(t('vault.confirmToOs'))",
    "request": "POST /api/secrets/migrate {target:'os'}. NEVER CLICK."
   },
   {
    "label": "(vault.toFile)",
    "section": "Anahtar kasası",
    "renderedWhen": "backend==='os' (not rendered now)",
    "destructive": true,
    "confirm": "vault.confirmToFile",
    "request": "POST /api/secrets/migrate {target:'file'}"
   },
   {
    "label": "(vault.deleteBackup)",
    "section": "Anahtar kasası",
    "renderedWhen": "backend==='os' && file_backup_present (not rendered now)",
    "destructive": true,
    "confirm": "vault.confirmDelete",
    "request": "DELETE /api/secrets/file-backup"
   },
   {
    "label": "Denetim kaydı bütünlüğünü doğrula",
    "section": "Güvenlik",
    "destructive": false,
    "readOnly": true,
    "request": "GET /api/audit/verify",
    "probed": "Clicked: 200, inline result '✔ 21 kayıt zincirli, değişiklik izi yok' (green, var(--ok)). Failure format: '✘ zincir {broken_at}. kayıtta bozuk' (var(--err))."
   },
   {
    "label": "Erişim token'ını yenile",
    "section": "Güvenlik",
    "style": "danger",
    "destructive": true,
    "confirm": "window.confirm(\"Erişim token'ı yenilensin mi? Eskisi hemen geçersiz olur.\")",
    "request": "POST /api/auth/rotate. On success it saves the new token to sessionStorage and shows 'Yeni token bu sekmede ve ~/.agent-space/token dosyasında saklandı…'. NEVER CLICK (locks out other agents). Only the confirm-dismiss path is safe to test, and only with a dialog handler that dismisses."
   },
   {
    "label": "İzin ver",
    "section": "İzin verilen klasörler",
    "destructive": false,
    "enabledWhenEmpty": true
   },
   {
    "label": "İzni kaldır",
    "section": "İzin verilen klasörler (per root row)",
    "style": "danger",
    "destructive": true,
    "confirm": "NONE (deletes at once)",
    "request": "DELETE /api/roots?path=<encoded>"
   },
   {
    "label": "Kilitle (token'ı unut)",
    "section": "sidebar",
    "destructive": true,
    "note": "Out of scope. NEVER CLICK."
   }
  ],
  "links": [
   {
    "label": "Anahtar nereden alınır ↗",
    "href": "https://platform.openai.com/api-keys",
    "target": "_blank",
    "rel": "noreferrer noopener"
   },
   {
    "label": "Anahtar nereden alınır ↗",
    "href": "https://aistudio.google.com/apikey",
    "target": "_blank"
   },
   {
    "label": "Anahtar nereden alınır ↗",
    "href": "https://console.anthropic.com/settings/keys",
    "target": "_blank"
   },
   {
    "label": "Anahtar nereden alınır ↗",
    "href": "https://openrouter.ai/keys",
    "target": "_blank"
   }
  ],
  "modals": [
   {
    "id": "native-confirm",
    "title": "window.confirm dialogs (no DOM modal library)",
    "triggers": [
     "Anahtarı sil",
     "Erişim token'ını yenile",
     "vault migrate (to OS / to file)",
     "vault delete backup"
    ],
    "elements": {},
    "testingNote": "Register page.on('dialog', d => d.dismiss()) BEFORE clicking. Dismissing must send no request."
   }
  ],
  "statusIndicators": [
   {
    "id": "claude-signin-chip",
    "selector": ".signin-card .chip (second chip)",
    "states": [
     "Kontrol ediliyor… (st===null)",
     "Bağlı[ · workspace] (class ok)",
     "Giriş yapılmadı",
     "ant kurulu değil (class warn), the current state"
    ]
   },
   {
    "id": "claude-static-chip",
    "text": "API anahtarı gerekmez",
    "class": "chip ok"
   },
   {
    "id": "claude-install-block",
    "selector": ".signin-card .install",
    "renderedWhen": "!installed",
    "codes": [
     "brew install anthropics/tap/ant",
     "curl -fsSL https://platform.claude.com/install/ant.sh | sh",
     "Windows: github.com/anthropics/anthropic-cli/releases › ant_<sürüm>_windows_amd64.zip içindeki ant.exe'yi PATH'teki bir klasöre koyun"
    ]
   },
   {
    "id": "provider-status",
    "text": "● Anahtar yok | ● Bağlı ✔ | ● Hata | ● Test edilmedi",
    "current": "Anahtar yok (all 4)"
   },
   {
    "id": "provider-masked-key",
    "renderedWhen": "has_key (mono, shows masked_key)"
   },
   {
    "id": "provider-last-error",
    "text": "Son test: <last_error>",
    "renderedWhen": "has_key && last_error && no note or err"
   },
   {
    "id": "vault-current",
    "text": "Şu an: ana anahtar dosyada (<path>/secret.key, izin 0600); işletim sistemi kasası kullanılabilir"
   },
   {
    "id": "vault-unavailable-warning",
    "renderedWhen": "!os_available && backend==='file' (not rendered now)"
   },
   {
    "id": "roots-empty",
    "text": "Henüz izin verilmiş klasör yok.",
    "renderedWhen": "roots.length===0"
   }
  ],
  "tabs": [],
  "tables": [
   {
    "id": "allowed-roots-list",
    "type": "flex rows, not a table",
    "columns": [
     "path (mono)",
     "Seviye select",
     "İzni kaldır"
    ],
    "sortable": false,
    "filterable": false,
    "pagination": false,
    "rowActions": [
     "change level (instant POST)",
     "İzni kaldır (instant DELETE, no confirm)"
    ],
    "currentRows": 1
   },
   {
    "id": "audit-log",
    "type": "mono div list, max-height 320px, overflow auto",
    "columns": [
     "time (toLocaleTimeString)",
     "[actor]",
     "action",
     "target (max 90 chars)",
     "→ outcome"
    ],
    "source": "GET /api/audit?limit=60",
    "sortable": false,
    "pagination": false,
    "currentRows": 20,
    "observedActions": [
     "fs.list",
     "fs.mkdir",
     "project.add",
     "project.assign",
     "task.queue",
     "task.cancel",
     "root.grant",
     "auth.failed (actor unknown, outcome denied)"
    ],
    "refresh": "Reloads only after a roots action (wrap → load). Verify does not refresh it."
   }
  ]
 },
 "flows": [
  "Open Settings from the sidebar and check that every section renders in order (language, AI providers, vault, Güvenlik, allowed folders, audit log)",
  "Claude keyless card: chip shows install state. With ant missing, the install block shows brew/curl/windows commands and 'Claude ile giriş yap' is hidden. 'Kontrol et' re-checks status read-only",
  "Provider key card: type a fake key, toggle Göster/Gizle (type and aria-pressed), check that Kaydet enables only for non-whitespace input, clear the field (do not save)",
  "Provider key card with no key: 'Bağlantıyı test et', model select and 'Anahtarı sil' are disabled, and the model placeholder is 'Önce bağlantıyı test edin'",
  "Save, test, choose model and delete a provider key (mutating; needs a throwaway instance or mocked PUT/POST/DELETE /api/ai-providers/*)",
  "Grant a folder: path + level, then 'İzin ver' (mutating; use a temp dir and clean up, or mock POST /api/roots); error path shows <Err> text",
  "Change an existing root's level (instant POST) and revoke it with 'İzni kaldır' (instant DELETE, no confirm)",
  "Verify audit chain: click it and see the green '✔ N kayıt zincirli, değişiklik izi yok'",
  "Token rotation confirm-cancel path only: dismiss the confirm and check no POST /api/auth/rotate is sent",
  "Vault: shows the current backend detail. Migrate button opens a confirm; dismiss it, no POST /api/secrets/migrate",
  "Language select switches the UI between Türkçe and English (reversible; use an isolated context)"
 ],
 "assertions": [
  "h1 'Ayarlar' is visible inside the banner after clicking the sidebar 'Ayarlar' button",
  "combobox 'Arayüz dili' has options Türkçe (selected) and English",
  "Exactly one '.signin-card' plus 4 provider cards (OpenAI, Google Gemini, Anthropic Claude, OpenRouter), with the text '…ya da bir sağlayıcının API anahtarını ekleyin:' between them",
  "With ant not installed: chip 'ant kurulu değil', the install block lists 'brew install anthropics/tap/ant', and there is no 'Claude ile giriş yap' button",
  "Clicking 'Kontrol et' sends GET /api/claude-signin/status 200 and shows no error text",
  "textbox 'OpenAI API anahtarı' has type=password, autocomplete=off and spellcheck=false",
  "Kaydet is disabled for '' and for '   ', and enabled for 'sk-fake…'",
  "Göster has aria-pressed=false. After click the button reads 'Gizle', aria-pressed=true and the input type=text",
  "With has_key=false: 'Bağlantıyı test et', '<label> varsayılan model' and 'Anahtarı sil' are disabled",
  "Each 'Anahtar nereden alınır ↗' link has the provider's key URL, target=_blank and rel 'noreferrer noopener'",
  "Clicking 'Denetim kaydı bütünlüğünü doğrula' sends GET /api/audit/verify 200 and shows text matching /✔ \\d+ kayıt zincirli, değişiklik izi yok/",
  "Audit log container is at most 320px tall, scrolls, and shows at most 60 lines in the format 'HH:MM:SS [actor] action target → outcome'",
  "Allowed-folder add row: path textbox (placeholder '/tam/yol/proje-klasörü'), 'Seviye' select defaulting to '1 · OKUMA', and 'İzin ver'",
  "Each existing root row shows its path, a 'Seviye' select set to its level, and 'İzni kaldır'",
  "Dismissing the 'Erişim token'ını yenile' confirm sends no POST /api/auth/rotate",
  "Vault shows the 'Şu an: …' detail. Dismissing the migrate confirm sends no POST /api/secrets/migrate"
 ],
 "findings": [
  "a11y: the allowed-folder path input has no label or aria-label; its accessible name comes only from the placeholder",
  "a11y: two comboboxes share the aria-label 'Seviye' (one per root row plus the add row), so they are ambiguous to screen readers and locators",
  "UX: 'İzin ver' stays enabled with an empty path, so a request is sent and only the server rejects it",
  "Safety: 'İzni kaldır' revokes a folder at once with no confirm, unlike the other destructive actions",
  "The audit log does not refresh after audit verification or token rotation, only after roots actions"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "note": "called several times (FirstRunBanner + AIProviders)"
  },
  {
   "method": "GET",
   "url": "/api/secrets/backend",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/roots",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/audit?limit=60",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/runtimes",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/claude-signin/status",
   "status": 200,
   "note": "on mount and on Kontrol et"
  },
  {
   "method": "GET",
   "url": "/api/audit/verify",
   "status": 200,
   "note": "on button click"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "note": "app shell, from the Office landing"
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200,
   "note": "app shell"
  },
  {
   "method": "GET",
   "url": "/api/approvals?status=pending",
   "status": 200,
   "note": "app shell"
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200,
   "note": "app shell"
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200,
   "note": "app shell"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers/{id}/models",
   "status": null,
   "note": "not called (no key verified, Claude not signed in)"
  },
  {
   "method": "POST",
   "url": "/api/roots",
   "status": null,
   "note": "mutating, not called"
  },
  {
   "method": "DELETE",
   "url": "/api/roots?path=",
   "status": null,
   "note": "mutating, not called"
  },
  {
   "method": "PUT",
   "url": "/api/ai-providers/{id}",
   "status": null,
   "note": "mutating, not called"
  },
  {
   "method": "DELETE",
   "url": "/api/ai-providers/{id}",
   "status": null,
   "note": "mutating, not called"
  },
  {
   "method": "POST",
   "url": "/api/ai-providers/{id}/test",
   "status": null,
   "note": "not called"
  },
  {
   "method": "POST",
   "url": "/api/claude-signin/login",
   "status": null,
   "note": "forbidden, not called"
  },
  {
   "method": "POST",
   "url": "/api/auth/rotate",
   "status": null,
   "note": "forbidden, not called"
  },
  {
   "method": "POST",
   "url": "/api/secrets/migrate",
   "status": null,
   "note": "forbidden, not called"
  },
  {
   "method": "DELETE",
   "url": "/api/secrets/file-backup",
   "status": null,
   "note": "forbidden, not called"
  }
 ],
 "console": {
  "errors": [],
  "warnings": []
 },
 "dialogsSeen": [],
 "harnessNotes": [
  "The Playwright MCP browser is shared. browser.contexts() shows several other agents' contexts. globalThis does not persist between browser_run_code calls, but a property set on a BrowserContext object does (e.g. ctx.__mine = {...}), so you can find your own context again.",
  "setTimeout and page.waitForTimeout can fail inside browser_run_code ('setTimeout is not defined'). Sleep through the page instead: p.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms).",
  "My analysis contexts were closed at the end. Nothing was mutated: no saves, deletes, tests, root changes, language change, rotation, login or migration."
 ]
}
```
