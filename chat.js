export default async function handler(req, res) {
    // POST сұранысын тексеру
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Бұл сұранысқа рұқсат жоқ"
        });
    }

    try {
        const message = req.body?.message;

        // Бос хабарламаны тексеру
        if (!message || typeof message !== "string") {
            return res.status(400).json({
                error: "Сұрақ енгізіңіз"
            });
        }

        // API кілтін алу
        const apiKey = process.env.GEMINI_API_KEY;

        if (!apiKey) {
            return res.status(500).json({
                error: "Gemini API кілті табылмады"
            });
        }

        // Gemini-ге сұрақ жіберу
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
                            text: `Сен Caring AI атты әлеуметтік көмекшісің.

                            Сенің міндетің:
                            - Адамдарға әлеуметтік көмек туралы ақпарат беру.
                            - Отбасылық мәселелер бойынша қолдау көрсету.
                            - Білім алу және жұмыс іздеу туралы кеңес беру.
                            - Адамдарды мұқият тыңдау.
                            - Эмоционалдық қолдау көрсету.

                            Қазақ және орыс тілдерінде жауап бер.
                            Қарапайым, түсінікті және сыпайы сөйле.
                            Қолданушының сұрағына нақты жауап бер.
                            Өзіңді дәрігер немесе кәсіби психолог деп көрсетпе.
                            Қауіпті жағдайда кәсіби маманға немесе
                            жедел көмек қызметіне жүгінуді ұсын.
                            Құпия жеке ақпаратты сұрама.`
                        }]
                    },

                    contents: [{
                        role: "user",
                        parts: [{
                            text: message.slice(0, 4000)
                        }]
                    }]
                })
            }
        );

        const data = await response.json();

        // Gemini қатесін тексеру
        if (!response.ok) {
            console.error("Gemini қатесі:", data);

            return res.status(500).json({
                error: "Gemini-ден жауап алу мүмкін болмады"
            });
        }

        // AI жауабын алу
        const answer = data.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join("");

        if (!answer) {
            return res.status(500).json({
                error: "AI жауап қайтара алмады"
            });
        }

        return res.status(200).json({
            reply: answer
        });

    } catch (error) {
        console.error("Сервер қатесі:", error);

        return res.status(500).json({
            error: "Сервермен байланыс орнатылмады"
        });
    }
}