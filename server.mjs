import { createServer } from "node:http";
const port = Number(process.env.PORT ?? 3000);
const apiKey = process.env.GEMINI_API_KEY;
const appSecret = process.env.APP_SECRET_KEY ?? "";
const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const MAX_BODY_SIZE = 15 * 1024 * 1024;
const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 8000;
const ALLOWED_MIME_TYPES = new Set([
"image/jpeg", "image/png", "image/webp",
"audio/mp3", "audio/mpeg", "audio/m4a", "audio/mp4", "audio/ogg", "audio/wav",
"application/pdf", "text/plain"
]);
if (!apiKey) {
console.error("GEMINI_API_KEY is missing.");
process.exit(1);
}
const rateLimitMap = new Map();
function isRateLimited(ip) {
const now = Date.now();
const windowMs = 60 * 1000;
const maxRequests = 25;
const record = rateLimitMap.get(ip) || { count: 0, startTime: now };
if (now - record.startTime > windowMs) {
record.count = 1;
record.startTime = now;
} else {
record.count++;
}
rateLimitMap.set(ip, record);
return record.count > maxRequests;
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
const error = new Error("Faayilli baay'ee guddaadha (Max 15MB).");
error.status = 413;
throw error;
}
chunks.push(chunk);
}
try {
const raw = Buffer.concat(chunks).toString("utf8");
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
if (body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
return false;
}
return body.messages.every((message) => {
if (!message || !["user", "assistant"].includes(message.role)) {
return false;
}
const hasValidText =
typeof message.content === "string" &&
message.content.trim().length > 0 &&
message.content.length <= MAX_MESSAGE_LENGTH;
const hasValidFile =
message.file &&
typeof message.file.data === "string" &&
message.file.data.length > 0 &&
ALLOWED_MIME_TYPES.has(message.file.mimeType);
return hasValidText || Boolean(hasValidFile);
});
}
const server = createServer(async (request, response) => {
if (request.method === "GET" && request.url === "/health") {
return sendJson(response, 200, { ok: true, version: "2.0" });
}
if (request.method !== "POST" || request.url !== "/chat") {
return sendJson(response, 404, { error: "Not found." });
}
const clientIp = request.headers["x-forwarded-for"] || request.socket.remoteAddress;
if (isRateLimited(clientIp)) {
return sendJson(response, 429, { error: "Gaaffii baay'ee ergiteetta, xinnoo eegii yaali." });
}
if (appSecret && request.headers["x-app-secret"] !== appSecret) {
return sendJson(response, 401, { error: "Unauthorized app request." });
}
try {
const body = await readJson(request);
if (!validateMessages(body)) {
return sendJson(response, 400, {
error: "Invalid messages or unsupported file type."
});
}
const contents = body.messages.map((m) => {
const parts = [];
if (m.file && m.file.data && m.file.mimeType) {
parts.push({
inlineData: {
mimeType: m.file.mimeType,
data: m.file.data
}
});
}
if (m.content && m.content.trim().length > 0) {
parts.push({ text: m.content.trim() });
} else if (parts.length > 0) {
parts.push({ text: "Faayila kana ibsi ykn gaaffii keessa jiru deebisi." });
}
return {
role: m.role === "assistant" ? "model" : "user",
parts
};
});
const url =
"https://generativelanguage.googleapis.com/v1beta/models/" +
encodeURIComponent(model) +
":generateContent?key=" +
encodeURIComponent(apiKey);
const upstream = await fetch(url, {

Rajju Addis, [21.12.2026 05:36]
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
console.error("Gemini request failed:", upstream.status);
return sendJson(response, 502, {
error: "AI service is temporarily unavailable."
});
}
return sendJson(response, 200, { reply: reply.trim() });
} catch (error) {
console.error("Request failed:", error.name);
if (error.status) {
return sendJson(response, error.status, { error: error.message });
}
if (error.name === "TimeoutError") {
return sendJson(response, 504, { error: "AI request timed out." });
}
return sendJson(response, 500, { error: "Internal server error." });
}
});
server.listen(port, "0.0.0.0", () => {
console.log("Raju AI v2 server listening on port " + port);
});
