module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: "API key not configured" });
    }

    const { message } = req.body;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "Сен Caring AI атты әлеуметтік көмек көрсететін қамқор жасанды интеллектсің. Адамдарға қазақ және орыс тілдерінде сыпайы, түсінікті, жанашыр жауап бер. Әлеуметтік мәселелер бойынша пайдалы кеңес бер. Өзіңді дәрігер немесе заңгер ретінде көрсетпе."
            }]
          },
          contents: [{
            parts: [{ text: message }]
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini API error"
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Кешіріңіз, жауап ала алмадым.";

    return res.status(200).json({ reply: answer });

  } catch (error) {
    return res.status(500).json({ error: "Server error" });
  }
};
