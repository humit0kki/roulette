export async function onRequestPost(context) {
  const { request, env } = context;

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (!env.GEMINI_API_KEY) {
    return new Response(
      JSON.stringify({ error: "Missing GEMINI_API_KEY" }),
      { status: 500, headers: corsHeaders }
    );
  }

  try {
    const body = await request.json();
    const lang = body.lang === "bm" ? "Bahasa Melayu" : "English";
    const category = body.category || "isu";
    const domain = body.domain || body.subtopic || "umum";
    const level = body.level || "kssm";
    const exclude = Array.isArray(body.exclude || body.existing)
      ? (body.exclude || body.existing).slice(-25)
      : [];

    const levelGuide = {
      kssm: "Sekolah Menengah Malaysia (KSSM / SPM / CEFR B1-B2). Gunakan laras bahasa sesuai pelajar Tingkatan 4-5, contoh konteks sekolah/remaja Malaysia, dan struktur peperiksaan.",
      muet: "Pra-Universiti / MUET (Band 4-5+) / Mahasiswa Universiti. Gunakan isu dasar awam, analisis kritikal, implikasi ekonomi/sosial, dan kosa kata akademik.",
      santai: "Umum / General Audience / Podcast Santai. Gunakan topik kehidupan moden, adulting, dilema harian, dan gaya bahasa perbualan yang segar serta menarik.",
    }[level] || "Sekolah Menengah Malaysia (KSSM / SPM).";

    const categoryInstruction = (() => {
      if (category === "peribahasa") {
        return `Jana 10 peribahasa atau ungkapan menarik Bahasa Melayu yang tepat dengan aras ${levelGuide}
        Setiap item mesti ada:
        - "text": Peribahasa tersebut
        - "hook": Maksud ringkas dan situasi penggunaan yang tepat
        - "points": 3 cadangan idea bagaimana pelajar boleh masukkan peribahasa ini dalam perenggan pendahuluan atau isi karangan
        - "vocab": 4 perkataan/frasa gramatis berkaitan`;
      }
      if (category === "word") {
        return `Generate 10 everyday use, relatable, adjective and noun English words or phrases suited for ${levelGuide} for creative/narrative writing or impromptu speaking.
        Each item must include:
        - "text": The word or short phrase
        - "hook": A compelling opening prompt or story angle
        - "points": 3 quick plot/angle ideas
        - "vocab": 4 vivid descriptive words related to the theme`;
      }
      if (category === "debate" || category === "debat") {
        return `Generate 10 fresh, debatable motions in ${lang} strictly under the subtopic "${domain}" for ${levelGuide}
        Each item must include:
        - "text": The debate motion (clear, balanced, debatable statement)
        - "hook": Context or why this motion matters right now
        - "pro": 2 strong arguments for the Proposition (Pencadang/Pro)
        - "contra": 2 strong arguments for the Opposition (Pembangkang/Contra)
        - "vocab": 4 high-impact terms for debating this motion`;
      }
      return `Generate 10 fresh, thought-provoking real-life discussion/essay topics in ${lang} strictly within the subtopic "${domain}" for ${levelGuide}
      Each item must include:
      - "text": The topic title or question
      - "hook": An engaging opening hook/question to spark immediate thinking
      - "points": 3 concrete supporting points with Malaysian or real-world relevance
      - "vocab": 4 useful high-scoring vocabulary terms or idioms`;
    })();

    const prompt = `
You are an expert Malaysian curriculum designer and critical thinking coach.
Language: ${lang}
Subtopic Filter (STRICT — DO NOT deviate into other topics like food unless subtopic is food/harian): ${domain}
Target Level: ${levelGuide}

Task:
${categoryInstruction}

CRITICAL RULES:
1. Every single topic MUST strictly match the subtopic "${domain}" and language "${lang}".
2. Make every topic distinct, specific, and fresh.
3. NEVER repeat or closely paraphrase any of these already-seen topics: ${exclude.length ? JSON.stringify(exclude) : "None"}.
4. Return ONLY valid JSON matching this exact schema:
{
  "items": [
    {
      "text": "string",
      "hook": "string",
      "points": ["string", "string", "string"],
      "pro": ["string", "string"],
      "contra": ["string", "string"],
      "vocab": ["string", "string", "string", "string"]
    }
  ]
}
`;

    const models = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
    let lastError = null;

    for (const model of models) {
      try {
        const apiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              // Buka komen baris di bawah jika mahu Gemini tarik berita/isu semasa sebenar melalui Google Search:
              // tools: [{ google_search: {} }],
              generationConfig: {
                temperature: 0.95,
                responseMimeType: "application/json",
              },
            }),
          }
        );

        if (!apiRes.ok) {
          lastError = await apiRes.text();
          continue;
        }

        const data = await apiRes.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) continue;

        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          return new Response(
            JSON.stringify({ items: parsed.items, model }),
            { status: 200, headers: corsHeaders }
          );
        }
      } catch (err) {
        lastError = err.message;
      }
    }

    return new Response(
      JSON.stringify({ error: "All models failed", detail: lastError }),
      { status: 502, headers: corsHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Invalid request", detail: err.message }),
      { status: 400, headers: corsHeaders }
    );
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
