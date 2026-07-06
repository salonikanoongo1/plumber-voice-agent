# Missed-Call Booking Agent — Plumber Wedge (MVP)

A voice agent that answers calls a plumbing company misses, qualifies the
job (emergency vs routine), and books an appointment straight into your
backend — with every call logged so you can show a prospect concrete proof
("here's what the bot did with your calls this week").

This is built generic on purpose: the code doesn't change per trade, only
`vapi-assistant-config.json`'s prompt and the business rules in
`server.js` do. Same system → HVAC, electricians, later.

## What's here

- `server.js` — Express backend. Vapi calls this mid-conversation to check
  slots and book appointments, and logs every completed call as a lead.
- `vapi-assistant-config.json` — the agent's brain: system prompt + the two
  tools it can call (`check_availability`, `book_appointment`).
- `data/leads.json` / `data/bookings.json` — auto-created log files.

## Setup (fastest path to a live demo)

1. **Get a Vapi account** (vapi.ai) — free tier is enough for a demo.
   Vapi handles the phone number, speech-to-text, text-to-speech, and the
   conversation loop. You just supply the prompt + your webhook.

2. **Deploy `server.js` somewhere public** (Render, Railway, Fly.io, or a
   $5 VPS all work). It needs to be reachable over HTTPS since Vapi calls
   it live during phone calls.
   ```
   npm install
   node server.js
   ```

3. **Create the assistant in Vapi** using `vapi-assistant-config.json` —
   either paste it into the Vapi dashboard's assistant JSON editor, or
   POST it to Vapi's `/assistant` API. Update:
   - `serverUrl` → your deployed backend's `/webhook` URL
   - `voice.voiceId` → pick a natural voice in the Vapi/11labs voice
     library (test a few — voice quality is what makes this feel real vs
     gimmicky)

4. **Buy or forward a phone number** to the Vapi assistant. For a demo,
   you can literally forward the prospect's *existing* missed calls (many
   phone systems support conditional call forwarding after N rings) so it
   only kicks in when they don't pick up — the least disruptive pitch.

5. **Test it yourself** — call the number, play a "burst pipe" scenario
   and a "want a quote for a faucet" scenario. Check `/leads` and
   `/bookings` on your backend afterward to see it logged.

## The actual go-to-market (this matters more than the code)

- Pick 5 local plumbers (or your city's Google Maps listings).
- Call or visit. Say something like: *"I built a tool that answers your
  phone when you can't — books the job straight onto your calendar. Want
  me to run it on your missed calls for a week, free, and show you what
  it caught?"*
- Forward their line to your Vapi number during off-hours only, to start
  — lowest-friction ask.
- After a week, show them the `/leads` log: real calls, real jobs it
  booked. That log is your entire sales pitch — you don't need a deck.
- Price: start at $200–400/month flat. Raise it once you have 2-3 paying
  customers and can show a track record.

## Swapping to a new trade later

Only two things change:
1. `systemPrompt` in `vapi-assistant-config.json` (different qualifying
   questions — e.g. electricians ask about breaker trips / code issues
   instead of leaks).
2. `BUSINESS_CONFIG` and slot logic in `server.js` if hours/booking rules
   differ.

Everything else — the webhook, the booking logic, the lead log — is
reusable as-is.

## Known limitations of this MVP (fine for a demo, fix before charging real money)

- Slot storage is a flat JSON file, not a real calendar. Swap in Google
  Calendar API or the client's existing scheduling tool (Housecall Pro,
  ServiceTitan) once you have a paying customer.
- No auth on the `/leads` and `/bookings` endpoints — add basic auth or a
  token before deploying with a real client's data.
- No SMS confirmation to the customer after booking — worth adding via
  Twilio once you're past the free-trial pitch, since it noticeably
  increases perceived professionalism.
