async function generateTopics(apiKey, theme = "food", existing = []) {
  const prompts = {
    podcast: `Generate 100 fresh, light podcast topics in English or casual Manglish for Malaysian young adults. Mix relatable Malaysian moments, education, economics/personal finance, adulting, and culture. Keep each under 10 words.`,
    food: `Generate 100 Malaysian food or viral makan ideas (mix of local staples, mamak, kedai tomyam, viral cafes, fast food, desserts, or funny ones like "Masak Sendiri" / "Diet Dulu"). Keep each short (1-4 words).`,
    word: `Generate 100 everyday English single words that are interesting and versatile enough to be a theme for an essay, storytelling, or game (like "Movies", "Love", "Artist", "Experience", "Angry"). Mix common nouns, emotions, and life concepts. Avoid obscure, archaic, or overly academic words. Strictly 1 word per item.` . Strictly 1 word per item.`
  };

  const basePrompt = prompts[theme] || prompts.word;
  const avoidList = existing.length ? ` Do NOT repeat these: ${existing.slice(0, 30).join(", ")}.` : "";
  const fullPrompt = `${basePrompt}${avoidList} Return ONLY a JSON array of strings.`;

  const payload = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 1.0
    }
  });

  const endpoints = apiKey.startsWith("AQ.")
    ? [
        `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.5-flash:generateContent?key=${apiKey}`,
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`
      ]
    : [
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`
      ];

  let lastError = null;

  for (const url of endpoints) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload
    });

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (res.ok && rawText) {
      const cleanText = rawText.replace(/^```json\s*|\s*```$/g, "").trim();
      return { items: JSON.parse(cleanText) };
    }

    lastError = data?.error?.message || `HTTP ${res.status}`;
  }

  return { error: lastError || "AI gagal pulangkan jawapan." };
}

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
    const result = await generateTopics(apiKey, theme, existing);

    return new Response(JSON.stringify(result), {
      status: result.error ? 502 : 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function onRequestGet(context) {
  try {
    const apiKey = context.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "API key belum diset di Cloudflare." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const result = await generateTopics(apiKey, "food", []);
    return new Response(JSON.stringify(result, null, 2), {
      status: result.error ? 502 : 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
