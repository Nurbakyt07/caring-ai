async function streamChat(messages, onText) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ messages })
  });

  if (!response.ok) {
    throw new Error("Сервер қатесі");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;

    buffer += decoder.decode(value, {
      stream: true
    });

    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const event of events) {
      const line = event
        .split("\n")
        .find((item) => item.startsWith("data:"));

      if (!line) continue;

      const data = line.slice(5).trim();

      if (data === "[DONE]") return;

      const result = JSON.parse(data);

      if (result.error) {
        throw new Error(result.error);
      }

      if (result.text) {
        onText(result.text);
      }
    }
  }
}