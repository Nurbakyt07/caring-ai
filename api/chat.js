export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Бұл әдіске рұқсат жоқ."
    });
  }

  const API_KEY = process.env.GEMINI_API_KEY;

  if (!API_KEY) {
    return res.status(500).json({
      error: "GEMINI_API_KEY табылмады. Vercel баптауларын тексеріңіз."
    });
  }

  try {
    const { messages } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Хабарламалар тізімі бос."
      });
    }

    const contents = messages
      .map((msg) => {
        const text = msg.parts
          ? msg.parts.map((part) => part.text || "").join("")
          : String(msg.content || msg.text || "");

        return {
          role:
            msg.role === "model" || msg.role === "assistant"
              ? "model"
              : "user",
          parts: [{ text }]
        };
      })
      .filter((msg) => msg.parts[0].text.trim() !== "");

    if (contents.length === 0) {
      return res.status(400).json({
        error: "Жіберілген мәтін бос."
      });
    }

    const systemInstruction = `
Сенің атың Caring AI.

Сен Қазақстан тұрғындарына көмектесетін ақылды көмекшісің.

Міндеттерің:
- Әлеуметтік көмек туралы ақпарат беру.
- Жұмыс іздеуге көмектесу.
- Отбасылық мәселелер бойынша кеңес беру.
- Эмоционалдық қолдау көрсету.

Әрқашан қазақ тілінде жауап бер.
Қарапайым әрі түсінікті сөйле.
Қысқа әрі нақты жауап бер.
Жалған ақпарат берме.
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:streamGenerateContent?alt=sse&key=" +
        encodeURIComponent(API_KEY),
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
            maxOutputTokens: 400
          }
        })
      }
    );

    if (!response.ok) {
      const errorDetails = await response.text();

      console.error("Gemini API қатесі:", response.status, errorDetails);

      return res.status(response.status).json({
        error: "Gemini қатесі: " + errorDetails
      });
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive"
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || "";

      for (const event of events) {
        const line = event
          .split(/\r?\n/)
          .find((item) => item.startsWith("data:"));

        if (!line) continue;

        const json = line.slice(5).trim();

        if (!json || json === "[DONE]") continue;

        const data = JSON.parse(json);

        const answer = data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("");

        if (answer) {
          res.write(
            `data: ${JSON.stringify({ text: answer })}\n\n`
          );
        }
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();

  } catch (error) {
    console.error("Caring AI қатесі:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        error: error.message || "Серверде қате пайда болды."
      });
    }

    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          error: error.message || "Жауап алу кезінде қате пайда болды."
        })}\n\n`
      );

      res.end();
    }
  }
}