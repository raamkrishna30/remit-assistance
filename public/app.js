const form = document.querySelector("#chat-form");
const messageInput = document.querySelector("#message");
const messages = document.querySelector("#messages");

function addMessage(text, role, meta = "") {
  const article = document.createElement("article");
  article.className = `message ${role}`;
  article.textContent = text;
  if (meta) {
    const detail = document.createElement("span");
    detail.className = "meta";
    detail.textContent = meta;
    article.append(detail);
  }
  messages.append(article);
  article.scrollIntoView({ block: "nearest" });
}

form.addEventListener("submit", async (event) => {
  event.preventEventDefault?.();
  event.preventDefault();
  const message = messageInput.value.trim();
  if (!message) return;
  addMessage(message, "user");
  messageInput.value = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Request failed");
    const usage = result.usage ? `${result.usage.input_tokens} in / ${result.usage.output_tokens} out · $${result.cost_usd}` : "";
    addMessage(result.answer, "assistant", `${result.provider} · ${result.classification.type}${usage ? ` · ${usage}` : ""}`);
  } catch (error) {
    addMessage(`Error: ${error.message}`, "assistant");
  }
});
