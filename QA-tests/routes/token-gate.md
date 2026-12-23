# token-gate

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "token-gate",
 "sourceFile": "apps/frontend/src/App.tsx",
 "exportName": "TokenGate",
 "title": "Agent Space",
 "urlAfterRedirects": "http://localhost:8799/",
 "requiresAuth": false,
 "authFailed": false,
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous",
 "relatedSource": [
  "apps/frontend/src/api.ts (getToken/setToken/clearToken on sessionStorage key 'as_token'; api() clears the token and calls location.reload() on any 401)"
 ],
 "initialState": {
  "renderCondition": "App renders <TokenGate/> when sessionStorage 'as_token' is missing or empty (authed = !!getToken())",
  "accessibilitySnapshot": [
   "text: Agent Space Backend'in ilk çalıştırmada oluşturduğu erişim token'ını yapıştırın. Token ~/.agent-space/token dosyasında saklanır.",
   "textbox \"Erişim token'ı\"",
   "button \"Kilidi aç\" [disabled]",
   "text: Token yalnızca bu tarayıcı sekmesinde tutulur (sessionStorage)."
  ],
  "headings": [],
  "landmarks": [],
  "breadcrumbs": [],
  "containers": ".gate > .gate-card",
  "brand": "Agent Space (box icon), not a link",
  "helpText": "Backend'in ilk çalıştırmada oluşturduğu erişim token'ını yapıştırın. Token ~/.agent-space/token dosyasında saklanır.",
  "note": "Token yalnızca bu tarayıcı sekmesinde tutulur (sessionStorage).",
  "sessionStorageOnLoad": "{}",
  "initialFocus": "token input has autoFocus (document.activeElement is the input on load)"
 },
 "elements": {
  "forms": [
   {
    "id": null,
    "label": "Token gate (form-like container .gate-card; there is NO <form> element)",
    "isRealForm": false,
    "fields": [
     {
      "name": null,
      "ariaLabel": "Erişim token'ı",
      "type": "password",
      "required": false,
      "label": "Erişim token'ı (aria-label only, no visible <label>)",
      "placeholder": "Erişim token'ı",
      "maxLength": null,
      "pattern": null,
      "autocomplete": "",
      "autofocus": true,
      "defaultValue": "",
      "validations": [
       "Client side: only non-empty raw value enables the button / Enter (no trim, no length/format check)",
       "Value is trimmed by setToken() before storage",
       "Real verification is server-side only: first API call (/api/inbox) returns 401 for a wrong token, and the app then clears the token and reloads"
      ],
      "sampleValid": "<valid token> (from ~/.agent-space/token for this dev instance)",
      "sampleInvalid": "wrong-token-value-1234567890"
     }
    ],
    "submit": {
     "label": "Kilidi aç",
     "destructive": false,
     "disabledWhen": "input value === '' (disabled={!t}); enabled for whitespace-only '   ' and for a single char 'x'",
     "action": "setToken(value.trim()) to sessionStorage 'as_token', then location.reload()",
     "keyboard": "Enter in the input triggers the same go(); Enter on empty input does nothing (no reload, sessionStorage stays {})"
    }
   }
  ],
  "buttons": [
   {
    "label": "Kilidi aç",
    "destructive": false,
    "opens": null,
    "disabledInitially": true
   }
  ],
  "links": [],
  "modals": [],
  "tabs": [],
  "tables": [],
  "toasts": []
 },
 "observedBehavior": {
  "emptySubmit": "Button disabled; Enter on empty input is a no-op (no navigation, sessionStorage unchanged).",
  "whitespaceOnly": "Typing '   ' enables the button. Clicking stores as_token = '' (trimmed), full page reload, gate shown again with empty input. No error message is shown.",
  "wrongToken": {
   "input": "wrong-token-value-1234567890 (via Enter or click, same result)",
   "sequence": [
    "sessionStorage.as_token = wrong value, page reloads",
    "Main app shell (.shell with sidebar: Ofis, Panel, Ajanlar, Görevler, Onaylar, ...) renders briefly, about 1.6 s in the measured run",
    "WebSocket ws://localhost:8799/ws handshake fails with 403 (console error)",
    "GET /api/inbox returns 401, api() calls clearToken() + location.reload()",
    "Gate re-renders with empty input; sessionStorage is {}; URL stays http://localhost:8799/"
   ],
   "userFeedback": "None. No 'invalid token' message appears on the gate after the bounce; the user only sees the app flash and the gate come back."
  },
  "validFragment": {
   "url": "http://localhost:8799/#token=<valid token>",
   "result": "Token is written to sessionStorage before the first render; history.replaceState strips the fragment (location.hash === '', URL http://localhost:8799/, history.length 2, so the fragment entry is replaced, not added). App shell renders with heading 'Ofis' (office view). No gate.",
   "reloadKeepsSession": true,
   "apiAfterUnlock": "GET /api/inbox, /api/ai-providers, /api/servers, /api/approvals, /api/runs, /api/system all 200; no console errors or warnings"
  },
  "invalidFragments": {
   "regex": "^#token=([A-Za-z0-9_-]{20,})$",
   "#token=short": "Not taken: gate shown, sessionStorage null, and the fragment STAYS in the address bar",
   "?x=1#token=abc$defghijklmnopqrstuvwxyz": "Not taken (invalid char '$'): gate shown, fragment stays in URL"
  },
  "hashchange": {
   "validTokenWhileWrongTokenShellOpen": "Wrong token in session, shell visible (API responses for the wrong token were held 4 s with page.route so the 401 bounce had not happened yet). location.hash = '#token=<valid token>' fires hashchange, then takeTokenFromFragment() + location.reload(). After reload: sessionStorage holds the valid token, the wrong one is gone, the fragment is stripped (URL http://localhost:8799/), shell is shown, all /api calls 200.",
   "validTokenAfterWrongTokenBounce": "Same outcome when the hash is set on the gate after the wrong-token 401 bounce: page reloads into the unlocked app, fragment removed.",
   "invalidTokenFragment": "location.hash = '#token=short' still triggers a full reload (the listener only checks startsWith('#token=')). After reload: gate, no token stored, '#token=short' remains in the URL.",
   "nonTokenHash": "location.hash = '#foo' does not reload; the typed input value 'typed' is kept."
  }
 },
 "flows": [
  "Unlock by pasting a valid token and clicking 'Kilidi aç'",
  "Unlock by pasting a valid token and pressing Enter",
  "Empty input: button disabled and Enter is a no-op",
  "Whitespace-only input: button enabled, reload stores an empty token, gate returns",
  "Wrong token: app shell flashes, WS 403, /api/inbox 401, token cleared, reload back to the gate",
  "Desktop launcher deep link /#token=<valid token>: auto-unlock and fragment removed from URL and history",
  "Malformed #token= fragment (shorter than 20 chars or with invalid chars) is ignored and the gate is shown",
  "hashchange to #token=<valid token> on an already open tab (gate or wrong-token shell) reloads into the unlocked app",
  "hashchange to a non-token hash keeps the gate state without reloading",
  "Reload after unlock keeps the session (sessionStorage per tab)"
 ],
 "assertions": [
  "Gate shows the brand 'Agent Space', the help text mentioning ~/.agent-space/token, a password textbox named \"Erişim token'ı\", a 'Kilidi aç' button and the sessionStorage note",
  "Token input is focused on load and has type=password",
  "'Kilidi aç' is disabled when the input is empty and enabled after typing any character",
  "Pressing Enter on an empty input causes no navigation and leaves sessionStorage empty",
  "Submitting '   ' reloads, leaves sessionStorage.as_token === '' and shows the gate again",
  "Submitting 'wrong-token-value-1234567890' leads to GET /api/inbox 401, then sessionStorage has no as_token and the gate is visible again within about 5 s",
  "Opening /#token=<valid token> gives location.hash === '', URL === devUrl, .shell visible, .gate-card absent, sessionStorage.as_token === <valid token>",
  "After the fragment unlock, history.length does not grow (replaceState) and the fragment cannot be reached with Back",
  "Opening /#token=short shows the gate and stores no token",
  "With the gate open, setting location.hash = '#token=<valid token>' reloads into the unlocked app and strips the fragment",
  "With a wrong token in session and the shell still visible, setting location.hash = '#token=<valid token>' replaces the wrong token and the app loads with all /api calls 200",
  "Setting location.hash = '#foo' on the gate does not reload and keeps the typed input value"
 ],
 "findings": [
  {
   "severity": "low",
   "title": "Wrong token gives no feedback",
   "detail": "After a 401 the app reloads silently into an empty gate. The user sees the full app for about 1.6 s and then the gate again, with no 'invalid token' message."
  },
  {
   "severity": "low",
   "title": "Whitespace-only input enables the button",
   "detail": "disabled={!t} checks the raw value, but setToken trims it. '   ' enables the button, stores an empty token and does a useless full reload."
  },
  {
   "severity": "low",
   "title": "Malformed #token= fragments stay in the URL",
   "detail": "takeTokenFromFragment only strips fragments that match the regex. Something like '#token=short' or a token with an invalid character stays in the address bar and history. The hashchange handler also reloads for any '#token=' prefix, even one that will not be accepted."
  },
  {
   "severity": "info",
   "title": "Password field not inside a form",
   "detail": "Chrome logs a verbose DOM warning: 'Password field is not contained in a form'. Password managers may not offer to save or fill it."
  },
  {
   "severity": "info",
   "title": "Brief shell render with an unverified token",
   "detail": "The gate does not check the token itself. The shell renders and opens the WS (403) before the first API call returns 401."
  }
 ],
 "api": [
  {
   "method": "GET",
   "url": "/",
   "status": 200,
   "note": "SPA document"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 401,
   "note": "With a wrong token. This is the first API call after unlock and triggers clearToken + reload"
  },
  {
   "method": "WS",
   "url": "/ws",
   "status": 403,
   "note": "With a wrong token. Handshake rejected (console error)"
  },
  {
   "method": "GET",
   "url": "/api/inbox",
   "status": 200,
   "note": "With <valid token>"
  },
  {
   "method": "GET",
   "url": "/api/ai-providers",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/servers",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/approvals",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/runs",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/system",
   "status": 200
  }
 ],
 "auth": {
  "header": "X-Agent-Space-Token: <token from sessionStorage 'as_token'>",
  "storage": "sessionStorage only, per tab; a new browser context starts locked",
  "deepLink": "/#token=<token> (regex ^#token=([A-Za-z0-9_-]{20,})$)"
 },
 "console": {
  "errors": [
   "With a wrong token only: WebSocket connection to 'ws://localhost:8799/ws' failed: Error during WebSocket handshake: Unexpected response code: 403",
   "With a wrong token only: Failed to load resource: the server responded with a status of 401 (Unauthorized)"
  ],
  "warnings": [],
  "verbose": [
   "[DOM] Password field is not contained in a form"
  ],
  "withValidToken": "no errors or warnings"
 },
 "analysisNotes": [
  "All probes ran in fresh browser.newContext() contexts via browser_run_code_unsafe. The shared page was never driven. Nothing was clicked in the main app (no Kilitle, no rotate, no shutdown).",
  "In one run, page.route held API responses for the wrong token for 4 s so the hashchange could be tested while the wrong-token shell was still visible. Responses were passed through unmodified.",
  "One early attempt failed inside the run_code sandbox with 'ReferenceError: setTimeout is not defined' before reaching ctx.close(). That one throwaway context (gate page, no valid token) may still be open in the shared browser. I did not close it because I could not tell it apart from other agents' contexts. Every other context I opened was closed.",
  "browser_run_code_unsafe does not keep globalThis between calls, so each scenario has to create and close its own context in a single call.",
  "Project memory was not saved: this spawn has no Write tool."
 ]
}
```
