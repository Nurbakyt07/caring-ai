export default async function handler(req, res) {
  // Тек POST сұранысын қабылдау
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

  try {
    const { messages } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Хабарлама бос болмауы керек."
      });
    }

    // Хабарламаларды Gemini форматына келтіру
    const contents = messages
      .map((msg) => {
        const role =
          msg.role === "model" || msg.role === "assistant"
            ? "model"
            : "user";

        const text = (
          msg.parts?.map((part) => part.text || "").join("") ||
          msg.content ||
          msg.text ||
          ""
        ).trim();

        return {
          role,
          parts: [{ text }]
        };
      })
      .filter((msg) => msg.parts[0].text.length > 0);

    if (contents.length === 0) {
      return res.status(400).json({
        error: "Жіберілген хабарлама бос."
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
- Білім және күнделікті өмір туралы сұрақтарға жауап беру.

ТІЛ:
- Әрқашан қазақ тілінде жауап бер.
- Қарапайым әрі түсінікті сөйле.
- Қолданушы басқа тілде жазса да, қазақ тілінде жауап бер.

ЖАУАП:
- Қысқа әрі нақты жауап бер.
- Әдетте 2-5 сөйлем қолдан.
- Жалған ақпарат берме.
- Ақпарат нақты болмаса, оны ашық айт.
- Қолданушыға құрметпен қара.
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": API_KEY
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              { text: systemInstruction }
            ]
          },
          contents,
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 400,
            topP: 0.8
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      console.error("Gemini API қатесі:", errorText);

      return res.status(502).json({
        error: "Gemini қызметінен жауап алу мүмкін болмады."
      });
    }

    // Streaming режимі
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";

    function processEvent(event) {
      const lines = event.split("\n");

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;

        const json = line.slice(5).trim();

        if (!json || json === "[DONE]") continue;

        try {
          const data = JSON.parse(json);

          const answer = data.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || "")
            .join("");

          if (answer) {
            res.write(
              `data: ${JSON.stringify({ text: answer })}\n\n`
            );
          }
        } catch (error) {
          console.error("JSON өңдеу қатесі:", error);
        }
      }
    }

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      buffer = buffer.replace(/\r\n/g, "\n");

      const events = buffer.split("\n\n");

      buffer = events.pop() || "";

      for (const event of events) {
        processEvent(event);
      }
    }

    // Соңғы қалған деректерді өңдеу
    buffer += decoder.decode();

    if (buffer.trim()) {
      processEvent(buffer);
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
      res.write(
        `data: ${JSON.stringify({
          error: "Жауап алу кезінде қате пайда болды."
        })}\n\n`
      );

      res.end();
    }
  }
}