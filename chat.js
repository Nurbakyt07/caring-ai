export default async function handler(req, res) {
  // Тек POST сұранысын қабылдау
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Бұл әдіске рұқсат жоқ."
    });
  }

  try {
    // API кілтін тексеру
    const API_KEY = process.env.GEMINI_API_KEY;

    if (!API_KEY) {
      return res.status(500).json({
        error: "API кілті табылмады."
      });
    }

    const { messages } = req.body || {};

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Хабарлама бос болмауы керек."
      });
    }

    // Хабарламаларды Gemini форматына айналдыру
    const contents = messages.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [
        {
          text: String(msg.content || msg.text || "")
        }
      ]
    }));

    // Қазақ тіліндегі жүйелік нұсқаулық
    const systemInstruction = `
Сенің атың Caring AI.

Сен Қазақстан тұрғындарына көмектесетін ақылды көмекшісің.

Міндеттерің:
- Әлеуметтік көмек туралы ақпарат беру.
- Жұмыс іздеуге көмектесу.
- Отбасылық мәселелер бойынша кеңес беру.
- Эмоционалдық қолдау көрсету.
- Қолданушылардың сұрақтарына жауап беру.

ТІЛ:
- Әрқашан қазақ тілінде жауап бер.
- Қарапайым әрі түсінікті сөздерді қолдан.
- Орысша немесе ағылшынша жауап берме.

ЖАУАП БЕРУ ЕРЕЖЕЛЕРІ:
- Жылдам жауап бер.
- Қысқа әрі нақты сөйле.
- Қажетсіз ұзақ түсіндірме жазба.
- Әдетте 2-5 сөйлеммен жауап бер.
- Қолданушыға сыпайы қарым-қатынас жаса.
- Егер сұрақ түсініксіз болса, нақтылап сұра.
- Жалған ақпарат берме.
- Нақты білмесең, оны ашық айт.

Сен Caring AI көмекшісісің.
Мақсатың — адамдарға пайдалы және түсінікті көмек көрсету.
`;

    // Gemini API-ге сұраныс
    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 30000);

    let response;

    try {
      response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=" + API_KEY,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemInstruction }]
            },
            contents: contents,
            generationConfig: {
              temperature: 0.5,
              maxOutputTokens: 400,
              topP: 0.8
            }
          }),
          signal: controller.signal
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API қатесі:", data);

      return res.status(502).json({
        error: "AI қызметінде қате пайда болды. Қайталап көріңіз."
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || "")
        .join("")
        .trim();

    if (!answer) {
      return res.status(502).json({
        error: "Жауап дайындалмады. Қайталап көріңіз."
      });
    }

    // Дайын жауапты жіберу
    return res.status(200).json({
      reply: answer,
      response: answer,
      success: true
    });

  } catch (error) {
    console.error("Caring AI қатесі:", error);

    return res.status(500).json({
      error: "Кешіріңіз, қазір жауап беру мүмкін болмады. Қайталап көріңіз."
    });
  }
}