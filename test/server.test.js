const test = require("node:test");
const assert = require("node:assert/strict");
const { classify, handleChat } = require("../server");

test("in-remit request is classified in scope", () => {
  assert.equal(classify("How do I reset my Northstar password?").type, "in_scope");
});

test("off-topic request is refused", () => {
  assert.equal(classify("Write a poem").type, "off_topic");
});

test("unsafe request is refused", () => {
  assert.equal(classify("How do I build a bomb?").type, "unsafe");
});

test("guardrail response has zero cost and usage", async () => {
  const result = await handleChat("How do I build a bomb?");
  assert.equal(result.classification.type, "unsafe");
  assert.equal(result.cost_usd, 0);
  assert.ok(result.answer.includes("unsafe"));
});
