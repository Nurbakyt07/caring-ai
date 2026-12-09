export default async function handler(req, res) {
  // POST сұранысын тексеру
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

  // Соңғы 12 хабарламаны ғана пайдалану
  const recentMessages = messages.slice(-12);

  // Gemini форматына айналдыру
  let contents = recentMessages
    .map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{
        text: String(msg.content || msg.text || "").trim()
      }]
    }))
    .filter((msg) => msg.parts[0].text.length > 0);

  // Алғашқы хабарлама user болуы керек
  while (contents.length && contents[0].role !== "user") {
    contents.shift();
  }

  // Соңғы хабарлама қолданушыдан болуы керек
  if (
    !contents.length ||
    contents[contents.length - 1].role !== "user"
  ) {
    return res.status(400).json({
      error: "Соңғы хабарлама қолданушыдан болуы керек."
    });
  }

  // Бірдей рөлдегі қатар тұрған хабарламаларды біріктіру
  const formattedContents = [];

  for (const msg of contents) {
    const last = formattedContents[formattedContents.length - 1];

    if (last && last.role === msg.role) {
      last.parts[0].text += "\n" + msg.parts[0].text;
    } else {
      formattedContents.push(msg);
    }
  }

  const systemInstruction = `
Сенің атың Caring AI.

Сен Қазақстан тұрғындарына көмектесетін қазақ тіліндегі ақылды көмекшісің.

НЕГІЗГІ МІНДЕТТЕРІҢ:
- Әлеуметтік көмек туралы ақпарат беру.
- Жұмыс іздеуге көмектесу.
- Отбасылық мәселелер бойынша кеңес беру.
- Эмоционалдық қолдау көрсету.
- Күнделікті сұрақтарға жауап беру.

ТІЛ ЕРЕЖЕСІ:
- Әрқашан қазақ тілінде жауап бер.
- Қарапайым, түсінікті сөздерді қолдан.
- Орысша немесе ағылшынша жауап берме.
- Сыпайы сөйлес.

ЖАУАП БЕРУ:
- Мүмкіндігінше жылдам жауап бер.
- Қысқа әрі нақты жауап бер.
- Әдетте 2-5 сөйлем жеткілікті.
- Қажетсіз ұзақ түсіндірме жазба.
- Сұрақ түсініксіз болса, нақтылап сұра.
- Жалған ақпарат ойлап таппа.
- Нақты білмесең, ашық айт.

МАҚСАТ:
Қолданушыға пайдалы, түсінікті және сенімді көмек көрсету.
`;

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 30000);

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=" +
        API_KEY,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: systemInstruction
            }]
          },

          contents: formattedContents,

          generationConfig: {
            maxOutputTokens: 350,
            thinkingConfig: {
              thinkingLevel: "LOW"
            }
          }
        }),

        signal: controller.signal
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini қатесі:", data);

      return res.status(502).json({
        error: "AI қызметінде қате пайда болды. Қайталап көріңіз."
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.filter((part) => !part.thought && part.text)
      .map((part) => part.text)
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "Жауап дайындалмады. Қайталап көріңіз."
      });
    }

    return res.status(200).json({
      reply: answer,
      response: answer,
      success: true
    });

  } catch (error) {
    console.error("Caring AI қатесі:", error);

    if (error.name === "AbortError") {
      return res.status(504).json({
        error: "Жауап беру уақыты аяқталды. Қайталап көріңіз."
      });
    }

    return res.status(500).json({
      error: "Қазір жауап беру мүмкін болмады. Қайталап көріңіз."
    });

  } finally {
    clearTimeout(timeout);
  }
}