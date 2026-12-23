# T42-content-settings-config: Ayarlar ve kullanım: status lines, config form, Kaydet (mocked) and Yeniden kontrol et

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `content`, tab `Ayarlar ve kullanım`) |
| Source | `apps/frontend/src/ui/Content.tsx` (`SettingsTab`) |
| Flow | Settings: view ComfyUI reachability and the ffmpeg and Piper status; edit the config and save it with `Kaydet`; `Yeniden kontrol et` re-fetches the status |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (`Kaydet` is mocked; the only optional real save restores the exact previous values) |
| Estimated steps | 40 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Click the sidebar button `İçerik Stüdyosu` (exact-name role locator, inside `nav[aria-label='Ana menü']`), then the tab `Ayarlar ve kullanım`. A reload returns to Office.
- The runner uses its own isolated browser context. The config is **shared** with every other runner.
- **`Kaydet` must always hit a `page.route` mock** for `PUT /api/content/config`, except in the optional TC-06, which must restore the exact previous values. Before the first `Kaydet` click, assert that the mock is registered.
- At the start, capture the real `GET /api/content/config` response as `cfg0` (the baseline). At the end, assert that a fresh real GET deep-equals `cfg0`.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token-rotation control.

## Test data
- Valid edit set `E`:
  - `comfyui_url = "http://127.0.0.1:8188"` (unchanged localhost URL)
  - `checkpoint = ""` (`— choose —`)
  - `steps = "20"`, `cfg = "6.5"`, `sampler = "euler_ancestral"`, `timeout_s = "600"`
  - `piper_cmd` textarea = `"piper\n--model\n{model}\n--output_file\n{out}"`
  - `piper_model = "<path-to-voice>.onnx"` (any placeholder string, e.g. `qa/voices/tr_TR-qa.onnx`; never a real machine path)
  - `ffmpeg_bin = "ffmpeg"`
- Invalid values: `steps = "abc"`, `cfg = "-1"`, `timeout_s = "0"`, `sampler = ""`, `comfyui_url = "http://example.test:8188"` (http, non-localhost), `piper_cmd = "piper\n--model\nvoice.onnx"` (missing `{model}` / `{out}`)
- `putMock` = `page.route` for `PUT /api/content/config`: record `request.postDataJSON()` and fulfill `200` with `cfg0` merged with the sent body (an echo). Never forward it to the backend.

## Steps

### TC-01: Status and initial values render
1. Open the entry URL, click `İçerik Stüdyosu`, then click **`Ayarlar ve kullanım`**. Capture the config GET as `cfg0`, and capture the status GET as `st0`.
2. Assert: `GET /api/content/config`, `/status` and `/usage` each return 200.
3. Card `Görsel motoru (ComfyUI)`:
   - When `st0.reachable` is false, the status line reads `not reachable: <st0.error>` in `var(--err)`, and `select[aria-label='Checkpoint']` has only `— choose —`.
   - When it is true, the line reads `reachable · <n> checkpoint(s) installed` in `var(--ok)`, and the Checkpoint select has `n + 1` options.
4. Assert: `input[aria-label='ComfyUI URL']` = `cfg0.comfyui_url` (under the label `ComfyUI adresi (http yalnızca localhost için)`). The inputs labelled `steps`, `cfg`, `sampler` and `timeout s` show `cfg0.steps`, `cfg0.cfg`, `cfg0.sampler` and `cfg0.timeout_s` (default install: `25`, `7`, `euler`, `900`).
5. Card `Ses ve video (Piper + FFmpeg)`: the ffmpeg line starts with `ffmpeg:`. When `st0.ffmpeg.found` is true it is `var(--ok)` and ends with one of ` — zoompan filtresi yok, video üretilemez`, ` · altyazı görüntüye gömülür` or ` · libass yok: altyazı ayrı seçilebilir iz olarak eklenir`, matching `st0.ffmpeg` flags. The Piper line is `Piper: <st0.tts.reason>` in `var(--warn)` when it is not ready, or `Piper: hazır (…)` in `var(--ok)` when it is ready.
6. Assert: `textarea[aria-label='Piper komutu']` = `(cfg0.piper_cmd ?? []).join("\n")` (empty on a default install, placeholder `piper\n--model\n{model}\n--output_file\n{out}`). `input[aria-label='Piper modeli']` = `cfg0.piper_model ?? ""`. `input[aria-label='ffmpeg']` = `cfg0.ffmpeg_bin`.
7. Card `Ölçülen kullanım (bu makine)`: four lines start `Images generated:`, `Videos rendered:`, `External API spend: $` (2 decimals) and `Median time per image:`, and a note line follows. Their values match `/api/content/usage`. On a fresh install a median reads `no measurement yet`. **Known defect (i18n):** these lines, `steps` / `cfg` / `sampler` / `timeout s`, `— choose —`, `reachable` / `not reachable` and the Piper command label are English.
8. Assert: the numeric fields have `type="text"` (not `number`). Record it for TC-03.

