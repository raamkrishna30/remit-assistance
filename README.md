# Northstar Remit-Bound Support Assistant

A small portfolio app that answers only Northstar Notes support questions within a defined remit. It uses deterministic local responses by default, with an optional OpenAI provider, and applies guardrails before model use.

## Remit

The assistant supports:

- account access and password reset
- workspace and team setup
- plans, subscriptions, invoices, and billing
- data import/export
- sync troubleshooting
- privacy and account controls

Off-topic requests and unsafe requests are refused. Northstar is fictional in this portfolio.

## Run locally

Requirements: Node.js 18+.

```powershell
cd R:\remit
npm start
```

Open `http://localhost:3000`.

Optional OpenAI provider:

```powershell
$env:OPENAI_API_KEY="your-key"
$env:OPENAI_MODEL="gpt-4o-mini"
npm start
```

The local mode has no API cost. Provider cost estimates use `INPUT_COST_PER_1M` and `OUTPUT_COST_PER_1M` environment variables (defaults: $0.15 and $0.60 per million tokens).

## Test and evaluate

```powershell
npm test
npm run eval
```

The evaluation set is at [evaluation/eval-set.json](evaluation/eval-set.json). Its latest machine-readable result is [evaluation/scores.json](evaluation/scores.json).

Scoring requires both correct classification and expected content (or an appropriate refusal). Token usage is provider-reported when available and estimated as approximately 1 token per 4 characters otherwise. The cost estimate is $0 for local/guardrail responses.

## Decisions and limitations

The smallest complete implementation is dependency-free Node.js, which makes setup and review straightforward. Responses are rule-based unless an API key is supplied, so the demo remains reproducible and costs $0 by default. Keyword classification is intentionally simple and should be treated as a baseline rather than a production moderation system.
