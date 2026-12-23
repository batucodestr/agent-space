# diagnostics

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "diagnostics",
 "sourceFile": "apps/frontend/src/ui/UsageDiag.tsx",
 "exportName": "Diagnostics",
 "title": "Agent Space",
 "pageHeading": "Sistem Tanılama",
 "pageSubtitle": "Python, veritabanı, izinler ve bağlantı kontrolü",
 "requiresAuth": true,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token-gated SPA; token supplied via #token= URL hash)",
 "navigation": "Open devUrl with the #token hash. The app lands on the Office view. Click getByRole('button', { name: 'Sistem Tanılama', exact: true }) in the sidebar nav 'Ana menü'. The URL stays at '/' (there is no URL routing). The active sidebar button gets aria-current='page'.",
 "landmarks": {
  "navigation": "Ana menü. Sidebar sections: (no header) Ofis, Panel, Ajanlar, Görevler, Onaylar, İletişim; 'Üretim': İçerik Stüdyosu, Projeler, Dosyalar, Entegrasyonlar; 'Altyapı': Terminal, Sunucular, Kullanım ve Maliyet, Sistem Tanılama, Ayarlar. Footer: 'Backend bağlı' text and the 'Kilitle (token'ı unut)' button (DO NOT CLICK).",
  "banner": "h1 'Sistem Tanılama', the subtitle, and a 'Canlı' live-connection pill",
  "status": "Global onboarding banner (role=status) that asks the user to connect an AI provider, with an 'AI sağlayıcısı ekle' button. It appears because no provider is configured. It is app-level and not part of Diagnostics.",
  "main": "Intro paragraph, re-run button, error slot, and the list of check cards"
 },
 "elements": {
  "forms": [],
  "standaloneInputs": [],
  "buttons": [
   {
    "label": "Tanılamayı yeniden çalıştır",
    "loadingLabel": "Kontrol ediliyor…",
    "destructive": false,
    "disabledWhileBusy": true,
    "action": "GET /api/diagnostics. On success it replaces the list and clears the error. On failure it shows the <Err> message.",
    "locator": "getByRole('button', { name: /Tanılamayı yeniden çalıştır|Kontrol ediliyor/ })"
   },
   {
    "label": "Sistem Tanılama",
    "scope": "sidebar",
    "destructive": false,
    "opens": "view:diagnostics",
    "activeState": "aria-current=page"
   },
   {
    "label": "AI sağlayıcısı ekle",
    "scope": "global onboarding banner (out of scope for this view)",
    "destructive": false
   },
   {
    "label": "Menüyü aç",
    "scope": "mobile header (visible at widths under about 768px)",
    "destructive": false,
    "opens": "off-canvas sidebar drawer"
   },
   {
    "label": "Kilitle (token'ı unut)",
    "scope": "sidebar footer",
    "destructive": true,
    "note": "Forgets the auth token. Never click it during analysis or tests."
   }
  ],
  "links": [],
  "modals": [],
  "tabs": [],
  "tables": [],
  "checklist": {
   "container": "main > one card per check. Each card is a <b> name followed by a status span with an inline color, then a detail div, then an optional 'Öneri: <code>fix</code>' line. React key = check name.",
   "statusMap": {
    "ok": {
     "text": "✔ Tamam",
     "color": "var(--ok)"
    },
    "warn": {
     "text": "⚠ Dikkat",
     "color": "var(--warn)"
    },
    "err": {
     "text": "✘ Sorun",
     "color": "var(--err)"
    },
    "info": {
     "text": "• Bilgi",
     "color": "var(--text-3)"
    }
   },
   "observedChecks": [
    {
     "name": "Python",
     "status": "ok",
     "detail": "<python version> (<path to venv python binary>)",
     "fix": null
    },
    {
     "name": "Node.js",
     "status": "ok",
     "detail": "<node version string, e.g. vNN.N.N>",
     "fix": null
    },
    {
     "name": "FFmpeg",
     "status": "warn",
     "detail": "ffmpeg version banner; 'zoompan: var'; 'altyazı gömme (libass): yok, altyazı ayrı iz olarak eklenir'",
     "fix": "brew command to install the homebrew-ffmpeg tap build (with libass)"
    },
    {
     "name": "Git",
     "status": "ok",
     "detail": "git version <x.y.z>",
     "fix": null
    },
    {
     "name": "SSH istemcisi",
     "status": "ok",
     "detail": "OpenSSH/LibreSSL version string",
     "fix": null
    },
    {
     "name": "Veritabanı",
     "status": "ok",
     "detail": "'sqlite bağlantısı çalışıyor (<data dir>/agentspace.db)'",
     "fix": null
    },
    {
     "name": "API portu",
     "status": "ok",
     "detail": "'<loopback>:<port> dinleniyor (yalnızca bu bilgisayardan erişilebilir)'",
     "fix": null
    },
    {
     "name": "WebSocket",
     "status": "ok",
     "detail": "'<N> canlı bağlantı (arayüz açıkken en az 1 olmalı)'. N varies with the number of open UI clients.",
     "fix": null
    },
    {
     "name": "AI sağlayıcıları",
     "status": "warn",
     "detail": "'0 anahtar kayıtlı, 0 doğrulanmış (yok)'",
     "fix": "Ayarlar > AI Sağlayıcıları: add your own API key and click 'Bağlantıyı test et'"
    },
    {
     "name": "Ajan çalışma ortamı",
     "status": "warn",
     "detail": "'0/14 ajanın doğrulanmış çalışma ortamı var'",
     "fix": "On the Ajanlar page, assign a provider/model to an agent and click 'Kontrol et'"
    },
    {
     "name": "Uzak sunucular (SSH/VPS)",
     "status": "info",
     "detail": "'kayıtlı sunucu yok'",
     "fix": null
    },
    {
     "name": "Anahtar kasası",
     "status": "warn",
     "detail": "'ana anahtar dosyada (<data dir>/secret.key, izin 0600); işletim sistemi kasası kullanılabilir'",
     "fix": "Ayarlar > Anahtar kasası: move the master key to the OS keychain"
    },
    {
     "name": "Dosya izinleri",
     "status": "ok",
     "detail": "'veri klasörü <data dir> ve gizli dosyalar yalnızca size açık'",
     "fix": null
    },
    {
     "name": "Disk alanı",
     "status": "ok",
     "detail": "'<N> GB boş (<data dir>)'",
     "fix": null
    }
   ],
   "observedCounts": {
    "total": 14,
    "ok": 9,
    "warn": 4,
    "info": 1,
    "err": 0
   },
   "notes": "Statuses and detail values depend on the environment. Tests should assert the 14 check names, a status label from the map on each card, a non-empty detail, and an 'Öneri:' <code> line on every warn card. They should not assert exact versions, paths, or counts."
  }
 },
 "states": {
  "loading": "On mount the view fires GET /api/diagnostics automatically (useEffect). While pending, the button reads 'Kontrol ediliyor…' and is disabled. No cards render and there is no separate spinner or 'Yükleniyor' text. This was verified by delaying the route by 1.5s: at +300ms the button was disabled with the loading label and there were zero cards.",
  "loaded": "The button returns to 'Tanılamayı yeniden çalıştır' (enabled) and 14 cards render.",
  "rerun": "Clicking re-run immediately shows the disabled 'Kontrol ediliyor…' state, sends exactly one GET /api/diagnostics, then restores the button. The card count stays at 14.",
  "error": "With GET /api/diagnostics mocked to 500 {detail}, the <Err> component renders '⚠ <detail message>' above the list and the button re-enables. The previous results stay visible under the error: the list is not cleared on failure. A later successful re-run clears the error.",
  "narrowWidth": "At 375x812 there is no horizontal overflow (scrollWidth equals clientWidth = 375). The sidebar collapses into an off-canvas drawer behind the 'Menüyü aç' hamburger. Cards stack full width and long paths and the fix <code> wrap. The re-run button stays visible. At 768x1024 there is also no overflow."
 },
 "flows": [
  "Navigate from the Office view to Sistem Tanılama via the sidebar; the button gets aria-current=page and h1 reads 'Sistem Tanılama'",
  "Diagnostics auto-run on open: loading label and disabled button, then the checklist renders",
  "Re-run diagnostics with the button: loading state, then the refreshed list (one new GET /api/diagnostics)",
  "Read each check's name, status badge, detail, and optional 'Öneri' fix hint",
  "Error handling: a failing /api/diagnostics shows the Err message and the button recovers; the next successful run clears the error",
  "Responsive: view the checklist at mobile width with the sidebar in the hamburger drawer"
 ],
 "assertions": [
  "After clicking 'Sistem Tanılama', the h1 reads 'Sistem Tanılama' and the sidebar button has aria-current='page'",
  "Intro text starts with 'Sistem tanılama yalnızca okur'",
  "While /api/diagnostics is pending, the button text is 'Kontrol ediliyor…' and it is disabled; no check cards are rendered",
  "After load, the button text is 'Tanılamayı yeniden çalıştır' and it is enabled",
  "Exactly 14 check cards render, named: Python, Node.js, FFmpeg, Git, SSH istemcisi, Veritabanı, API portu, WebSocket, AI sağlayıcıları, Ajan çalışma ortamı, Uzak sunucular (SSH/VPS), Anahtar kasası, Dosya izinleri, Disk alanı",
  "Every card's status label is one of '✔ Tamam' | '⚠ Dikkat' | '✘ Sorun' | '• Bilgi'",
  "Every card whose API item has a non-null fix shows 'Öneri:' followed by a <code> element; ok/info cards with fix=null show no 'Öneri:'",
  "The rendered status text for each card matches the status field of the /api/diagnostics response item with the same name",
  "Clicking re-run sends exactly one GET /api/diagnostics (200) and keeps 14 cards",
  "Re-run button is disabled during the request (prevents a double submit)",
  "Mocked 500 from /api/diagnostics shows an error line prefixed with '⚠' and re-enables the button",
  "At 375px width the document has no horizontal scroll, the 'Menüyü aç' button is visible, and the re-run button is visible",
  "No console errors during a normal load or re-run"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/diagnostics",
   "status": 200,
   "note": "Called on mount and on every re-run. Returns an array of {name, status: ok|warn|err|info, detail, fix|null}."
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "note": "app shell"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200,
   "note": "app shell / onboarding banner (called multiple times)"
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
  }
 ],
 "console": {
  "errors": [
   "Only during the deliberate 500 mock: 'Failed to load resource: the server responded with a status of 500'. None during normal load or re-run."
  ],
  "warnings": []
 },
 "findings": [
  "Stale results stay on screen after a failed re-run: the error line appears above the old checklist because setR is not cleared on catch. Users may read outdated results as current. Low severity UX issue.",
  "Unknown status crash risk: ST[x.status] is indexed directly, so any status outside ok|warn|err|info from the backend would throw (reading '.c' of undefined) and blank the view. Source-level observation, not reproduced.",
  "Cards are keyed by check name; duplicate names from the backend would cause React key collisions. Source-level observation.",
  "Initial load has no text placeholder apart from the button label: the area below the button is empty until data arrives.",
  "The button has no aria-busy/aria-live, so screen readers are not told when a re-run finishes. Accessibility note."
 ],
 "testingNotes": [
  "The diagnostics endpoint is read-only, so re-running is safe.",
  "To test the loading state deterministically, delay /api/diagnostics with page.route (wait inside the handler using page.waitForTimeout, because setTimeout is unavailable in the browser_run_code sandbox).",
  "For the error state, fulfill /api/diagnostics with status 500 and JSON {detail:'...'}.",
  "Detail values contain machine-specific paths, versions, port, and live WebSocket counts. Assert structure, not exact text."
 ]
}
```
