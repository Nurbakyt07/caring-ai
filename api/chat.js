export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Бұл әдіске рұқсат жоқ."
    });
  }

  const API_KEY = process.env.GEMINI_API_KEY;

  if (!API_KEY) {
    return res.status(500).json({
      error: "API кілті табылмады."
    });
  }

  const { messages } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: "Хабарлама бос болмауы керек."
    });
  }

  const contents = messages.map((msg) => ({
  role: msg.role === "model" || msg.role === "assistant"
    ? "model"
    : "user",
  parts: [{
    text: String(
      msg.parts?.map(part => part.text || "").join("") ||
      msg.content ||
      msg.text ||
      ""
    )
  }]
}));

  const systemInstruction = `
Сенің атың Caring AI.

Сен Қазақстан тұрғындарына көмектесетін ақылды көмекшісің.

Міндеттерің:
- Әлеуметтік көмек туралы ақпарат беру.
- Жұмыс іздеуге көмектесу.
- Отбасылық мәселелер бойынша кеңес беру.
- Эмоционалдық қолдау көрсету.

ТІЛ:
- Әрқашан қазақ тілінде жауап бер.
- Қарапайым әрі түсінікті сөйле.
- Орысша немесе ағылшынша жауап берме.

ЖАУАП:
- Жылдам жауап бер.
- Қысқа әрі нақты сөйле.
- Әдетте 2-5 сөйлем қолдан.
- Жалған ақпарат берме.
`;

  const controller = new AbortController();

  res.on("close", () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:streamGenerateContent?alt=sse&key=" + API_KEY,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents,
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 400,
            topP: 0.8
          }
        }),
        signal: controller.signal
      }
    );

    if (!response.ok) {
      throw new Error("Gemini API қатесі: " + response.status);
    }

    // Streaming режимін қосу
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");

      buffer = events.pop() || "";

      for (const event of events) {
        const line = event
          .split("\n")
          .find((item) => item.startsWith("data:"));

        if (!line) continue;

        const json = line.slice(5).trim();

        if (!json || json === "[DONE]") continue;

        const data = JSON.parse(json);

        const text = data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("");

        if (text) {
          res.write(`data: ${JSON.stringify({
            text
          })}\n\n`);
        }
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();

  } catch (error) {
    console.error("Caring AI қатесі:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        error: "Жауап алу кезінде қате пайда болды."
      });
    }

    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({
        error: "Жауап алу кезінде қате пайда болды."
      })}\n\n`);

      res.end();
    }
  }
}