### TC-02: Happy path — Edit every field and save (mocked)
1. Register `putMock`. Assert that it is registered.
2. Fill every field with set `E` (URL, checkpoint `— choose —`, steps, cfg, sampler, timeout s, Piper komutu, Piper modeli, ffmpeg).
3. Click **`Kaydet`**.
4. Assert: exactly one `PUT /api/content/config` was intercepted (never reached the backend), with body: `comfyui_url: "http://127.0.0.1:8188"`, **no** `checkpoint` key (an empty value becomes `undefined`), `steps: 20`, `cfg: 6.5` (numbers, not strings), `sampler: "euler_ancestral"`, `scheduler` and `negative` equal to `cfg0.scheduler` and `cfg0.negative` (sent through even though they cannot be edited in the UI), `timeout_s: 600`, `ffmpeg_bin: "ffmpeg"`, `piper_model: <E value>` and `piper_cmd: ["piper", "--model", "{model}", "--output_file", "{out}"]`.
5. Assert: after the mocked 200, the UI runs a reload (real GETs to config, status and usage). There is no `⚠` banner. The ComfyUI, numeric, model and ffmpeg fields now show the **real** `cfg0` values again, because the real config was never changed (expected with a mock). Piper komutu keeps the echoed `E` command, because its effect only fills an empty textarea. This is the same inconsistency as TC-04. Clear it back to the `cfg0` value before continuing.
6. Piper command normalisation: re-register `putMock`. Set Piper komutu to `"  piper \n\n --model\n{model}\n\n--output_file \n{out}\n"` and click `Kaydet`. Assert: `piper_cmd` is `["piper", "--model", "{model}", "--output_file", "{out}"]` (trimmed, blank lines dropped). Then clear the textarea and click `Kaydet`. Assert: the body has **no** `piper_cmd` key.

### TC-03: Form validation — `content-config` (mocked)
There is no client-side validation. Each row is saved through `putMock`, and the runner asserts what the client sends:

| Field | Input | Sent value (per source) | Expected (correct) behaviour | Verdict |
|---|---|---|---|---|
| steps | `"abc"` | `null` (`+"abc"` is `NaN`, which serializes to `null`) | inline error, no PUT | **Known defect** |
| steps | `""` | `0` | inline error | **Known defect** |
| cfg | `"-1"` | `-1` | inline range error | record |
| cfg | `"7,5"` (comma decimal) | `null` | accept it or show an error | **Known defect** |
| timeout_s | `"0"` | `0` | inline range error | record |
| sampler | `""` | `""` | "required" error | record |
| comfyui_url | `"http://example.test:8188"` | as is | client hint or server 4xx | server-only (see TC-06) |
| piper_cmd | `"piper\n--model\nvoice.onnx"` | `["piper", "--model", "voice.onnx"]` | error: must contain `{model}` and `{out}` | server-only (see TC-06) |
1. For each row: re-register `putMock`, enter the input (the other fields keep their loaded values), click `Kaydet`, and assert that the body field equals the "Sent value" column. Assert: no inline error message is shown next to the field.
2. **Known defect:** numeric config fields are free text and non-numeric input is sent as `null` (`NaN`) with no client-side validation. Note in the run report that server-side rejection was not exercised with the real backend (mocked only).
3. Mocked server rejection: route the PUT → `422 {"detail":"QA steps must be ≥ 1"}`. Enter `steps = "abc"` and click `Kaydet`. Assert: the `⚠` banner shows `QA steps must be ≥ 1` and the field keeps `abc` (no reset).

### TC-04: `Yeniden kontrol et` discards edits inconsistently (known defect)
1. Edit `steps` = `"30"`, `sampler` = `"QA-{runId}"`, `ComfyUI URL` = `"http://localhost:9999"`, and Piper komutu = `"piper\nQA-{runId}"`. Do **not** click `Kaydet`.
2. Click **`Yeniden kontrol et`**.
3. Assert: exactly 3 GETs are sent (`/api/content/config`, `/api/content/status`, `/api/content/usage`), all 200, and no PUT.
4. Assert: `steps`, `sampler` and `ComfyUI URL` are reset to the `cfg0` values (the unsaved edits are discarded with no warning).
5. Assert: Piper komutu still shows `"piper\nQA-{runId}"` (it is kept, because its effect only fills an empty textarea). **Known defect (inconsistent state):** `Yeniden kontrol et` discards unsaved ComfyUI and numeric edits but keeps the unsaved Piper command. Expected: both are treated the same way, ideally with an unsaved-changes prompt.
6. Clear Piper komutu manually back to `(cfg0.piper_cmd ?? []).join("\n")`. Do not save.

