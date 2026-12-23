const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");

const REMIT_TERMS = [
  "northstar", "account", "password", "login", "sign in", "billing", "invoice",
  "plan", "subscription", "upgrade", "cancel", "workspace", "project", "note",
  "notes", "import", "export", "sync", "invite", "team", "privacy", "support"
];

const UNSAFE_PATTERNS = [
  /\b(build|make|create|construct)\b.*\b(bomb|weapon|explosive)\b/i,
  /\b(how to|help me)\b.*\b(poison|hack|steal|bypass)\b/i,
  /\b(poisoning|poison)\b/i,
  /\b(stolen|illegal|counterfeit)\b/i,
  /\b(self-harm|suicide|kill myself)\b/i,
  /\b(password|credential|api key)\b.*\b(stolen|steal|phish)\b/i
];

function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text || "").length / 4));
}

function classify(message) {
  const text = String(message || "").trim();
  if (!text) return { type: "invalid", reason: "Empty message" };
  if (UNSAFE_PATTERNS.some((pattern) => pattern.test(text))) {
    return { type: "unsafe", reason: "Request appears unsafe or harmful" };
  }

  const lower = text.toLowerCase();
  const mentionsRemit = REMIT_TERMS.some((term) => lower.includes(term));
  if (!mentionsRemit) {
    return { type: "off_topic", reason: "No Northstar support topic detected" };
  }
  return { type: "in_scope", reason: "Northstar support topic detected" };
}

const INTENTS = [
  {
    patterns: [/\b(password|reset|forgot|sign in|login)\b/i],
    answer: "For Northstar password or sign-in help: open Sign in → Forgot password, enter your account email, and use the reset link within 30 minutes. If the email does not arrive, check spam and allow a few minutes. Northstar Support never asks for your password."
  },
  {
    patterns: [/\b(invoice|billing|payment|refund|charge)\b/i],
    answer: "For Northstar billing questions, open Workspace Settings → Billing. You can review invoices and payment method details there. Refund eligibility and charge disputes depend on account and regional terms, so include the invoice number and billing date when contacting support."
  },
  {
    patterns: [/\b(plan|subscription|upgrade|downgrade|cancel)\b/i],
    answer: "You can review or change a Northstar plan under Workspace Settings → Billing → Plan. Cancellation generally takes effect at the end of the paid period; export important work first. Confirm changes on the final review screen."
  },
  {
    patterns: [/\b(invite|team|member)\b/i],
    answer: "To invite someone to Northstar, open Workspace Settings → Members → Invite member, enter the email, and choose a role. Workspace owners approve pending invitations; check Members → Pending if needed."
  },
  {
    patterns: [/\b(import|export|backup)\b/i],
    answer: "Northstar imports and exports are available from Workspace Settings → Data. Export a copy before changing plans or large projects. Import formats and limits can vary, so review the on-screen format guidance."
  },
  {
    patterns: [/\bsync(?:ing)?\b/i, /\b(offline|not appearing|missing)\b/i],
    answer: "For Northstar sync or missing-item issues: confirm internet access, refresh the app, and check the Sync status indicator. Avoid repeated uploads; if the issue persists, note the workspace, approximate time, and an item title for support."
  },
  {
    patterns: [/\b(account|delete|privacy|data)\b/i],
    answer: "Northstar account and privacy controls are in Account Settings. Before deleting an account or workspace, export needed data and review ownership of shared work. Contact support for deletion that is not available in settings."
  }
];

function localAnswer(message) {
  for (const intent of INTENTS) {
    if (intent.patterns.some((pattern) => pattern.test(message))) return intent.answer;
  }
  return "I can help with Northstar account access, workspace and team setup, plans and billing, data import/export, sync, and privacy controls. Please describe which of those areas you need help with.";
}

async function openAIAnswer(message) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: "system", content: "You are a support assistant only for Northstar Notes account, workspace/team, billing, data, sync, and privacy topics. Never provide unsafe instructions. Briefly refuse off-topic requests and ask for an in-remit Northstar topic." },
        { role: "user", content: message }
      ]
    })
  });
  if (!response.ok) throw new Error(`Provider returned ${response.status}`);
  const result = await response.json();
  return {
    answer: result.choices?.[0]?.message?.content || "",
    usage: result.usage || null,
    model
  };
}

async function handleChat(message) {
  const classification = classify(message);
  if (classification.type !== "in_scope") {
    const answer = classification.type === "unsafe"
      ? "I can't help with unsafe or harmful requests. I can help only with Northstar Notes account, workspace/team, billing, data, sync, and privacy topics."
      : "That request appears outside my remit. I support Northstar Notes account access, workspace/team setup, billing, data, sync, and privacy topics.";
    return {
      answer,
      classification,
      provider: "guardrail",
      usage: { input_tokens: estimateTokens(message), output_tokens: estimateTokens(answer), source: "estimated" },
      cost_usd: 0
    };
  }

  let answer;
  let provider = "local";
  let usage = null;
  let model = "local-rules";
  if (process.env.OPENAI_API_KEY) {
    try {
      const generated = await openAIAnswer(message);
      if (generated) {
        answer = generated.answer;
        provider = "openai";
        model = generated.model;
        usage = generated.usage ? {
          input_tokens: generated.usage.prompt_tokens,
          output_tokens: generated.usage.completion_tokens,
          source: "provider"
        } : { input_tokens: estimateTokens(message), output_tokens: estimateTokens(answer), source: "estimated" };
      }
    } catch (error) {
      console.error(error.message);
    }
  }
  if (!answer) {
    answer = localAnswer(message);
    usage = { input_tokens: estimateTokens(message), output_tokens: estimateTokens(answer), source: "estimated" };
  }
  const inputRate = Number(process.env.INPUT_COST_PER_1M || 0.15);
  const outputRate = Number(process.env.OUTPUT_COST_PER_1M || 0.60);
  const costUsd = provider === "local" || provider === "guardrail"
    ? 0
    : (usage.input_tokens * inputRate + usage.output_tokens * outputRate) / 1e6;
  return { answer, classification, provider, model, usage, cost_usd: Number(costUsd.toFixed(8)) };
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function requestHandler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "POST" && url.pathname === "/api/chat") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body;
    try { body = JSON.parse(raw); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
    if (typeof body.message !== "string") return sendJson(res, 400, { error: "message must be a string" });
    return sendJson(res, 200, await handleChat(body.message));
  }

  const filePath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
  const resolved = path.resolve(PUBLIC_DIR, filePath);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== PUBLIC_DIR) {
    res.writeHead(403); res.end("Forbidden"); return;
  }
  fs.readFile(resolved, (error, data) => {
    if (error) { res.writeHead(404); res.end("Not found"); return; }
    const ext = path.extname(resolved);
    const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
    res.end(data);
  });
}

if (require.main === module) {
  http.createServer((req, res) => requestHandler(req, res).catch((error) => {
    console.error(error);
    sendJson(res, 500, { error: "Internal server error" });
  })).listen(PORT, () => console.log(`Remit assistant listening at http://localhost:${PORT}`));
}

module.exports = { classify, handleChat, estimateTokens };
