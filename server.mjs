import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 3000);
const apiKey = process.env.GEMINI_API_KEY;
const adminKey = process.env.ADMIN_KEY ?? "raju2026admin";
const MAX_BODY_SIZE = 55 * 1024 * 1024; // Hanga 55MB baata

if (!apiKey) {
  console.error("GEMINI_API_KEY is missing.");
  process.exit(1);
}

let appConfig = {
  maintenance: false,
  announcement: ""
};
const chatLogs = [];

function addLog(type, subject, language, question, answer) {
  chatLogs.unshift({
    id: Date.now().toString(),
    time: new Date().toISOString(),
    type,
    subject,
    language,
    question: (question || "[Media/File]").slice(0, 350),
    answer: (answer || "").slice(0, 800)
  });
  if (chatLogs.length > 200) chatLogs.pop();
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
  return record.count > 50;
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
      const err = new Error("File too large (Max 50MB).");
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function getGeminiEndpoint(modelName) {
  const host = ["generativelanguage", "googleapis", "com"].join(".");
  const path = "/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent";
  const url = new URL(path, "https://" + host);
  url.searchParams.set("key", apiKey);
  return url.toString();
}

// Faayiloota PDF gurguddaa (> 4MB) gara Gemini File API ol-fe'uuf
async function uploadLargeFileToGemini(base64Data, mimeType) {
  const buffer = Buffer.from(base64Data, "base64");
  const host = ["generativelanguage", "googleapis", "com"].join(".");
  const uploadUrl = new URL("/upload/v1beta/files", "https://" + host);
  uploadUrl.searchParams.set("key", apiKey);

  const res = await fetch(uploadUrl.toString(), {
    method: "POST",
    headers: {
      "X-Goog-Upload-Protocol": "raw",
      "X-Goog-Upload-Command": "upload, finalize",
      "Content-Type": mimeType
    },
    body: buffer
  });

  const data = await res.json();
  if (!res.ok || !data?.file?.uri) {
    throw new Error(data?.error?.message || "Large PDF upload failed.");
  }
  return data.file.uri;
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    return sendJson(response, 200, { ok: true, service: "Raju Study AI v4 Fast" });
  }

  if (request.method === "GET" && request.url === "/config") {
    return sendJson(response, 200, appConfig);
  }

  // FULL ADMIN CONTROL ENDPOINTS
  if (request.url.startsWith("/admin")) {
    const providedKey = request.headers["x-admin-key"];
    if (providedKey !== adminKey) {
      return sendJson(response, 401, { error: "Unauthorized Admin Key." });
    }

    if (request.method === "GET" && request.url === "/admin/data") {
      return sendJson(response, 200, {
        config: appConfig,
        totalLogs: chatLogs.length,
        logs: chatLogs
      });
    }

    if (request.method === "POST" && request.url === "/admin/config") {
      const body = await readJson(request);
      if (typeof body.maintenance === "boolean") appConfig.maintenance = body.maintenance;
      if (typeof body.announcement === "string") appConfig.announcement = body.announcement.trim();
      return sendJson(response, 200, { ok: true, config: appConfig });
    }
if (request.method === "POST" && request.url === "/admin/clear-logs") {
      chatLogs.length = 0;
      return sendJson(response, 200, { ok: true });
    }
  }

  const clientIp = request.headers["x-forwarded-for"] || request.socket.remoteAddress;
  if (isRateLimited(clientIp)) {
    return sendJson(response, 429, { error: "Too many requests, please wait." });
  }

  if (appConfig.maintenance) {
    return sendJson(response, 503, { error: "App is temporarily under maintenance by Admin (Siraj Amin)." });
  }

  // NANO BANANA IMAGE GENERATION (/generate-image)
  if (request.method === "POST" && request.url.startsWith("/generate-image")) {
    try {
      const body = await readJson(request);
      const prompt = (body.prompt || "").trim();
      if (!prompt) {
        return sendJson(response, 400, { error: "Please enter an image prompt." });
      }

      const upstream = await fetch(getGeminiEndpoint("gemini-2.5-flash-image"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
        })
      });

      const result = await upstream.json();
      const parts = result?.candidates?.[0]?.content?.parts || [];
      let imageBase64 = null;
      let caption = "";

      for (const p of parts) {
        if (p.inlineData?.data) imageBase64 = p.inlineData.data;
        if (p.text) caption += p.text;
      }

      if (!upstream.ok || !imageBase64) {
        return sendJson(response, 502, { error: result?.error?.message || "Image generation failed." });
      }

      addLog("NanoBanana", "Image Gen", "Visual", prompt, "[Generated Image]");
      return sendJson(response, 200, { imageBase64, caption: caption.trim() });
    } catch (error) {
      return sendJson(response, error.status || 500, { error: error.message });
    }
  }

  // FAST MULTIMODAL SOLVER (/solve - Supports Large PDFs up to 50MB + Google Search)
  if (request.method === "POST" && request.url.startsWith("/solve")) {
    try {
      const body = await readJson(request);
      const {
        imageBase64,
        mimeType = "image/jpeg",
        audioBase64,
        audioMimeType = "audio/m4a",
        questionText = "",
        subject = "AI Mode",
        language = "English",
        previousContext = ""
      } = body;

      if (!imageBase64 && !audioBase64 && !questionText.trim()) {
        return sendJson(response, 400, { error: "Please provide a question, image, PDF, or voice." });
      }

      const systemPrompt = You are Raju Study AI (Raju AI Mode), a super-fast, intelligent academic tutor created by Siraj Amin (Raju), a Computer Science student at Dire Dawa University.
You help students across ALL subjects: Mathematics, Physics, Chemistry, Biology, Computer Science / Programming, Economics, Geography, History, and Languages.

Instructions:
- Language: Respond strictly in ${language}. If ${language} is Afaan Oromoo, use clear, natural, and educational Afaan Oromoo (keep key scientific/technical terms in English inside parentheses when helpful).
- Subject focus: ${subject}.
- Style: Be fast, direct, clear, and helpful like Google AI Mode. Do NOT use rigid repetitive template headers.;

      const parts = [];

      if (imageBase64) {
        // Yoo faayilli 4MB caale karaa Gemini File API erga (Ariifataa & PDF gurguddaa baata)
        if (imageBase64.length > 5 * 1024 * 1024) {
          const fileUri = await uploadLargeFileToGemini(imageBase64, mimeType);
          parts.push({ fileData: { mimeType, fileUri } });
        } else {
          parts.push({ inlineData: { mimeType, data: imageBase64 } });
        }
      }

      if (audioBase64) {
        parts.push({ inlineData: { mimeType: audioMimeType, data: audioBase64 } });
      }
let userPrompt = questionText.trim() || "Analyze the attached image, audio, or PDF document and explain/solve it clearly step by step.";
      if (previousContext) {
        userPrompt = Previous Context:\n${previousContext}\n\nFollow-up Question:\n${userPrompt};
      }
      parts.push({ text: userPrompt });

      const upstream = await fetch(getGeminiEndpoint("gemini-3.5-flash-lite"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(90000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          tools: [{ googleSearch: {} }],
          contents: [{ role: "user", parts }]
        })
      });

      const result = await upstream.json();
      const solution = result?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!upstream.ok || !solution) {
        return sendJson(response, 502, { error: result?.error?.message || "AI could not process this request." });
      }

      const cleanSolution = solution.trim();
      const inputType = audioBase64 ? "Voice" : imageBase64 ? mimeType : "Text";
      addLog(inputType, subject, language, questionText || [${inputType}], cleanSolution);

      return sendJson(response, 200, { solution: cleanSolution });
    } catch (error) {
      return sendJson(response, error.status || 500, { error: error.message });
    }
  }

  return sendJson(response, 404, { error: "Not found." });
});

server.listen(port, "0.0.0.0", () => {
  console.log("Raju Study AI v4 Fast server listening on port " + port);
});
