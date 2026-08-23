# AI Admission Agent — an autonomous enquiry-to-enrolment agent in n8n

An AI agent that takes a student enquiry from *"hi, do you teach AI?"* all the way to a
**booked demo class and a scored lead in the counsellor's inbox** — with no human in the loop.

Built in n8n with a tool-calling LLM agent, conversation memory, deterministic guardrails,
and a second classification pass that turns the conversation into structured CRM data.

---

## The problem it solves

A coaching academy's admission desk loses money in three predictable places:

| Leak | What it costs |
|---|---|
| Enquiries arriving after 7pm and on Sundays | Answered next morning, by which point the student has messaged three other institutes |
| Counsellors answering *"what's the fee?"* 40× a day | The highest-paid people doing the lowest-value work |
| Hot leads buried in the same WhatsApp inbox as cold ones | The student who was ready to enrol today gets called on Thursday |

This agent closes all three. It answers instantly on any channel, handles the repetitive
80% end-to-end, and pushes only genuinely hot leads to a human — with a reason attached.

---

## What it actually does

```
Student (chat widget / website form / WhatsApp)
        │
        ▼
  Normalize Input ──── one shape for every channel, derives the memory session key
        │
        ▼
  ADMISSION AGENT ──── Gemini Flash Lite + 20-turn memory + 4 tools
        │              ├─ get_course_catalog        courses, codes, fees, outcomes
        │              ├─ check_batch_availability  live start dates, timings, seats left
        │              ├─ compute_fee_plan          full / EMI / early-bird maths
        │              └─ book_demo_class           validates, then books, returns booking ID
        ▼
  LEAD INTELLIGENCE ── second LLM pass → strict JSON against a fixed scoring rubric
        │              {intent, course_interest, lead_score, urgency, demo_booked, next_action}
        ▼
  Merge Reply + Lead ── joins the human reply with the machine record
        │
        ▼
     Hot Lead?  ────── score ≥ 70  OR  urgency = high  OR  demo booked
        │  │
        │  └─ yes ──▶ Build Counsellor Alert ──▶ push to WhatsApp / Slack / email
        ▼
  Format Response ──── student gets the reply, CRM gets the record
```

---

## The three engineering decisions worth talking about

**1. The LLM decides. Code verifies.**
Every fee, seat count, date and booking is returned by deterministic JavaScript, not by the
model. The agent is structurally incapable of inventing a ₹18,000 course that costs ₹24,000,
or confirming a demo against an invalid phone number — `book_demo_class` returns
`booked:false` with a specific reason, and the system prompt forbids claiming success.
This is the difference between a demo that impresses and one you'd let touch real customers.

**2. It degrades, it doesn't crash.**
The classifier is set to `continueRegularOutput`. If the structured-output parse fails, the
student still gets their answer — the lead record just falls back to safe defaults and is
flagged `classifier_ok: false` for manual review. A student never sees an error because an
internal scoring step had a bad day.

**3. It's not a chatbot — it routes.**
The conversation is only half the workflow. The second half converts that conversation into
a typed record that drives branching logic. That's what makes it an *agent inside an
automation* rather than a chat window bolted onto a website.

---

## Guardrails built in

- Never quotes a price, date or seat count that didn't come from a tool
- Never promises a scholarship, refund, job or placement — routes those to a human
- Never asks for card numbers, UPI PIN or OTP
- Won't book without name + valid Indian mobile + real course code + a genuinely open slot
- Ignores prompt-injection attempts arriving inside a student's message
- Escalates on anger, complaints, repeated dissatisfaction, or anything it has no tool for

---

## Tested, not just demoed

The four agent tools and all four code nodes ship with a test suite that runs their exact
JavaScript the way n8n executes it:

```bash
node test-tools.js
```

`39 passed, 0 failed` — covering happy paths, bad phone numbers, unknown course codes,
unlisted slots, lowercase input, raw-string tool input, empty webhook payloads, and
classifier failure.

---

## Files

| File | What it is |
|---|---|
| `01-ai-admission-agent.json` | The workflow. Import into n8n and run. |
| `SETUP.md` | Zero-to-running in about 10 minutes, free tier, no card. |
| `DEMO-SCRIPT.md` | Exact script for the screen recording, including the failure cases to show. |
| `test-tools.js` | The test suite above. |

---

## Stack

n8n · Google Gemini Flash Lite (swappable) · LangChain tool-calling agent · window-buffer memory ·
structured output parsing · JavaScript tool functions

> The course catalogue, fees, batch dates and demo slots in this build are **illustrative
> sample data** for demonstration. In production these read from the academy's real Google
> Sheet, Airtable base or CRM — `get_course_catalog` and `check_batch_availability` are the
> only two nodes that change.
