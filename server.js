// server.js
// Backend for the plumber missed-call/booking voice agent.
// Vapi (or Bland/Retell) calls into this server via "function calls" /
// "tool calls" during a live phone conversation. This server decides
// availability, books jobs, and logs every call as a lead record you
// can show a prospect ("here's what the bot did with your calls").

const express = require("express");
const bodyParser = require("body-parser");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const app = express();
app.use(bodyParser.json());

const DATA_DIR = path.join(__dirname, "data");
const LEADS_FILE = path.join(DATA_DIR, "leads.json");
const BOOKINGS_FILE = path.join(DATA_DIR, "bookings.json");

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
if (!fs.existsSync(LEADS_FILE)) fs.writeFileSync(LEADS_FILE, "[]");
if (!fs.existsSync(BOOKINGS_FILE)) fs.writeFileSync(BOOKINGS_FILE, "[]");

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, "utf-8"));
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// ---------------------------------------------------------------------
// BUSINESS RULES (swap these per-client — this is the only bit that
// changes when you resell this to a new plumber, HVAC co, electrician)
// ---------------------------------------------------------------------
const BUSINESS_CONFIG = {
  name: "Acme Plumbing",
  workingHours: { start: 8, end: 18 }, // 8am - 6pm, local time
  emergencySurcharge: true,
  slotLengthMinutes: 60,
  // crude in-memory slot list for the demo — replace with real calendar
  // (Google Calendar / Housecall Pro / ServiceTitan API) in production
};

// naive available-slot generator: next 5 weekdays, 4 slots/day, minus
// anything already booked
function getAvailableSlots() {
  const bookings = readJSON(BOOKINGS_FILE);
  const bookedTimes = new Set(bookings.map((b) => b.slotId));
  const slots = [];
  const now = new Date();

  for (let d = 0; d < 5; d++) {
    const day = new Date(now);
    day.setDate(day.getDate() + d + 1); // start from tomorrow
    ["09:00", "11:00", "14:00", "16:00"].forEach((time) => {
      const slotId = `${day.toISOString().slice(0, 10)}_${time}`;
      if (!bookedTimes.has(slotId)) {
        slots.push({
          slotId,
          date: day.toISOString().slice(0, 10),
          time,
        });
      }
    });
  }
  return slots.slice(0, 6); // offer at most 6 options to keep the call short
}

// ---------------------------------------------------------------------
// WEBHOOK: Vapi sends a POST here for every "tool call" the assistant
// makes mid-conversation, and also sends call lifecycle events
// (call started, call ended, transcript ready).
// ---------------------------------------------------------------------
app.post("/webhook", (req, res) => {
  const message = req.body?.message;

  if (!message) {
    return res.status(400).json({ error: "No message payload" });
  }

  // --- Tool/function calls from the live agent ---
  if (message.type === "tool-calls") {
    const toolCalls = message.toolCallList || message.toolCalls || [];
    const results = toolCalls.map((call) => {
      const { name, arguments: args } = call.function || call;
      return handleToolCall(name, args, call);
    });
    return res.json({ results });
  }

  // --- Call ended: log it as a lead regardless of outcome ---
  if (message.type === "end-of-call-report") {
    const call = message.call || {};
    const analysis = message.analysis || {};
    const leads = readJSON(LEADS_FILE);
    leads.push({
      timestamp: new Date().toISOString(),
      callerNumber: call.customer?.number || "unknown",
      durationSeconds: message.durationSeconds || null,
      summary: analysis.summary || message.summary || "",
      structuredData: analysis.structuredData || {},
      transcript: message.transcript || "",
      recordingUrl: message.recordingUrl || null,
    });
    writeJSON(LEADS_FILE, leads);
    console.log("Lead logged:", call.customer?.number);
  }

  res.sendStatus(200);
});

function handleToolCall(name, args, rawCall) {
  const toolCallId = rawCall.id || rawCall.toolCallId;

  if (name === "check_availability") {
    const slots = getAvailableSlots();
    return {
      toolCallId,
      result: JSON.stringify({
        available_slots: slots,
        message:
          slots.length > 0
            ? "Here are the open slots."
            : "No slots open in the next 5 days — offer emergency dispatch instead.",
      }),
    };
  }

  if (name === "book_appointment") {
    const { slotId, customerName, customerPhone, issueDescription, isEmergency } = args;
    const bookings = readJSON(BOOKINGS_FILE);

    const alreadyTaken = bookings.some((b) => b.slotId === slotId);
    if (alreadyTaken) {
      return {
        toolCallId,
        result: JSON.stringify({
          success: false,
          message: "That slot was just taken — ask the caller to pick another.",
        }),
      };
    }

    bookings.push({
      slotId,
      customerName,
      customerPhone,
      issueDescription,
      isEmergency: !!isEmergency,
      bookedAt: new Date().toISOString(),
    });
    writeJSON(BOOKINGS_FILE, bookings);

    return {
      toolCallId,
      result: JSON.stringify({
        success: true,
        message: `Booked ${customerName} for ${slotId}. Confirmation should be read back to the caller.`,
      }),
    };
  }

  return {
    toolCallId,
    result: JSON.stringify({ error: `Unknown tool: ${name}` }),
  };
}

// ---------------------------------------------------------------------
// Simple endpoints to view what happened — this is what you screen-share
// with a prospect: "here's every call the bot handled this week"
// ---------------------------------------------------------------------
app.get("/leads", (req, res) => {
  res.json(readJSON(LEADS_FILE));
});

app.get("/bookings", (req, res) => {
  res.json(readJSON(BOOKINGS_FILE));
});

app.get("/", (req, res) => {
  res.send(`${BUSINESS_CONFIG.name} voice agent backend is running.`);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
