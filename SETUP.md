# Setup — zero to a running agent in ~15 minutes

No credit card. No self-hosting. One free API key.

> Every step below was walked end-to-end on a fresh n8n Cloud account and a fresh Google
> account. The troubleshooting section covers the two errors that actually came up, not
> hypothetical ones.

---

## Step 1 — Get a free Gemini API key (2 min)

1. Go to **https://aistudio.google.com/apikey**
2. Sign in with any Google account
3. Click **Create API key** → **Create API key in new project**
4. Copy the key (starts with `AIza…`)

Free tier, no billing setup. Don't commit this key to the repo or paste it in screenshots.

> Prefer OpenAI or Claude? See *Swapping the model* at the bottom — it's a one-node change.

---

## Step 2 — Get n8n running (5 min)

**Option A — n8n Cloud (recommended)**

1. **https://n8n.io** → **Get started free**
2. Decline the cookie banner, sign up, verify your email
3. Wait for *"Your workspace is ready"* → **Start automating**

You get a 14-day trial with 1000 executions and — importantly — a **public URL**, so the
chat and webhook work in a screen recording and can be shared with an interviewer.

> n8n may drop you on an **AI Assistant** page asking *"What do you want to automate?"*
> Ignore it — you already have a finished workflow. Go to `<yourname>.app.n8n.cloud/workflow/new`
> or click the 🏠 home icon in the left sidebar.

**Option B — self-hosted**

```bash
npx n8n
```

Opens at `localhost:5678`. Works, but the URLs are local-only so you can't share a live link.

---

## Step 3 — Import the workflow (1 min)

1. Open a new workflow (blank canvas)
2. Click the **⋯** menu next to the workflow name at the top
3. **Import from File…** → select `01-ai-admission-agent.json`
4. **Ctrl+S**

You should see ~20 nodes and 4 coloured sticky notes. Saving produces no visual change —
if the **Publish** button goes from greyed-out to solid, it saved.

---

## Step 4 — Connect the API key (3 min)

1. **Double-click the `Gemini Flash Lite` node** — the circle with the multicoloured Google
   "G", first in the row of small round nodes *below* the Admission Agent.
   *(Zoom in with `Ctrl` + scroll, or use the 🔍 in the right toolbar and search "Gemini".)*
2. Under **Credential** → **Connect to Google Gemini(PaLM) Api**
3. Paste your `AIza…` key into **API Key**. Leave **Host** at its default.
4. Wait for the green ✓, close the credential dialog
5. Open the **Model** dropdown and confirm a model is selected — **see the 404 note below**
6. Close the node → **Ctrl+S**

This is the only credential the whole workflow needs. The same model node feeds both the
agent and the classifier; everything else is plain JavaScript.

---

## Step 5 — Run it

Click **Open chat** at the bottom (*not* "Execute workflow" — this is a chat-triggered
workflow). If the chat input is cut off, drag the panel divider upward.

Send:

> `I want to learn AI automation but I'm from a non-tech background`

**Success looks like this:** the reply names the course code `AIA-101` and says `10 weeks`.
Those values only exist inside `get_course_catalog`, so seeing them proves the agent called
the tool instead of inventing an answer.

Then walk the rest of the path:

| Send this | Expected behaviour |
|---|---|
| `When does it start and can I do it online? I have a job` | Calls `check_batch_availability`, surfaces "only 4 seats left" |
| `24k is a lot. Any EMI?` | Calls `compute_fee_plan`, returns 3 instalments |
| `Ok book me a demo. Rahul Das, 9864012345` | **Does not book** — asks for a slot |
| `Can I do 27th August 5pm?` | Books, returns a `DEMO-AIA-#####` ID |

Then hit the **↺ reset** icon next to `Session:` and try `Book me a demo, my number is 12345`
— it must refuse and ask for a valid number.

---

## Step 6 — Activate the production webhook (optional)

Toggle **Publish** (top right). Your endpoint goes live at:

```
https://<yourname>.app.n8n.cloud/webhook/admission-enquiry
```

```bash
curl -X POST https://YOURNAME.app.n8n.cloud/webhook/admission-enquiry -H "Content-Type: application/json" -d "{\"message\":\"What are the fees for the data analytics course?\",\"phone\":\"9864012345\"}"
```

Returns the student-facing `output`, the scored `lead` object, and `meta.escalated`.

---

## Troubleshooting

### `404 — The resource you are requesting could not be found`

```
[GoogleGenerativeAI Error]: Error fetching from
https://generativelanguage.googleapis.com/v1beta/models/<name>:streamGenerateContent
[404 Not Found] This model ... is not found
```

**Cause:** Google renamed or retired that model ID. This *will* happen again over time.

**Fix:** open the `Gemini Flash Lite` node → click the **Model** dropdown → wait for the live
list to load → pick any model with `flash` in the name. Avoid anything with `embedding`,
`vision`, `imagen`, `tts`, `audio`, or `robotics` — those aren't chat models.

### `503 — Service unavailable / experiencing high demand`

**Cause:** Google's free tier is congested. Not a workflow problem — if you see a token count
in the log, your prompt was built and sent correctly.

**Fix, in order:**
1. Resend — 503s are usually transient
2. Switch to a less-loaded model. **`models/gemini-flash-lite-latest` is the one this build
   ships with and the one that proved most reliable.** `-latest` aliases for the newest
   flagship model are the most congested.
3. The node already retries 5× with a 2s backoff (Settings tab). Raise it if needed.

### Other

| Symptom | Fix |
|---|---|
| Agent replies but invents fees | Check all 4 tools are connected to the agent's **Tool** port (dotted lines) |
| `Lead Intelligence` shows a warning triangle | Expected by design — it's set to continue on error. The student reply still went out. |
| Chat panel input not visible | Drag the divider above "Chat" upward, or `Ctrl` `-` to zoom out |
| Red error persists after a fix | It's stale output from the previous run. Check the URL inside it — if it names the old model, ignore it and resend. |
| Webhook 404 | Workflow must be **Published**. Test URLs use `/webhook-test/`, live ones `/webhook/` |

---

## Swapping the model

Delete the `Gemini Flash Lite` node, add **OpenAI Chat Model** or **Anthropic Chat Model**,
and drag its output to the **Model** port on *both* `Admission Agent` and `Lead Intelligence`.
Nothing else changes — tools, prompts and routing are model-agnostic.

Worth saying in the interview: *"the model is a swappable component, not the architecture."*

---

## Making it production-real (the "what's next" answer)

1. **Replace the two data tools** — `get_course_catalog` and `check_batch_availability`
   become Google Sheets / Airtable / Postgres reads. Same tool interface, live data.
2. **`book_demo_class` writes to Google Calendar** and appends a CRM row instead of returning
   a synthetic booking ID.
3. **Wire the alert branch** — `Build Counsellor Alert` already emits `alert.subject` and
   `alert.body`; add a Gmail, Slack or WhatsApp Cloud API node after it.
4. **Add a scheduled digest** — a 9am Schedule Trigger that emails the director yesterday's
   leads and conversion count.
5. **Add a human-handoff flag** — pause the agent for a session once a counsellor replies,
   so the bot doesn't talk over a human.
