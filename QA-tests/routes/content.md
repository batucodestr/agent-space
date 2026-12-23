# content

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/ (view: content, 'İçerik Stüdyosu')",
 "sourceFile": "apps/frontend/src/ui/Content.tsx",
 "title": "Agent Space (h1 'İçerik Stüdyosu', h2 'Batu Codes İçerik Stüdyosu')",
 "urlAfterRedirects": "http://localhost:8799/ (the #token fragment is removed after the token gate; there is no URL change between views)",
 "requiresAuth": true,
 "authFailed": false,
 "authNotes": "TokenGate: open devUrl with #token=<local test token>. The app lands on Office, then you click the sidebar button 'İçerik Stüdyosu' (in the 'Üretim' group). API calls send the header X-Agent-Space-Token. A fetch without it returns 401 {\"detail\":\"missing or invalid token\"}.",
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token holder)",
 "initialState": {
  "dataState": "No content tasks, 0 pending assets, ComfyUI unreachable, ffmpeg found (no libass), Piper not configured, usage all zero",
  "landmarks": [
   "navigation 'Ana menü' (sidebar)",
   "banner (topbar: h1 'İçerik Stüdyosu', sub 'Senaryo, görsel, ses ve video üretimi', badge 'Canlı')",
   "status (BYOK banner with button 'AI sağlayıcısı ekle')",
   "main"
  ],
  "intro": "Paragraph .intro: Kısa video/Reels içeriğini adım adım üretin ... buradan hiçbir şey otomatik yayınlanmaz."
 },
 "elements": {
  "tabs": [
   {
    "id": "content-tabs",
    "implementation": "3 plain <button>s, no role=tab, aria-selected or aria-pressed. The active tab shows only as background var(--accent-bg), rgb(46,37,22), against rgb(42,52,66) for the others. Switching tabs clears the error banner (setErr(null)). The active tab is local state and is not persisted: it resets to 'tasks' when you remount the view.",
    "items": [
     {
      "key": "tasks",
      "label": "İçerik görevleri",
      "default": true
     },
     {
      "key": "queue",
      "label": "Onay kuyruğu"
     },
     {
      "key": "settings",
      "label": "Ayarlar ve kullanım"
     }
    ]
   }
  ],
  "forms": [
   {
    "id": "new-content-task",
    "label": "Yeni içerik görevi",
    "tab": "tasks",
    "isHtmlForm": false,
    "notes": "There is no <form> element (form count 0), so Enter does not submit. Creation happens only through the button click. On success it POSTs /api/content/tasks {title, topic, format, language}, clears title and topic, selects the new task (the detail opens on the right) and reloads the list. On failure the error appears in the top Err banner as '⚠ <message>'.",
    "fields": [
     {
      "name": "title",
      "type": "text",
      "ariaLabel": "Başlık",
      "required": "client-side via disabled rule only (no required attr)",
      "placeholder": "Başlık",
      "default": "",
      "maxLength": null,
      "validations": [
       "Submit button disabled while title.trim() is empty. Verified: '   ' keeps it disabled and 'QA probe' enables it."
      ],
      "sampleValid": "Yapay zekâ ile 30 saniyede kod incelemesi",
      "sampleInvalid": "   "
     },
     {
      "name": "topic",
      "type": "textarea",
      "ariaLabel": "Konu",
      "required": false,
      "placeholder": "Konu / notlar",
      "default": "",
      "validations": [],
      "sampleValid": "Kısa bir Reels: PR incelemesinde 3 ipucu",
      "sampleInvalid": null
     },
     {
      "name": "format",
      "type": "select",
      "ariaLabel": "Biçim",
      "required": false,
      "default": "reel",
      "options": [
       {
        "value": "reel",
        "label": "Instagram Reel (vertical short video)"
       },
       {
        "value": "carousel",
        "label": "Instagram carousel (4:5 slides)"
       },
       {
        "value": "story",
        "label": "Instagram Story"
       },
       {
        "value": "short",
        "label": "YouTube Short"
       },
       {
        "value": "linkedin",
        "label": "LinkedIn post"
       }
      ],
      "source": "GET /api/content/formats (no .catch in Tasks: if it fails the select is empty and the promise rejection is unhandled)",
      "sampleValid": "carousel",
      "sampleInvalid": null
     },
     {
      "name": "language",
      "type": "text",
      "ariaLabel": "Dil",
      "required": false,
      "placeholder": "",
      "default": "Turkish",
      "width": "72px",
      "validations": [
       "none client-side; an empty language is allowed by the UI"
      ],
      "sampleValid": "English",
      "sampleInvalid": ""
     }
    ],
    "submit": {
     "label": "Görev oluştur",
     "destructive": false,
     "mutates": "POST /api/content/tasks",
     "disabledWhen": "!title.trim()",
     "initialState": "disabled"
    }
   },
   {
    "id": "task-detail (only when a task is selected; not observed live because there are 0 tasks; inventory from source)",
    "tab": "tasks",
    "sections": [
     {
      "name": "Script card",
      "header": "<title> · <format label> · <language>, plus the topic if set",
      "fields": [
       {
        "name": "script",
        "type": "textarea",
        "ariaLabel": "Senaryo",
        "placeholder": "Senaryo (kendiniz yazın ya da Senaryo Yazarı ajandan taslak isteyin)",
        "minHeight": 200,
        "sampleValid": "Sahne 1: ...",
        "sampleInvalid": null
       }
      ],
      "buttons": [
       {
        "label": "Senaryoyu kaydet",
        "disabledWhen": "!dirty (no edits since load)",
        "mutates": "PUT /api/content/tasks/{id} {script}"
       },
       {
        "label": "Senaryo Yazarı ile taslak oluştur",
        "disabledWhen": "script_state in [queued, running]",
        "mutates": "POST /api/content/tasks/{id}/script (agent/AI call, PAID)"
       }
      ],
      "statusTexts": [
       "'draft: <script_state>[ — <script_error>]' (red when failed)",
       "when queued: 'waits until the Scriptwriter has a verified runtime (Agents screen)'"
      ],
      "polling": "Re-polls task, jobs and assets every 2500ms while script_state is queued/running. Unsaved script edits (dirty) are not overwritten by reloads."
     },
     {
      "name": "Görsel üret (yerel, ComfyUI)",
      "fields": [
       {
        "name": "prompt",
        "type": "textarea",
        "ariaLabel": "Görsel istemi",
        "placeholder": "Görsel istemi (prompt)",
        "sampleValid": "neon lit developer desk, isometric",
        "sampleInvalid": "   "
       },
       {
        "name": "aspect",
        "type": "select",
        "ariaLabel": "En-boy oranı",
        "default": "4:5",
        "options": [
         "1:1",
         "4:5",
         "9:16",
         "16:9"
        ]
       },
       {
        "name": "quality",
        "type": "select",
        "ariaLabel": "Kalite",
        "default": "preview",
        "options": [
         {
          "value": "preview",
          "label": "önizleme (yarı boyut, hızlı)"
         },
         {
          "value": "final",
          "label": "nihai (tam boyut)"
         }
        ]
       },
       {
        "name": "count",
        "type": "number",
        "ariaLabel": "Adet",
        "min": 1,
        "max": 4,
        "default": 1,
        "validations": [
         "clamped in onChange: Math.max(1, Math.min(4, +v || 1)), so 0, 9, -3 and '' become 1 or 4 instead of an error"
        ],
        "sampleValid": 2,
        "sampleInvalid": 9
       }
      ],
      "buttons": [
       {
        "label": "Üret",
        "disabledWhen": "!prompt.trim()",
        "mutates": "POST /api/content/tasks/{id}/images {prompt, aspect, quality, count} (generation, do not click)"
       }
      ],
      "hint": "one job at a time; start with preview",
      "jobsList": "Up to 6 most recent jobs: colored dot by status (queued/running/done/failed/cancelled), kind, aspect, quality, status, duration and timing, plus the error in red. 'İptal et' (danger) appears for queued/running jobs and POSTs /api/content/jobs/{id}/cancel. It is destructive with no confirm dialog."
     },
     {
      "name": "Video birleştir (FFmpeg hareketli grafik, yapay zekâ videosu değil)",
      "emptyState": "Henüz onaylı görsel yok — önce yukarıdan birkaçını onaylayın. (warn color) when there are no approved images",
      "fields": [
       {
        "name": "pick[]",
        "type": "checkbox per approved image",
        "ariaLabel": "Use image <assetId>",
        "notes": "Order of ticking shows as #1, #2 and sets the image order. A picked item gets a 2px var(--ok) outline."
       },
       {
        "name": "narration",
        "type": "textarea",
        "ariaLabel": "Seslendirme metni",
        "placeholder": "Seslendirme metni (her satıra ya da noktaya bir cümle)...",
        "minHeight": 90
       },
       {
        "name": "vAspect",
        "type": "select",
        "ariaLabel": "Video en-boy oranı",
        "default": "9:16",
        "options": [
         "9:16",
         "1:1",
         "4:5",
         "16:9"
        ]
       },
       {
        "name": "vQuality",
        "type": "select",
        "ariaLabel": "Video kalitesi",
        "default": "preview",
        "options": [
         {
          "value": "preview",
          "label": "önizleme (yarı boyut)"
         },
         {
          "value": "final",
          "label": "nihai (tam boyut)"
         }
        ]
       },
       {
        "name": "voice",
        "type": "checkbox",
        "ariaLabel": "Ses kullan",
        "default": true,
        "label": "ses (Piper)"
       }
      ],
      "buttons": [
       {
        "label": "Senaryodan kopyala",
        "disabledWhen": "!script.trim()",
        "mutates": false,
        "effect": "narration = script"
       },
       {
        "label": "Videoyu oluştur",
        "disabledWhen": "!pick.length || !narr.trim()",
        "mutates": "POST /api/content/tasks/{id}/video (render, do not click)"
       }
      ],
      "conditionalWarnings": [
       "ffmpeg not found: <error> (red) when status.ffmpeg.found is false",
       "Voice is not ready: <reason>. Untick voice for a silent video with estimated subtitle timing. (warn) when voice is ticked and tts is not ready. Expected NOW, because Piper is not configured.",
       "Ses olmadan altyazı zamanlaması metin uzunluğundan tahmin edilir. (warn) when voice is unticked"
      ]
     },
     {
      "name": "Task asset grid",
      "layout": "grid repeat(auto-fill, minmax(220px,1fr))",
      "item": "AssetCard (see assetReview)"
     }
    ]
   },
   {
    "id": "content-config",
    "label": "Ayarlar ve kullanım",
    "tab": "settings",
    "isHtmlForm": false,
    "notes": "This renders nothing (null) until GET /api/content/config resolves. load() has no .catch, so a failed config GET leaves the tab blank with no error. Numeric fields are type=text, sent as +value, so 'abc' becomes NaN, which serializes to null in the JSON body. Server-side validation is untested. scheduler and negative are sent from the loaded cfg but are not editable in the UI. The Piper command textarea and model/ffmpeg fields have no Save button of their own; the top 'Kaydet' saves everything.",
    "cards": [
     {
      "title": "Görsel motoru (ComfyUI)",
      "statusLine": "'reachable · N checkpoint(s) installed' (ok) or 'not reachable: <error>' (err). Observed: 'not reachable: ConnectError: All connection attempts failed'.",
      "fields": [
       {
        "name": "comfyui_url",
        "type": "text",
        "ariaLabel": "ComfyUI URL",
        "label": "ComfyUI adresi (http yalnızca localhost için)",
        "value": "http://127.0.0.1:8188",
        "validations": [
         "label says http only allowed for localhost (enforced server-side, presumably)"
        ],
        "sampleValid": "http://127.0.0.1:8188",
        "sampleInvalid": "http://example.com:8188"
       },
       {
        "name": "checkpoint",
        "type": "select",
        "ariaLabel": "Checkpoint",
        "options": [
         "'' (— choose —)",
         "...status.checkpoints"
        ],
        "observed": "only '— choose —' because ComfyUI is unreachable",
        "sampleValid": "",
        "sampleInvalid": null
       },
       {
        "name": "steps",
        "type": "text",
        "accessibleName": "steps",
        "value": "25",
        "sampleValid": "20",
        "sampleInvalid": "abc"
       },
       {
        "name": "cfg",
        "type": "text",
        "accessibleName": "cfg",
        "value": "7",
        "sampleValid": "6.5",
        "sampleInvalid": "-1"
       },
       {
        "name": "sampler",
        "type": "text",
        "accessibleName": "sampler",
        "value": "euler",
        "sampleValid": "euler_ancestral",
        "sampleInvalid": ""
       },
       {
        "name": "timeout_s",
        "type": "text",
        "accessibleName": "timeout s",
        "value": "900",
        "sampleValid": "600",
        "sampleInvalid": "0"
       }
      ],
      "helpText": "Şu an SD 1.5 / SDXL tarzı checkpoint'ler için basit bir metinden-görsele akışı kurulur...",
      "buttons": [
       {
        "label": "Kaydet",
        "destructive": false,
        "mutates": "PUT /api/content/config (do not click)"
       },
       {
        "label": "Yeniden kontrol et",
        "destructive": false,
        "mutates": false,
        "effect": "re-GETs config, status and usage (verified: 3 GETs, all 200). It overwrites unsaved edits in comfy, steps and other cfg fields. cmdText keeps its local value."
       }
      ]
     },
     {
      "title": "Ses ve video (Piper + FFmpeg)",
      "statusLines": [
       "ffmpeg: observed 'ffmpeg: ffmpeg version 9.1 ... · libass yok: altyazı ayrı seçilebilir iz olarak eklenir'. Variants: zoompan missing means 'video üretilemez'; subtitles filter present means 'altyazı görüntüye gömülür'.",
       "Piper: observed 'Piper: Piper is not configured (Content → Settings → voice)' (warn). When ready: 'Piper: hazır (...)' (ok)."
      ],
      "fields": [
       {
        "name": "piper_cmd",
        "type": "textarea",
        "ariaLabel": "Piper komutu",
        "label": "Piper command, one argument per line (must contain {model} and {out}; the text is sent on stdin)",
        "placeholder": "piper\\n--model\\n{model}\\n--output_file\\n{out}",
        "value": "",
        "validations": [
         "must contain {model} and {out} (stated in the label, server-side)",
         "blank lines trimmed and dropped; empty means undefined (unset)"
        ],
        "sampleValid": "piper\n--model\n{model}\n--output_file\n{out}",
        "sampleInvalid": "piper\n--model\nvoice.onnx"
       },
       {
        "name": "piper_model",
        "type": "text",
        "ariaLabel": "Piper modeli",
        "label": "Piper ses modeli (.onnx dosya yolu)",
        "value": "",
        "sampleValid": "<home>/voices/tr_TR-dfki-medium.onnx",
        "sampleInvalid": "/nonexistent/voice.txt"
       },
       {
        "name": "ffmpeg_bin",
        "type": "text",
        "ariaLabel": "ffmpeg",
        "value": "ffmpeg",
        "sampleValid": "ffmpeg",
        "sampleInvalid": "/nonexistent/ffmpeg"
       }
      ],
      "helpText": "Piper seslerinin kendi lisansları vardır ... Bu alanları saklamak için yukarıdaki Kaydet düğmesini kullanın."
     },
     {
      "title": "Ölçülen kullanım (bu makine)",
      "readOnly": true,
      "observed": [
       "Images generated: 0 · failed jobs: 0 · media on disk: 0.00 MB",
       "Videos rendered: 0 (0s of video) · median render time: no measurement yet",
       "External API spend: $0.00",
       "Median time per image: no measurement yet (preview: –s, final: –s)",
       "note: Local generation has no per-asset money cost; ... 'median_s' stays null until a real job has finished."
      ]
     }
    ]
   }
  ],
  "assetReview": {
   "tab": "queue",
   "heading": "Waiting for your decision (N) (observed N=0, English heading in an otherwise Turkish UI)",
   "subtext": "Buradan hiçbir şey yayınlanmaz. Onaylamak yalnızca varlığı sonraki adımlar için hazır işaretler.",
   "emptyState": "No explicit empty-state message: just the heading with (0) and an empty grid.",
   "source": "GET /api/content/assets?review=pending; reloads on each new store event",
   "layout": "grid repeat(auto-fill, minmax(220px,1fr)), gap 10",
   "assetCard": {
    "topBorder": "3px colored by review: pending=warn, approved=ok, rejected=err",
    "media": "image: <img alt='generated asset'> from a blob URL fetched with the token header, grey 120px placeholder while loading or on error. video: <video aria-label='Video önizleme' controls>. audio: <audio aria-label='Seslendirme önizleme'>. subtitles: <pre> with the .srt text.",
    "metaLine": "image: aspect · WxH · quality · seed N · size MB. video: aspect · WxH · seconds · voice · timing · size MB.",
    "kindLabel": "image='Yapay zekâ ile üretilmiş görsel', video='FFmpeg hareketli grafik videosu — yapay zekâ videosu DEĞİL', audio='Seslendirme (Piper TTS)', subtitles='Altyazı (.srt)', plus ' · <model>'",
    "fields": [
     {
      "name": "note",
      "type": "text",
      "ariaLabel": "İnceleme notu",
      "placeholder": "not (isteğe bağlı)",
      "required": false,
      "sampleValid": "renkler güzel",
      "sampleInvalid": null
     }
    ],
    "buttons": [
     {
      "label": "Onayla",
      "disabledWhen": "review === 'approved'",
      "mutates": "POST /api/content/assets/{id}/review {decision:'approved', note}",
      "confirm": false
     },
     {
      "label": "Reddet",
      "style": "danger",
      "destructive": true,
      "disabledWhen": "review === 'rejected'",
      "mutates": "POST /api/content/assets/{id}/review {decision:'rejected', note}",
      "confirm": "none (immediate, no confirm dialog)"
     },
     {
      "label": "İndir",
      "mutates": false,
      "effect": "fetches /api/content/assets/{id}/file and downloads <id>.<ext> (png, mp4, wav, srt or bin)"
     }
    ],
    "statusText": "review state text (pending/approved/rejected) colored; 'note: <review_note>' if present"
   }
  },
  "buttons": [
   {
    "label": "İçerik görevleri",
    "destructive": false,
    "opens": "tab:tasks"
   },
   {
    "label": "Onay kuyruğu",
    "destructive": false,
    "opens": "tab:queue"
   },
   {
    "label": "Ayarlar ve kullanım",
    "destructive": false,
    "opens": "tab:settings"
   },
   {
    "label": "Görev oluştur",
    "destructive": false,
    "disabledInitially": true
   },
   {
    "label": "Kaydet",
    "destructive": false,
    "tab": "settings"
   },
   {
    "label": "Yeniden kontrol et",
    "destructive": false,
    "tab": "settings"
   },
   {
    "label": "AI sağlayıcısı ekle",
    "destructive": false,
    "scope": "global BYOK banner, not part of this view"
   },
   {
    "label": "Kilitle (token'ı unut)",
    "destructive": true,
    "scope": "global sidebar: DO NOT CLICK"
   }
  ],
  "links": [],
  "modals": [],
  "tables": [],
  "lists": [
   {
    "id": "content-task-list",
    "tab": "tasks",
    "location": "left column, under the new-task card",
    "item": "div card with onClick, not a button or link, no role, not keyboard-focusable (a11y gap). Shows the title in bold, then '<format key> · script: yes|no [(<script_state>)]'. The selected task gets a 3px left border in var(--info). The format shows the raw key (e.g. 'reel'), not the label.",
    "observedCount": 0
   }
  ],
  "layout": {
   "listDetail": "div.split-2 with --split:300px, so grid-template-columns is var(--split) minmax(0,1fr), gap 16, align-items start. At 1280px wide: columns '300px 692px'. The right column shows 'Bir içerik görevi oluşturun ya da seçin.' when nothing is selected.",
   "narrow": "@media (max-width:820px): .split-2 becomes one column (minmax(0,1fr)). Verified at 700px: gtc '656px', with the list/form (y=318, h=227) stacked above the detail placeholder (y=561). At 375px: gtc '331px' and nothing in main overflows horizontally (scrollWidth 375). In the same breakpoint the sidebar is off-canvas (translateX(-100%)), the hamburger button aria-label 'Menüyü aç' appears and the topbar subtitle hides. The 3 tab buttons stay on one row at 700px (no wrap; their container has no flex-wrap, which is a risk at very narrow widths)."
  }
 },
 "flows": [
  "Switch between the three tabs (İçerik görevleri / Onay kuyruğu / Ayarlar ve kullanım) and confirm each panel renders",
  "New content task: 'Görev oluştur' stays disabled for empty or whitespace-only title and enables once the title has text; creating a task selects it and opens the detail on the right, and clears title and topic (mutating, test runner only)",
  "Select a task card in the list and see the detail (script, image generation, video assembly, asset grid)",
  "Edit the script: 'Senaryoyu kaydet' enables only once the script is dirty",
  "Image generation form: 'Üret' disabled until the prompt has text; count clamps to 1..4 (do not actually generate: paid/heavy)",
  "Video assembly: 'Videoyu oluştur' disabled until at least one approved image is picked and narration is non-empty; 'Senaryodan kopyala' copies the script into narration; voice checkbox toggles the Piper warning and the estimated-timing warning",
  "Approval queue: review pending assets (Onayla / Reddet with optional note / İndir); Reddet has no confirmation",
  "Settings: view ComfyUI reachability, ffmpeg and Piper status; edit config and save via 'Kaydet' (mutating); 'Yeniden kontrol et' re-fetches status",
  "Responsive: under 820px the list/detail stacks into one column and the sidebar becomes a drawer"
 ],
 "assertions": [
  "Content view shows h1 'İçerik Stüdyosu' in the topbar and h2 'Batu Codes İçerik Stüdyosu'",
  "Default tab is 'İçerik görevleri', shown with the accent background",
  "New task card shows Başlık (empty), Konu (placeholder 'Konu / notlar'), Biçim (default 'Instagram Reel (vertical short video)', 5 options), Dil (default 'Turkish')",
  "'Görev oluştur' is disabled initially and with a whitespace-only title, and enabled with a non-blank title",
  "With no task selected, the right column shows 'Bir içerik görevi oluşturun ya da seçin.'",
  "Onay kuyruğu shows 'Waiting for your decision (0)' and the no-publish notice when there are no pending assets",
  "Settings shows ComfyUI URL 'http://127.0.0.1:8188', steps 25, cfg 7, sampler euler, timeout 900, ffmpeg 'ffmpeg', empty Piper command and model",
  "With ComfyUI down, the status line reads 'not reachable: ...' in the error color and Checkpoint has only '— choose —'",
  "Piper status reads 'Piper: Piper is not configured ...' in the warn color",
  "Usage card shows 0 images, $0.00 external API spend, 'no measurement yet' medians",
  "'Yeniden kontrol et' issues GET config, status and usage, all 200",
  "At width <= 820px the .split-2 grid has a single column, the form card sits above the detail, and there is no horizontal overflow at 375px",
  "Switching tabs clears any visible error banner"
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/content/formats",
   "status": 200,
   "body": "formats {reel, carousel, story, short, linkedin}; aspects {1:1:[1024,1024], 4:5:[896,1120], 9:16:[768,1344], 16:9:[1344,768]}"
  },
  {
   "method": "GET",
   "url": "/api/content/tasks",
   "status": 200,
   "note": "empty list"
  },
  {
   "method": "GET",
   "url": "/api/content/assets?review=pending",
   "status": 200,
   "note": "empty list"
  },
  {
   "method": "GET",
   "url": "/api/content/config",
   "status": 200,
   "body": "comfyui_url http://127.0.0.1:8188, checkpoint null, steps 25, cfg 7.0, sampler euler, scheduler normal, negative '<preset>', timeout_s 900, project_id null, piper_cmd null, piper_model null, ffmpeg_bin 'ffmpeg'"
  },
  {
   "method": "GET",
   "url": "/api/content/status",
   "status": 200,
   "note": "reachable false (ConnectError), ffmpeg found (9.1, no subtitles filter), tts not ready"
  },
  {
   "method": "GET",
   "url": "/api/content/usage",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/content/tasks/{id} | /api/content/jobs?task_id={id} | /api/content/assets?task_id={id}",
   "status": "not exercised (no tasks)"
  },
  {
   "method": "POST/PUT (create task, save script, draft script, images, video, cancel job, review asset, save config)",
   "url": "see route.httpMethods",
   "status": "not exercised (mutating or paid)"
  }
 ],
 "console": {
  "errors": [
   "Failed to load resource 404 @ http://localhost:8799/src/store.ts (logged during app load, before any analyzer probes; likely a dev-only module/sourcemap path, worth checking)",
   "Self-induced by the analyzer, ignore: one 401 from a token-less fetch('/api/content/formats') and one failed dynamic import('/src/api.ts')"
  ],
  "warnings": []
 },
 "findings": [
  "A11y: the tab buttons have no role=tab/aria-selected/aria-pressed, so the active state is visual only",
  "A11y: task list items are clickable divs, not focusable or operable by keyboard",
  "Tasks: GET /api/content/formats has no .catch. On failure the Biçim select is empty and the promise rejection is unhandled",
  "Settings: config/status/usage GETs have no .catch. A config failure leaves the tab blank with no error",
  "Settings: steps/cfg/timeout are free-text and sent as +value, so non-numeric input is sent as null (NaN). No client-side validation",
  "Settings: 'Yeniden kontrol et' discards unsaved edits to ComfyUI fields but keeps the Piper command textarea edits (inconsistent)",
  "Destructive actions 'Reddet' and job 'İptal et' fire immediately with no confirmation dialog",
  "Mixed language: English strings in a Turkish UI ('Waiting for your decision', usage lines, 'one job at a time; start with preview', Piper command label, 'script: yes/no', 'draft:')",
  "Task list shows the raw format key (e.g. 'reel') rather than the human label"
 ],
 "safetyLog": "Inventory only. No task created, config saved, generation, review or cancel triggered. Title probe text was typed and then cleared (never submitted). Only 'Yeniden kontrol et' (GET-only) was clicked. Viewport restored to 1280x800. Memory not persisted: this agent has no Write tool."
}
```
