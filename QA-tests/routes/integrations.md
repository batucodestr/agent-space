# integrations

Raw page analysis from /qa-my-app:init (machine-specific values replaced by placeholders).

```json
{
 "route": "/",
 "view": "integrations",
 "sourceFile": "apps/frontend/src/ui/Integrations.tsx",
 "title": "Agent Space",
 "pageHeading": "Entegrasyonlar",
 "navigate": "Open devUrl with the #token=<token> hash. It lands on Ofis. Then click getByRole('button', { name: 'Entegrasyonlar', exact: true }) in navigation 'Ana menü'. The URL stays http://localhost:8799/.",
 "requiresAuth": true,
 "authFailed": false,
 "guards": [
  "TokenGate"
 ],
 "rolesAllowed": null,
 "analyzedAsRole": "anonymous (token-gate session)",
 "dataStateObserved": {
  "integrationsTotal": 16,
  "connected": 0,
  "pendingActions": 0,
  "doneActions": 0,
  "integrationActionsCount": 0,
  "projects": [
   "hesapmakinesi"
  ],
  "note": "Nothing is connected and there are no integration actions, so these did not render and are inventoried from source only: the actions history panel, connected-state chips (Bağlı/Hata/Test edilmedi), the 'Bağlantıyı kaldır' button, the hook URL block, and the 'ajan erişimi' and 'önce' card footers."
 },
 "elements": {
  "landmarks": {
   "banner": "h1 'Entegrasyonlar' + subtitle 'Slack, GitHub, Notion, Telegram, web araması ve daha fazlası: ajanlarınıza yeni yetenekler' + 'Canlı' indicator",
   "status": "Global AI-provider notice with button 'AI sağlayıcısı ekle'. This comes from the app shell, not from this view.",
   "main": "Intro paragraph, then .integ-hero, .tabs, .integ-grid, and (conditionally) section.panel 'Entegrasyon işlemleri'"
  },
  "heroStats": [
   {
    "selector": ".integ-hero > div:nth-child(1) .big",
    "text": "0/16",
    "caption": "bağlı entegrasyon",
    "formula": "count(connected)/list.length; shows '–' while loading"
   },
   {
    "selector": ".integ-hero > div:nth-child(2) .big",
    "text": "0",
    "caption": "onay bekleyen işlem",
    "formula": "actions.filter(status==='pending').length"
   },
   {
    "selector": ".integ-hero > div:nth-child(3) .big",
    "text": "0",
    "caption": "çalışan işlem (son 100)",
    "formula": "actions.filter(status==='done').length"
   }
  ],
  "forms": [
   {
    "id": "integration-search",
    "label": "Entegrasyon ara",
    "isRealForm": false,
    "fields": [
     {
      "name": "q",
      "type": "text",
      "role": "textbox",
      "accessibleName": "Entegrasyon ara",
      "placeholder": "Ara: slack, github, arama…",
      "required": false,
      "maxLength": null,
      "behaviour": "Live filter on every keystroke. Case-insensitive substring match on label+desc. Combined (AND) with the active category tab.",
      "validations": [],
      "observed": {
       "slack": [
        "Slack"
       ],
       "GITHUB": [
        "GitHub"
       ],
       "TELEGRAM": [
        "Telegram"
       ],
       "arama": [
        "Tavily web araması",
        "Brave Search"
       ],
       "webhook": [
        "Slack",
        "Discord",
        "Microsoft Teams",
        "Giden webhook",
        "Gelen webhook (görev tetikleyici)"
       ],
       "e-posta": [
        "E-posta (SMTP)"
       ],
       "zzzz": [],
       "'  slack' (leading spaces)": [],
       "gİthub (Turkish dotted capital I)": [],
       "Geliştirme tab + 'issue'": [
        "GitHub",
        "GitLab",
        "Linear",
        "Jira"
       ]
      },
      "sampleValid": "slack",
      "sampleInvalid": "zzzz"
     }
    ],
    "submit": null
   }
  ],
  "tabs": [
   {
    "label": "Tümü",
    "id": "all",
    "default": true,
    "cardCount": 16
   },
   {
    "label": "Bağlı (0)",
    "id": "connected",
    "cardCount": 0,
    "dynamicLabel": "Bağlı (<connected count>)"
   },
   {
    "label": "Mesajlaşma ve bildirim",
    "id": "messaging",
    "cardCount": 6,
    "cards": [
     "Slack",
     "Discord",
     "Microsoft Teams",
     "Telegram",
     "ntfy (anlık bildirim)",
     "E-posta (SMTP)"
    ]
   },
   {
    "label": "Geliştirme",
    "id": "dev",
    "cardCount": 4,
    "cards": [
     "GitHub",
     "GitLab",
     "Linear",
     "Jira"
    ]
   },
   {
    "label": "Bilgi ve proje yönetimi",
    "id": "knowledge",
    "cardCount": 1,
    "cards": [
     "Notion"
    ]
   },
   {
    "label": "Web ve arama",
    "id": "search",
    "cardCount": 3,
    "cards": [
     "Tavily web araması",
     "Brave Search",
     "Web sayfası okuyucu"
    ]
   },
   {
    "label": "Otomasyon",
    "id": "automation",
    "cardCount": 2,
    "cards": [
     "Giden webhook",
     "Gelen webhook (görev tetikleyici)"
    ]
   }
  ],
  "tabsNotes": "Plain buttons in .tabs. The active one has class 'on'. There is no role=tab or aria-selected. Category tabs are built from the API categories in API order.",
  "cards": {
   "selector": "main button.integ-card",
   "count": 16,
   "anatomy": "Logo initials, <b>label</b>, category_label, status chip, desc, footer. The chip reads 'Bağla' when not connected, and Bağlı/Hata/Test edilmedi when connected. The footer shows '<n> yetenek', or 'Gelen istek → orkestratör' for a trigger. When connected it also shows '· ajan erişimi: <policy>' and '<ago> önce'.",
   "activation": "Click, Enter and Space each open the editor modal (all verified).",
   "items": [
    {
     "id": "slack",
     "label": "Slack",
     "category": "Mesajlaşma ve bildirim",
     "footer": "1 yetenek",
     "actions": [
      "yazar · send_message"
     ]
    },
    {
     "id": "discord",
     "label": "Discord",
     "category": "Mesajlaşma ve bildirim",
     "footer": "1 yetenek",
     "actions": [
      "yazar · send_message"
     ]
    },
    {
     "id": "teams",
     "label": "Microsoft Teams",
     "category": "Mesajlaşma ve bildirim",
     "footer": "1 yetenek",
     "actions": [
      "yazar · send_message"
     ]
    },
    {
     "id": "telegram",
     "label": "Telegram",
     "category": "Mesajlaşma ve bildirim",
     "footer": "1 yetenek",
     "actions": [
      "yazar · send_message"
     ]
    },
    {
     "id": "ntfy",
     "label": "ntfy (anlık bildirim)",
     "category": "Mesajlaşma ve bildirim",
     "footer": "1 yetenek",
     "actions": [
      "yazar · notify"
     ]
    },
    {
     "id": "email",
     "label": "E-posta (SMTP)",
     "category": "Mesajlaşma ve bildirim",
     "footer": "1 yetenek",
     "actions": [
      "yazar · send_email"
     ]
    },
    {
     "id": "github",
     "label": "GitHub",
     "category": "Geliştirme",
     "footer": "4 yetenek",
     "actions": [
      "okur · list_issues",
      "okur · list_pull_requests",
      "yazar · create_issue",
      "yazar · comment"
     ]
    },
    {
     "id": "gitlab",
     "label": "GitLab",
     "category": "Geliştirme",
     "footer": "2 yetenek",
     "actions": [
      "okur · list_issues",
      "yazar · create_issue"
     ]
    },
    {
     "id": "linear",
     "label": "Linear",
     "category": "Geliştirme",
     "footer": "2 yetenek",
     "actions": [
      "okur · list_teams",
      "yazar · create_issue"
     ]
    },
    {
     "id": "jira",
     "label": "Jira",
     "category": "Geliştirme",
     "footer": "2 yetenek",
     "actions": [
      "okur · search",
      "yazar · create_issue"
     ]
    },
    {
     "id": "notion",
     "label": "Notion",
     "category": "Bilgi ve proje yönetimi",
     "footer": "3 yetenek",
     "actions": [
      "okur · search",
      "okur · read_page",
      "yazar · create_page"
     ]
    },
    {
     "id": "tavily",
     "label": "Tavily web araması",
     "category": "Web ve arama",
     "footer": "1 yetenek",
     "actions": [
      "okur · web_search"
     ]
    },
    {
     "id": "brave",
     "label": "Brave Search",
     "category": "Web ve arama",
     "footer": "1 yetenek",
     "actions": [
      "okur · web_search"
     ]
    },
    {
     "id": "web",
     "label": "Web sayfası okuyucu",
     "category": "Web ve arama",
     "footer": "1 yetenek",
     "actions": [
      "okur · fetch_url"
     ],
     "keyless": true
    },
    {
     "id": "webhook",
     "label": "Giden webhook",
     "category": "Otomasyon",
     "footer": "1 yetenek",
     "actions": [
      "yazar · send_event"
     ]
    },
    {
     "id": "incoming",
     "label": "Gelen webhook (görev tetikleyici)",
     "category": "Otomasyon",
     "footer": "Gelen istek → orkestratör",
     "actions": [],
     "trigger": true
    }
   ]
  },
  "buttons": [
   {
    "label": "<integration card> (x16)",
    "destructive": false,
    "opens": "modal:integration-editor"
   },
   {
    "label": "Tümü / Bağlı (n) / <category> (x7)",
    "destructive": false,
    "action": "filter grid"
   },
   {
    "label": "Kapat (modal close-x)",
    "destructive": false,
    "action": "close modal"
   },
   {
    "label": "Onayla / Otomatik / Kapalı (modal segmented)",
    "destructive": false,
    "action": "set local policy state (sent only on save)"
   },
   {
    "label": "Kaydet",
    "destructive": false,
    "mutates": "PUT /api/integrations/{id} {values, policy, enabled:true} then close",
    "doNotClick": true
   },
   {
    "label": "Kaydet ve test et",
    "destructive": false,
    "mutates": "PUT then POST /api/integrations/{id}/test; modal stays open with okbox or Err",
    "doNotClick": true,
    "busyLabel": "…"
   },
   {
    "label": "Bağlantıyı kaldır",
    "destructive": true,
    "renderedWhen": "integration.connected",
    "confirm": "native window.confirm('<label> bağlantısı ve kayıtlı anahtarı silinsin mi?')",
    "mutates": "DELETE /api/integrations/{id}",
    "doNotClick": true,
    "observed": false
   },
   {
    "label": "Adresi kopyala",
    "destructive": false,
    "renderedWhen": "incoming && hook_path",
    "action": "navigator.clipboard.writeText(hookUrl)",
    "observed": false
   },
   {
    "label": "Yeni adres üret",
    "destructive": true,
    "renderedWhen": "incoming && hook_path",
    "mutates": "POST /api/integrations/{id}/rotate (invalidates old hook URL)",
    "doNotClick": true,
    "observed": false
   },
   {
    "label": "Onayla (actions table row)",
    "destructive": false,
    "renderedWhen": "action.status==='pending'",
    "mutates": "POST /api/integration-actions/{id}/approve",
    "doNotClick": true,
    "observed": false
   },
   {
    "label": "Reddet (actions table row)",
    "destructive": true,
    "renderedWhen": "action.status==='pending'",
    "mutates": "POST /api/integration-actions/{id}/reject",
    "doNotClick": true,
    "observed": false
   }
  ],
  "links": [
   {
    "label": "Anahtar/URL nasıl alınır?",
    "where": "editor modal, when integration.docs is non-empty",
    "target": "_blank",
    "rel": "noreferrer",
    "hrefByIntegration": {
     "slack": "https://api.slack.com/messaging/webhooks",
     "discord": "https://support.discord.com/hc/en-us/articles/228383668",
     "teams": "https://learn.microsoft.com/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook",
     "telegram": "https://core.telegram.org/bots#how-do-i-create-a-bot",
     "ntfy": "https://docs.ntfy.sh/publish/",
     "email": "https://support.google.com/mail/answer/185833",
     "github": "https://github.com/settings/personal-access-tokens",
     "gitlab": "https://docs.gitlab.com/user/profile/personal_access_tokens/",
     "linear": "https://linear.app/settings/account/security",
     "jira": "https://id.atlassian.com/manage-profile/security/api-tokens",
     "notion": "https://www.notion.so/profile/integrations",
     "tavily": "https://app.tavily.com/home",
     "brave": "https://api-dashboard.search.brave.com/",
     "web": null,
     "webhook": null,
     "incoming": null
    }
   }
  ],
  "modals": [
   {
    "id": "integration-editor",
    "selector": "[role=dialog][aria-modal=true]",
    "ariaLabelPattern": "<label> ayarları",
    "library": "custom (.modal-scrim > .modal); no UI library",
    "structure": "Header: logo, h3 label, desc, close-x 'Kapat'. Body: one label.field per field (fields not marked required show '(isteğe bağlı)'), then the docs link, the 'Ajan erişimi' segmented control and action chips (only if actions exist), the 'Tetikleyici adresi' block (only for trigger), 'ℹ <test_note>', the okbox and Err. Footer: [Bağlantıyı kaldır if connected], Kaydet, Kaydet ve test et.",
    "keyboard": {
     "initialFocus": "First input/select/button that is not .close-x. Verified: Slack → password input; E-posta → 'SMTP sunucusu' input; Gelen webhook → project select; Web sayfası okuyucu → 'Onayla' segmented button.",
     "escapeCloses": true,
     "focusReturnsToCard": true,
     "closeXReturnsFocus": true,
     "scrimClickCloses": true,
     "focusTrap": false,
     "tabOrderSlack": [
      "password input (initial)",
      "link 'Anahtar/URL nasıl alınır?'",
      "Onayla",
      "Otomatik",
      "Kapalı",
      "Kaydet",
      "Kaydet ve test et",
      "OUT: body / sidebar 'Ofis'…"
     ],
     "shiftTabFromFirstField": "'Kapat', then OUT to the card behind the scrim"
    },
    "stateOnReopen": "Typed values and the policy choice reset when the modal is reopened (component remounts). Secret fields are never pre-filled.",
    "segmentedControl": {
     "label": "Ajan erişimi",
     "renderedWhen": "integration.actions.length > 0 (absent for Gelen webhook)",
     "default": "Onayla (policy 'ask' for every integration)",
     "activeIndicator": ".seg button.on (no aria-pressed / role=radio)",
     "options": [
      {
       "label": "Onayla",
       "value": "ask",
       "hint": "Ajanlar okuyabilir; dışarıya gönderen her işlem sizin onayınızı bekler."
      },
      {
       "label": "Otomatik",
       "value": "auto",
       "hint": "Ajanlar tüm işlemleri onaysız çalıştırır. Yalnızca güvendiğiniz servisler için."
      },
      {
       "label": "Kapalı",
       "value": "off",
       "hint": "Ajanlar bu entegrasyonu görmez."
      }
     ],
     "verified": "Each click moves .on and swaps the hint text right away. Nothing is persisted until Kaydet."
    },
    "variants": {
     "slack": {
      "fields": [
       {
        "name": "webhook_url",
        "label": "Incoming Webhook URL",
        "type": "password",
        "required": true,
        "htmlRequired": false,
        "autocomplete": "off",
        "placeholder": "https://hooks.slack.com/services/…",
        "validations": [
         "server-side only"
        ],
        "sampleValid": "https://hooks.slack.com/services/T000/B000/XXXXXXXX",
        "sampleInvalid": "not-a-url"
       }
      ],
      "testNote": "ℹ Test, kanala kısa bir deneme mesajı gönderir.",
      "chips": [
       "yazar · send_message"
      ],
      "observedTypingInvalid": "Typing 'not-a-url' shows no client-side error. The field stays type=password."
     },
     "email": {
      "fields": [
       {
        "name": "host",
        "label": "SMTP sunucusu",
        "type": "text",
        "required": true,
        "placeholder": "smtp.gmail.com",
        "sampleValid": "smtp.gmail.com",
        "sampleInvalid": ""
       },
       {
        "name": "port",
        "label": "Port",
        "type": "text",
        "required": true,
        "default": "587",
        "prefilled": "587",
        "sampleValid": "587",
        "sampleInvalid": "abc",
        "observed": "'abc' is accepted with no error; no numeric constraint"
       },
       {
        "name": "username",
        "label": "Kullanıcı adı",
        "type": "text",
        "required": true,
        "placeholder": "",
        "sampleValid": "qa-test@example.com",
        "sampleInvalid": ""
       },
       {
        "name": "password",
        "label": "Şifre / uygulama şifresi",
        "type": "password",
        "required": true,
        "placeholder": "",
        "sampleValid": "test-app-password",
        "sampleInvalid": ""
       },
       {
        "name": "sender",
        "label": "Gönderen adresi",
        "type": "text",
        "required": true,
        "placeholder": "ben@ornek.com",
        "sampleValid": "qa-test@example.com",
        "sampleInvalid": "not-an-email"
       },
       {
        "name": "allowed_to",
        "label": "İzinli alıcılar (virgülle, boş = yalnızca gönderen) (isteğe bağlı)",
        "type": "text",
        "required": false,
        "sampleValid": "a@example.com, b@example.com",
        "sampleInvalid": "a@@x"
       }
      ],
      "testNote": "ℹ Test mesaj göndermez; SMTP oturumu açıp kapatır.",
      "chips": [
       "yazar · send_email"
      ]
     },
     "incoming": {
      "fields": [
       {
        "name": "project_id",
        "label": "Görevin çalışacağı proje",
        "type": "select",
        "role": "combobox",
        "required": true,
        "options": [
         {
          "label": "Proje seçin",
          "value": "",
          "disabled": true,
          "selectedByDefault": true
         },
         {
          "label": "hesapmakinesi",
          "value": "<project id>"
         }
        ],
        "emptyProjectsPlaceholder": "Önce Projeler ekranından bir proje ekleyin",
        "sampleValid": "hesapmakinesi",
        "sampleInvalid": "(leave on 'Proje seçin')"
       }
      ],
      "segmentedControl": false,
      "docsLink": false,
      "triggerBlock": "'Tetikleyici adresi' + 'Kaydedince adres oluşur.' (not connected). Once saved it shows a curl code.hook, 'Adresi kopyala', 'Yeni adres üret' and a 127.0.0.1-only note (source only).",
      "footer": [
       "Kaydet",
       "Kaydet ve test et"
      ]
     },
     "web": {
      "fields": [],
      "keyless": true,
      "docsLink": false,
      "segmentedControl": true,
      "chips": [
       "okur · fetch_url"
      ],
      "initialFocus": "Onayla",
      "footer": [
       "Kaydet",
       "Kaydet ve test et"
      ]
     },
     "github": {
      "fields": [
       {
        "name": "token",
        "label": "Personal access token",
        "type": "password",
        "required": true,
        "placeholder": "github_pat_…",
        "sampleValid": "github_pat_TEST000",
        "sampleInvalid": ""
       },
       {
        "name": "default_repo",
        "label": "Varsayılan depo (isteğe bağlı)",
        "type": "text",
        "required": false,
        "placeholder": "kullanici/depo",
        "sampleValid": "owner/repo",
        "sampleInvalid": "no-slash"
       }
      ],
      "chips": [
       "okur · list_issues",
       "okur · list_pull_requests",
       "yazar · create_issue",
       "yazar · comment"
      ],
      "testNote": null
     },
     "telegram": {
      "fields": [
       {
        "name": "bot_token",
        "label": "Bot token (BotFather)",
        "type": "password",
        "required": true,
        "placeholder": "123456:ABC…",
        "sampleValid": "123456:ABC-test",
        "sampleInvalid": "abc"
       },
       {
        "name": "chat_id",
        "label": "Chat ID",
        "type": "text",
        "required": true,
        "placeholder": "ör. 123456789 veya @kanal",
        "sampleValid": "@qa_test_channel",
        "sampleInvalid": ""
       }
      ],
      "testNote": "ℹ Test mesaj göndermez; botun kimliğini doğrular (getMe)."
     },
     "otherFieldDefinitionsFromApi": {
      "discord": [
       "webhook_url|Webhook URL|secret|req|https://discord.com/api/webhooks/…"
      ],
      "teams": [
       "webhook_url|Webhook URL|secret|req|https://….webhook.office.com/…"
      ],
      "ntfy": [
       "topic_url|Konu adresi|req|https://ntfy.sh/benim-gizli-konum",
       "token|Erişim token'ı (isteğe bağlı)|secret|opt"
      ],
      "gitlab": [
       "token|Personal access token|secret|req|glpat-…",
       "base_url|Sunucu|req|default https://gitlab.com",
       "default_project|Varsayılan proje|opt|grup/proje"
      ],
      "linear": [
       "api_key|Personal API key|secret|req|lin_api_…"
      ],
      "jira": [
       "base_url|Site|req|https://firma.atlassian.net",
       "email|Atlassian e-postası|req",
       "api_token|API token|secret|req"
      ],
      "notion": [
       "token|Internal integration secret|secret|req|ntn_…",
       "default_parent|Varsayılan üst sayfa ID|opt"
      ],
      "tavily": [
       "api_key|API key|secret|req|tvly-…"
      ],
      "brave": [
       "api_key|API key|secret|req"
      ],
      "webhook": [
       "url|Webhook URL|secret|req|https://…",
       "header|Ek başlık (isteğe bağlı, Ad: değer)|secret|opt"
      ]
     }
    },
    "validation": "No client-side validation at all. No input has an HTML 'required' attribute, there is no pattern/min/max, and typing invalid values shows no message. Required-ness is shown only by the missing '(isteğe bağlı)' suffix. All validation is server-side and appears in the modal via <Err> after Kaydet / Kaydet ve test et (not probed, because saving is forbidden)."
   }
  ],
  "tables": [
   {
    "id": "integration-actions",
    "title": "Entegrasyon işlemleri",
    "subtitle": "ajanların istediği son işlemler",
    "selector": "section.panel .act-table .act-row",
    "renderedWhen": "actions.length > 0. Not rendered in the observed state (0 actions).",
    "rowLimit": 30,
    "columns": [
     "status dot (.st-<status>)",
     "integration label (b)",
     "action name (.mono)",
     "actor without 'agent:' prefix · '<ago> önce'",
     "pending: JSON args (first 90 chars); otherwise result (first 90 chars, full in title)",
     "pending: Onayla/Reddet buttons; otherwise status chip"
    ],
    "statusChips": {
     "pending": "Onay bekliyor",
     "done": "Çalıştı (ok)",
     "failed": "Başarısız (err)",
     "rejected": "Reddedildi",
     "running": "Çalışıyor"
    },
    "sortable": false,
    "filterable": false,
    "pagination": false,
    "rowActions": [
     "Onayla (approve)",
     "Reddet (reject)"
    ],
    "notes": "Not a semantic table (divs, no headers). After approve/reject the whole view reloads. Seeding is needed to test this panel."
   }
  ]
 },
 "flows": [
  "Open the Integrations view from the sidebar and see 16 cards plus hero stats (0/16, 0, 0)",
  "Filter cards by category tab (Tümü, Bağlı (n), 5 categories) and check the per-tab card set",
  "Live search by name/description, case-insensitive, combined with the active tab",
  "Open the editor modal for a secret-URL integration (Slack), type into the password field, cancel with Escape, focus returns to the card",
  "Open the multi-field editor (E-posta SMTP): Port prefilled 587, optional field marked '(isteğe bağlı)'",
  "Open the incoming webhook editor: project select with disabled placeholder, 'Kaydedince adres oluşur.', no segmented control",
  "Open the keyless editor (Web sayfası okuyucu): no fields, focus lands on the 'Onayla' segment",
  "Switch the agent-access policy Onayla/Otomatik/Kapalı and check the hint text changes; reopen resets to the saved policy",
  "Close the modal with the Kapat button, Escape, and a scrim click",
  "Open a card with the keyboard (Enter and Space)",
  "(Mutating, test-runner only, with fixtures) Kaydet and Kaydet ve test et for an integration; check the PUT/POST, the chip changing to Bağlı/Hata/Test edilmedi, and hero/Bağlı (n) incrementing",
  "(Mutating, seeded) Remove a connection via 'Bağlantıyı kaldır' with the native confirm dialog (cancel path is safe)",
  "(Mutating, seeded) Incoming webhook after save: copy the hook URL; rotate it via 'Yeni adres üret'",
  "(Seeded) Actions history: pending row shows Onayla/Reddet; approve/reject updates the status chip and hero counts"
 ],
 "assertions": [
  "Hero shows '0/16' 'bağlı entegrasyon', '0' 'onay bekleyen işlem', '0' 'çalışan işlem (son 100)' with no data",
  "Exactly 16 button.integ-card render under 'Tümü'; each unconnected card shows chip 'Bağla'",
  "Tab counts: Bağlı(0)=0, Mesajlaşma ve bildirim=6, Geliştirme=4, Bilgi ve proje yönetimi=1, Web ve arama=3, Otomasyon=2; the clicked tab gets class 'on'",
  "Search 'slack' → [Slack]; 'GITHUB' → [GitHub]; 'arama' → [Tavily web araması, Brave Search]; 'webhook' → Slack, Discord, Microsoft Teams, Giden webhook, Gelen webhook (matches desc); 'zzzz' → 0 cards",
  "Gelen webhook card footer reads 'Gelen istek → orkestratör'; GitHub reads '4 yetenek', Notion '3 yetenek'",
  "Clicking a card opens role=dialog aria-modal=true named '<label> ayarları'",
  "On open, focus is inside the dialog on the first input/select (Slack password input, Gelen webhook select) or on 'Onayla' for Web sayfası okuyucu",
  "Escape closes the dialog and document.activeElement is the originating card",
  "Kapat and scrim click close the dialog; focus returns to the card",
  "Secret fields render as type=password with autocomplete=off and are empty",
  "E-posta Port input is prefilled with '587'; 'İzinli alıcılar…' shows '(isteğe bağlı)'",
  "Gelen webhook select has a disabled, selected 'Proje seçin' option plus the project 'hesapmakinesi'; text 'Kaydedince adres oluşur.' is visible; no Ajan erişimi segmented control",
  "Segmented control: clicking Otomatik/Kapalı/Onayla moves .on and shows the matching hint text",
  "Docs link 'Anahtar/URL nasıl alınır?' opens in target=_blank with the integration's docs URL; absent for web, webhook, incoming",
  "Reopening the modal after typing shows empty fields and policy back to 'Onayla'",
  "The Entegrasyon işlemleri panel is not rendered when there are no actions"
 ],
 "findings": [
  {
   "severity": "medium",
   "area": "a11y/modal",
   "issue": "No focus trap. Tab after 'Kaydet ve test et' leaves the dialog to body/sidebar, and Shift+Tab from 'Kapat' reaches the cards behind the scrim, even though aria-modal=true."
  },
  {
   "severity": "low",
   "area": "a11y/modal",
   "issue": "Body scroll is not locked while the modal is open (body overflow: visible)."
  },
  {
   "severity": "low",
   "area": "a11y",
   "issue": "Category tabs and the policy segmented control show state only through class 'on'. There is no role=tab/aria-selected or aria-pressed/radiogroup."
  },
  {
   "severity": "low",
   "area": "search",
   "issue": "The query is not trimmed: '  slack' (leading spaces) returns 0 results."
  },
  {
   "severity": "low",
   "area": "search/i18n",
   "issue": "Uses toLowerCase(), not a Turkish-locale lowercase, so 'gİthub' (dotted capital I) does not match GitHub."
  },
  {
   "severity": "low",
   "area": "empty-state",
   "issue": "No empty-state message when the search matches nothing or the 'Bağlı (0)' tab is empty; the grid is just blank."
  },
  {
   "severity": "low",
   "area": "validation",
   "issue": "No client-side validation. Required fields have no HTML required attribute, and Port accepts 'abc'. All errors depend on the server response."
  },
  {
   "severity": "info",
   "area": "ux",
   "issue": "The 'Kaydet ve test et' button also appears for the incoming webhook trigger, which has no test_note."
  }
 ],
 "api": [
  {
   "method": "GET",
   "url": "/api/integrations",
   "status": 200,
   "when": "view load + reload after every save/test/delete/rotate/approve/reject and on each new store event"
  },
  {
   "method": "GET",
   "url": "/api/projects",
   "status": 200
  },
  {
   "method": "GET",
   "url": "/api/integration-actions",
   "status": 200,
   "observed": "[]"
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
   "note": "app shell"
  },
  {
   "method": "GET",
   "url": "/api/servers",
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
   "url": "/api/approvals",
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
   "method": "PUT",
   "url": "/api/integrations/{id}",
   "status": null,
   "note": "source only, not triggered; body {values, policy, enabled:true}"
  },
  {
   "method": "POST",
   "url": "/api/integrations/{id}/test",
   "status": null,
   "note": "source only, not triggered"
  },
  {
   "method": "DELETE",
   "url": "/api/integrations/{id}",
   "status": null,
   "note": "source only, not triggered; behind window.confirm"
  },
  {
   "method": "POST",
   "url": "/api/integrations/{id}/rotate",
   "status": null,
   "note": "source only, not triggered"
  },
  {
   "method": "POST",
   "url": "/api/integration-actions/{id}/approve",
   "status": null,
   "note": "source only, not triggered"
  },
  {
   "method": "POST",
   "url": "/api/integration-actions/{id}/reject",
   "status": null,
   "note": "source only, not triggered"
  }
 ],
 "console": {
  "errors": [],
  "warnings": []
 },
 "testingNotes": {
  "isolation": "All analysis ran in fresh browser.newContext() instances, created and closed inside each browser_run_code call. The page shared with other agents was never driven. browser_run_code globals do not persist between calls, so do one context per call.",
  "mutationsAvoided": "Kaydet, Kaydet ve test et, Bağlantıyı kaldır, Yeni adres üret, Onayla/Reddet (actions), Kilitle and Agent Space'i kapat were never clicked. No network writes were made.",
  "seedingNeeded": "To cover connected-card chips, the Bağlı (n) tab, the hook URL block, 'Bağlantıyı kaldır' and the actions table, the test runner needs a connected integration (for example 'web', which is keyless; saving it with PUT is the cheapest seed) and some pending/done integration actions.",
  "memory": "Write is not available to this agent, so nothing was saved to agent memory."
 }
}
```