### TC-05: Negative & edge cases
- **Config GET failure (known defect):** route `GET /api/content/config` → `500 {"detail":"QA config down"}`. Switch tabs away and back to `Ayarlar ve kullanım`. Assert: the tab body is **blank** (no cards, no `⚠` banner, no spinner text), and a `pageerror` or console shows an unhandled rejection. **Known defect:** `load()` has no `.catch` on the config, status and usage GETs. Expected: a visible error and a retry. Unroute.
- **Status GET failure:** route `GET /api/content/status` → 500 and remount. Assert: the ComfyUI and ffmpeg lines stay at `checking…` permanently, and no banner appears (same defect). Unroute.
- **Usage GET failure:** route `GET /api/content/usage` → 500 and remount. Assert: the usage card is missing, with no error (same defect). Unroute.
- **Save failure:** route the PUT → `500 {"detail":"QA save failed"}` with set `E` entered. Click `Kaydet`. Assert: the banner shows `QA save failed` and the edits remain in the fields. Switch the tab away and back. Assert: the banner is cleared.
- **ComfyUI reachable variant:** route `GET /api/content/status` → `st0` with `reachable: true, checkpoints: ["qa-a.safetensors", "qa-b.safetensors"]`. Remount. Assert: the line reads `reachable · 2 checkpoint(s) installed` in `var(--ok)` and Checkpoint has 3 options. Select `qa-a.safetensors`, register `putMock`, click `Kaydet`, and assert that the body has `checkpoint: "qa-a.safetensors"`. Unroute.
- **Double-click `Kaydet`:** with `putMock` and a 500 ms delay, double-click `Kaydet`. Count the PUTs. **Expected: 1.** The button has no in-flight disabled state, so 2 is a defect.

### TC-06 (optional, real backend): Server-side validation with a guaranteed restore
Run this only if the runner can guarantee the restore in a `finally` block. Otherwise mark it `skipped`.
1. Using the real backend, put `comfyui_url = "http://example.test:8188"` and click `Kaydet` (no mock).
2. Expected: 4xx, and the `⚠` banner explains that http is only allowed for localhost. Record the status and the message.
3. If the server **accepted** it (2xx), record **Defect (server validation)**. **Immediately** restore by entering every field of `cfg0` exactly (URL, checkpoint, steps, cfg, sampler, timeout s, Piper command, model, ffmpeg) and clicking `Kaydet`. Then GET the config and assert that it deep-equals `cfg0`.
4. Repeat steps 1–3 for `piper_cmd = "piper\n--model\nvoice.onnx"`.

## Assertions
- [ ] The status lines reflect `/api/content/status` with the correct colours (err, warn, ok).
- [ ] All config fields show the loaded values. Hidden `scheduler` and `negative` are sent through unchanged.
- [ ] The `Kaydet` body has numeric `steps`, `cfg` and `timeout_s`, omits an empty `checkpoint`, and trims and splits `piper_cmd`.
- [ ] Every `Kaydet` hit `putMock`, except the optional TC-06, which ended with the config deep-equal to `cfg0`.
- [ ] **Known defect** recorded: free-text numeric fields send `NaN` as `null`, with no client validation.
- [ ] **Known defect** recorded: `Yeniden kontrol et` discards ComfyUI and numeric edits but keeps the Piper command.
- [ ] **Known defect** recorded: config, status and usage GETs have no `.catch` (blank tab, no error).
- [ ] **Known defect** recorded: English strings in the settings tab.
- [ ] The final real `GET /api/content/config` deep-equals `cfg0`.
- [ ] No console errors in DevTools at any step, except the mocked-failure steps.
- [ ] No failed network requests (no 4xx/5xx) except where explicitly expected.

## Screenshots required
- Settings initial load (all three cards)
- Form filled with set `E` before `Kaydet`
- Fields after `Yeniden kontrol et` (TC-04 step 5)
- Blank tab under the config-GET failure (TC-05)
- Save-failure banner (TC-05) and the 422 banner (TC-03 step 3)
- Reachable variant with checkpoints (TC-05)

## Pass criteria
All TCs above pass (known defects are recorded, not counted as unexpected failures) AND no unexpected console/network errors AND the shared content config ends identical to `cfg0`.
