export async function onRequestPost(context) {
  try {
    const apiKey = context.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "API key belum diset di Cloudflare." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const { theme, existing = [] } = await context.request.json();

    const prompts = {
      podcast: `Generate 12 fresh, light podcast topics in English or casual Manglish for Malaysian young adults. Mix relatable Malaysian moments, education, economics/personal finance, adulting, and culture. Keep each under 10 words.`,
      food: `Generate 12 Malaysian food or viral makan ideas (mix of local staples, mamak, kedai tomyam, viral cafes, fast food, desserts, or funny ones like "Masak Sendiri" / "Diet Dulu"). Keep each short (1-4 words).`,
      word: `Generate 12 evocative, interesting single-word prompts in English for improv, writing, or icebreakers. Strictly 1 word per item.`
    };

    const basePrompt = prompts[theme] || prompts.word;
    const avoidList = existing.length ? ` Do NOT repeat these: ${existing.slice(0, 30).join(", ")}.` : "";
    const fullPrompt = `${basePrompt}${avoidList} Return ONLY a JSON array of strings.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 1.0
          }
        })
      }
    );

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return new Response(JSON.stringify({ error: "AI gagal pulangkan jawapan." }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }

    const items = JSON.parse(rawText);
    return new Response(JSON.stringify({ items }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
