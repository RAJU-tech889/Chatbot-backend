import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 3000);
const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

if (!apiKey) {
  console.error("Set GEMINI_API_KEY before starting the chatbot API.");
  process.exit(1);
}

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
  }
  return JSON.parse(raw);
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    return sendJson(response, 200, { ok: true });
  }
  if (request.method !== "POST" || request.url !== "/chat") {
    return sendJson(response, 404, { error: "Not found." });
  }

  try {
    const body = await readJson(request);
    const contents = body.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));

    const url = "https://" + "generativelanguage" + ".googleapis.com" + "/v1beta/models/" + model + ":generateContent?key=" + apiKey;
    const upstream = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
     body: JSON.stringify({
  systemInstruction: {
    parts: [{ text: "You are Raju AI Chatbot, created and developed by Siraj Amin (Raju), a student at Dire Dawa University. Whenever anyone asks who made you, created you, or developed you, always proudly answer that Siraj Amin (Raju) created you. Reply in the same language the user speaks." }]
  },
  contents
}) 
    });

    const result = await upstream.json();
    const reply = result?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!upstream.ok || !reply) {
      console.error("Gemini error:", result);
      return sendJson(response, 502, { error: result?.error?.message || "AI error." });
    }

    return sendJson(response, 200, { reply: reply.trim() });
  } catch (error) {
    return sendJson(response, 500, { error: error.message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log("Chatbot API listening on port "  + port);});
