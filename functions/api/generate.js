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
      JSON.stringify({ error: "Missing GEMINI_API_KEY in Cloudflare environment variables" }),
      { status: 500, headers: corsHeaders }
    );
  }

  try {
    const body = await request.json();
    const isBM = body.lang === "bm";
    const langName = isBM ? "Bahasa Melayu" : "English";
    const category = String(body.category || "issues").toLowerCase();
    const rawDomain = String(body.domain || body.subtopic || "all").toLowerCase();
    const isAllDomain = rawDomain === "all" || rawDomain === "semua" || rawDomain === "umum";
    const requestedCount = Math.min(Math.max(parseInt(body.count, 10) || 50, 10), 50);

    // Normalize level keys (supports both new and legacy keys)
    const rawLevel = String(body.level || "spm").toLowerCase();
    const levelKey =
      rawLevel === "university" || rawLevel === "universiti" || rawLevel === "muet"
        ? "university"
        : rawLevel === "general" || rawLevel === "umum" || rawLevel === "santai"
        ? "general"
        : "spm";

    const levelGuide = {
      spm: isBM
        ? "Sekolah Menengah Malaysia (KSSM / SPM Tingkatan 4-5). Gunakan isu dan laras bahasa sesuai pelajar sekolah menengah serta konteks Malaysia."
        : "Malaysian Secondary School (KSSM / SPM / CEFR B1-B2). Clear, relatable topics suited for Form 4-5 students and exam speaking/writing.",
      university: isBM
        ? "Universiti / Mahasiswa / Pra-Universiti. Fokus kepada dasar awam, analisis kritikal, implikasi ekonomi/sosial, dan hujah matang."
        : "University / Undergraduate level. Focus on public policy, critical analysis, macroeconomic/social trade-offs, and sharp academic framing.",
      general: isBM
        ? "Umum / Masyarakat & Podcast Santai. Topik kehidupan moden, kerja, budaya harian, dan dilema biasa yang segar serta mudah dibualkan."
        : "General Audience / Everyday Conversation & Podcast. Modern life, adulting, work culture, daily dilemmas, and natural conversational takes.",
    }[levelKey];

    const exclude = Array.isArray(body.exclude || body.existing)
      ? (body.exclude || body.existing).slice(-60)
      : [];

    const isGuideMode =
      body.mode === "guide" || body.action === "guide" || body.type === "guide";

    const isDebate = category === "debate" || category === "debat";
    const isPeribahasa = category === "peribahasa";
    const isRandomWord = category === "word" || category === "random_word";

    const domainRule = isAllDomain
      ? "Cover a balanced mix across Economy, Education, Student Life, Everyday Life, Pop Culture, and Society."
      : `STRICT SUBTOPIC LOCK: Every single item MUST strictly belong to "${rawDomain}". Do NOT drift into unrelated topics (like food, travel, etc.) unless "${rawDomain}" is specifically about it.`;

    let prompt = "";

    if (isGuideMode && body.topic) {
      // Single-topic deep idea/angle refresh for the Guide / Points drawer
      prompt = `
You are an expert Malaysian curriculum coach and debate mentor.
Language: ${langName}
Target Level: ${levelGuide}
Category: ${category}
Topic/Motion: "${body.topic}"

Generate a FRESH, distinct angle for this exact topic (avoid generic clichés).
${
  isDebate
    ? isBM
      ? `Ini ialah usul debat Bahasa Melayu. Gunakan istilah "Kerajaan" dan "Pembangkang" (JANGAN guna perkataan "Pencadang").
Pulangkan JSON sahaja dengan struktur:
{
  "hook": "1-2 ayat konteks pembuka mengapa usul ini hangat dibahaskan",
  "pro": ["Hujah Kerajaan 1 yang konkrit", "Hujah Kerajaan 2 yang konkrit", "Hujah Kerajaan 3 yang konkrit"],
  "contra": ["Hujah Pembangkang 1 yang konkrit", "Hujah Pembangkang 2 yang konkrit", "Hujah Pembangkang 3 yang konkrit"],
  "vocab": ["frasa/istilah 1", "frasa/istilah 2", "frasa/istilah 3", "frasa/istilah 4"]
}`
      : `Return ONLY valid JSON:
{
  "hook": "1-2 concise sentences framing why this motion matters",
  "pro": ["Concrete Proposition argument 1", "Concrete Proposition argument 2", "Concrete Proposition argument 3"],
  "contra": ["Concrete Opposition argument 1", "Concrete Opposition argument 2", "Concrete Opposition argument 3"],
  "vocab": ["term 1", "term 2", "term 3", "term 4"]
}`
    : `Return ONLY valid JSON:
{
  "hook": "1 engaging opening question or prompt to start speaking/writing immediately",
  "points": ["Concrete idea 1", "Concrete idea 2", "Concrete idea 3"],
  "vocab": ["useful term 1", "useful term 2", "useful term 3", "useful term 4"]
}`
}`;
    } else {
      // Bulk 50-item generation
      let categoryTask = "";

      if (isPeribahasa) {
        categoryTask = `Jana tepat ${requestedCount} peribahasa atau simpulan bahasa Melayu yang unik dan tepat dengan aras ${levelGuide}
Setiap item mesti mengandungi:
- "text": Peribahasa tersebut sahaja
- "hook": Maksud ringkas dalam 1 ayat pendek
- "points": 2 cadangan ringkas cara guna dalam karangan atau ucapan
- "vocab": 3 kosa kata gramatis berkaitan`;
      } else if (isRandomWord) {
        categoryTask = `Generate exactly ${requestedCount} EVERYDAY, natural English words (1-2 words max) that normal people actually use in daily life—such as Coffee, Receipt, Shortcut, Deadline, Traffic, Routine, Umbrella, Battery, Queue, Neighbor, Weekend, Budget, Habit, Schedule, Playlist, Mirror.
CRITICAL: NO obscure, weird, archaic, or overly poetic dictionary words (avoid words like "ephemeral", "sonder", "petrichor", "labyrinthine").
Tailor the speaking/writing angle to: ${levelGuide}
Each item must include:
- "text": The everyday English word
- "hook": 1 crisp opening prompt using this word
- "points": 2 quick talking or writing angles
- "vocab": 3 natural everyday collocations/phrases`;
      } else if (isDebate) {
        categoryTask = isBM
          ? `Jana tepat ${requestedCount} usul debat Bahasa Melayu yang tajam, seimbang, dan boleh didebatkan.
${domainRule}
PENTING: Jangan tulis awalan "Usul:" pada teks. Gunakan perspektif Pihak Kerajaan vs Pihak Pembangkang (JANGAN guna perkataan "Pencadang").
Setiap item mesti mengandungi:
- "text": Ayat usul debat yang jelas dan padat
- "hook": 1 ayat ringkas konteks usul
- "pro": 2 hujah padat untuk Pihak Kerajaan
- "contra": 2 hujah padat untuk Pihak Pembangkang
- "vocab": 3 istilah penting berkaitan usul`
          : `Generate exactly ${requestedCount} sharp, balanced English debate motions.
${domainRule}
IMPORTANT: Do NOT prefix the text with "Motion:" or "This house believes". Write clean, direct debatable statements.
Each item must include:
- "text": Clear, concise debate motion
- "hook": 1 short framing sentence
- "pro": 2 concise Proposition arguments
- "contra": 2 concise Opposition arguments
- "vocab": 3 sharp debating terms`;
      } else {
        categoryTask = `Generate exactly ${requestedCount} fresh, distinct real-life discussion/essay topics in ${langName}.
${domainRule}
Each item must include:
- "text": Engaging topic title or question (concise, 6-16 words)
- "hook": 1 short opening prompt to kick off discussion
- "points": 2 concise supporting ideas
- "vocab": 3 useful terms or idioms`;
      }

      prompt = `
You are an expert Malaysian curriculum designer and critical thinking coach.
Language: ${langName}
Target Level: ${levelGuide}

Task:
${categoryTask}

STRICT RULES:
1. Return EXACTLY ${requestedCount} unique items in the "items" array. Keep each hook/point concise (under 15 words each) so all ${requestedCount} items fit cleanly without truncation.
2. Every item MUST be strictly in ${langName} and match the target level.
3. NEVER repeat or closely paraphrase any of these existing items: ${exclude.length ? JSON.stringify(exclude) : "[]"}.
4. Return ONLY valid JSON with this schema:
{
  "items": [
    {
      "text": "string",
      "hook": "string",
      "points": ["string", "string"],
      "pro": ["string", "string"],
      "contra": ["string", "string"],
      "vocab": ["string", "string", "string"]
    }
  ]
}`;
    }

    // Valid, fast Gemini API models with automatic fallback
    const models = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.0-flash"];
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
              generationConfig: {
                temperature: 0.95,
                maxOutputTokens: isGuideMode ? 1024 : 16384,
                responseMimeType: "application/json",
              },
            }),
          }
        );

        if (!apiRes.ok) {
          lastError = `${model}: ${apiRes.status} ${await apiRes.text()}`;
          continue;
        }

        const data = await apiRes.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          lastError = `${model}: empty response`;
          continue;
        }

        const cleaned = rawText
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();

        const parsed = JSON.parse(cleaned);

        if (isGuideMode) {
          const guideObj = {
            hook: parsed.hook || "",
            points: Array.isArray(parsed.points) ? parsed.points : [],
            pro: Array.isArray(parsed.pro) ? parsed.pro : [],
            contra: Array.isArray(parsed.contra) ? parsed.contra : [],
            vocab: Array.isArray(parsed.vocab) ? parsed.vocab : [],
          };
          return new Response(
            JSON.stringify({ ...guideObj, guide: guideObj, model }),
            { status: 200, headers: corsHeaders }
          );
        }

        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          const normalized = parsed.items
            .filter((it) => it && typeof it.text === "string" && it.text.trim())
            .map((it) => ({
              text: it.text.replace(/^(Motion|Usul)\s*:\s*/i, "").trim(),
              hook: typeof it.hook === "string" ? it.hook.trim() : "",
              points: Array.isArray(it.points) ? it.points : [],
              pro: Array.isArray(it.pro) ? it.pro : [],
              contra: Array.isArray(it.contra) ? it.contra : [],
              vocab: Array.isArray(it.vocab) ? it.vocab : [],
            }));

          return new Response(
            JSON.stringify({ items: normalized, count: normalized.length, model }),
            { status: 200, headers: corsHeaders }
          );
        }
      } catch (err) {
        lastError = `${model}: ${err.message}`;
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
