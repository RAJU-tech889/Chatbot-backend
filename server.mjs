import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 3000);
const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

const MAX_BODY_SIZE = 32 * 1024;
const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 4000;

if (!apiKey) {
  console.error("GEMINI_API_KEY is missing.");
  process.exit(1);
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
  let raw = "";
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;

    if (size > MAX_BODY_SIZE) {
      const error = new Error("Request too large.");
      error.status = 413;
      throw error;
    }

    raw += chunk.toString("utf8");
  }

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error("Invalid JSON.");
    error.status = 400;
    throw error;
  }
}

function validateMessages(body) {
  if (!Array.isArray(body?.messages)) {
    return false;
  }

  if (
    body.messages.length === 0 ||
    body.messages.length > MAX_MESSAGES
  ) {
    return false;
  }

  return body.messages.every((message) =>
    message &&
    ["user", "assistant"].includes(message.role) &&
    typeof message.content === "string" &&
    message.content.trim().length > 0 &&
    message.content.length <= MAX_MESSAGE_LENGTH
  );
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    return sendJson(response, 200, { ok: true });
  }

  if (request.method !== "POST" || request.url !== "/chat") {
    return sendJson(response, 404, {
      error: "Not found."
    });
  }

  try {
    const body = await readJson(request);

    if (!validateMessages(body)) {
      return sendJson(response, 400, {
        error: "Invalid messages."
      });
    }

    const contents = body.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content.trim() }]
    }));

    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent?key=" +
      encodeURIComponent(apiKey);

    const upstream = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: "You are Raju AI Chatbot, created and developed by Siraj Amin (Raju), a student at Dire Dawa University. Whenever anyone asks who made you, created you, or developed you, always proudly answer that Siraj Amin (Raju) created you. Reply in the same language the user speaks."
          }]
        },
        contents
      })
    });

    const result = await upstream.json();

    const reply =
      result?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!upstream.ok || !reply) {
      console.error("Gemini request failed:", upstream.status);

      return sendJson(response, 502, {
        error: "AI service is temporarily unavailable."
      });
    }

    return sendJson(response, 200, {
      reply: reply.trim()
    });

  } catch (error) {
    console.error("Request failed:", error.name);

    if (error.status) {
      return sendJson(response, error.status, {
        error: error.message
      });
    }

    if (error.name === "TimeoutError") {
      return sendJson(response, 504, {
        error: "AI request timed out."
      });
    }

    return sendJson(response, 500, {
      error: "Internal server error."
    });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log("Raju AI server listening on port " + port);
});
