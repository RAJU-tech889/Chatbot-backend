import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 3000);
const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const MAX_BODY_SIZE = 15 * 1024 * 1024;

if (!apiKey) {
  console.error("GEMINI_API_KEY is missing.");
  process.exit(1);
}

const rateLimitMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const record = rateLimitMap.get(ip) || { count: 0, startTime: now };
  if (now - record.startTime > 60000) {
    record.count = 1;
    record.startTime = now;
  } else {
    record.count++;
  }
  rateLimitMap.set(ip, record);
  return record.count > 30;
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_SIZE) {
      const err = new Error("Faayilli baay'ee guddaadha (Max 15MB).");
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function buildGeminiUrl(modelName, key) {
  const base = "https://googleapis.com";
  const path = "/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent";
  return base + path + "?key=" + encodeURIComponent(key);
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    return sendJson(response, 200, { ok: true, service: "Raju Study AI & Chatbot v2" });
  }

  const clientIp = request.headers["x-forwarded-for"] || request.socket.remoteAddress;
  if (isRateLimited(clientIp)) {
    return sendJson(response, 429, { error: "Gaaffii baay'ee ergiteetta, xinnoo eegii yaali." });
  }

  if (request.method === "POST" && request.url.startsWith("/solve")) {
    try {
      const body = await readJson(request);
      const {
        imageBase64,
        mimeType = "image/jpeg",
        audioBase64,
        audioMimeType = "audio/m4a",
        questionText = "",
        subject = "Auto-Detect (Barnoota Hundaa)",
        language = "Afaan Oromoo",
        previousContext = ""
      } = body;

      if (!imageBase64 && !audioBase64 && !questionText.trim()) {
        return sendJson(response, 400, { error: "Suuraa, sagalee, ykn barreeffama gaaffii ergi." });
      }

      const systemPrompt = `You are Raju Study AI, an all-subject academic tutor and problem solver created by Siraj Amin (Raju), a Computer Science student at Dire Dawa University.
You help students solve problems across ALL subjects: Mathematics, Physics, Chemistry, Biology, Computer Science / Programming, Economics, Geography, History, and Languages.

Instructions:
- Language: Respond strictly in ${language}. If ${language} is Afaan Oromoo, use clear, natural, and educational Afaan Oromoo (you may keep key technical/scientific terms in English inside parentheses for clarity).
- Subject focus: ${subject}.
- Structure your response clearly:
  1. **Gosa Barnootaa & Gaaffii (Subject & Question):** Identify the subject and restate the question clearly.
  2. **Ibsa & Tartiiba Furmaataa (Step-by-Step Explanation):** Show formulas, step-by-step calculations, or clear concepts.
  3. **Deebii Xumuraa (Final Answer / Summary):** Give the final answer clearly.`;

      const parts = [];
      if (imageBase64) {
        parts.push({ inlineData: { mimeType, data: imageBase64 } });
      }
      if (audioBase64) {
        parts.push({ inlineData: { mimeType: audioMimeType, data: audioBase64 } });
      }

      let userPrompt = questionText.trim() || "Gaaffii suuraa ykn sagalee kana keessa jiru gosa barnootaa isaa adda baasiitii tartiibaan naaf furi.";
      if (previousContext) {
        userPrompt = `Previous Solution Context:\n${previousContext}\n\nStudent Follow-up Question:\n${userPrompt}`;
      }
      parts.push({ text: userPrompt });

      const upstream = await fetch(buildGeminiUrl(model, apiKey), {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts }]
        })
      });

      const result = await upstream.json();
      const solution = result?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!upstream.ok || !solution) {
        console.error("Gemini error:", result);
        return sendJson(response, 502, { error: result?.error?.message || "AI'n gaaffii kana furuu hin dandeenye, irra deebi'ii yaali." });
      }

      return sendJson(response, 200, { solution: solution.trim() });
    } catch (error) {
      return sendJson(response, error.status || 500, { error: error.message });
    }
  }

  if (request.method === "POST" && request.url.startsWith("/chat")) {
    try {
      const body = await readJson(request);
      if (!Array.isArray(body?.messages) || body.messages.length === 0) {
        return sendJson(response, 400, { error: "Invalid messages." });
      }

      const contents = body.messages.map((m) => {
        const parts = [];
        if (m.file?.data && m.file?.mimeType) {
          parts.push({ inlineData: { mimeType: m.file.mimeType, data: m.file.data } });
        }
        if (m.content?.trim()) {
          parts.push({ text: m.content.trim() });
        }
        return { role: m.role === "assistant" ? "model" : "user", parts };
      });

      const upstream = await fetch(buildGeminiUrl(model, apiKey), {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "You are Raju AI Chatbot, created and developed by Siraj Amin (Raju), a Computer Science student at Dire Dawa University. Whenever anyone asks who made you, created you, or developed you, always proudly answer that Siraj Amin (Raju) created you. Reply in the same language the user speaks."
            }]
          },
          contents
        })
      });

      const result = await upstream.json();
      const reply = result?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!upstream.ok || !reply) {
        return sendJson(response, 502, { error: result?.error?.message || "AI service unavailable." });
      }

      return sendJson(response, 200, { reply: reply.trim() });
    } catch (error) {
      return sendJson(response, error.status || 500, { error: error.message });
    }
  }

  return sendJson(response, 404, { error: "Not found." });
});

server.listen(port, "0.0.0.0", () => {
  console.log("Raju Study AI & Chatbot server listening on port " + port);
});
