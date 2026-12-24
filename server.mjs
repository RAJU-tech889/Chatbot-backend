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
return record.count > 25;
}
function sendJson(response, status, value) {
response.writeHead(status, {
"content-type": "application/json; charset=utf-8",
"x-content-type-options": "nosniff"
});
response.end(JSON.stringify(value));
}
async function readJson(request) {
const chunks = [];
let size = 0;
for await (const chunk of request) {
size += chunk.length;
if (size > MAX_BODY_SIZE) throw new Error("Suuraan baay'ee guddaadha (Max 15MB).");
chunks.push(chunk);
}
return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
const server = createServer(async (request, response) => {
if (request.method === "GET" && request.url === "/health") {
return sendJson(response, 200, { ok: true, service: "Raju Math Solver" });
}
const clientIp = request.headers["x-forwarded-for"] || request.socket.remoteAddress;
if (isRateLimited(clientIp)) {
return sendJson(response, 429, { error: "Gaaffii baay'ee ergiteetta, xinnoo eegi." });
}
if (request.method === "POST" && request.url === "/solve-math") {
try {
const body = await readJson(request);
const { imageBase64, mimeType, language = "Afaan Oromoo", extraQuestion = "" } = body;
if (!imageBase64 || !mimeType) { return sendJson(response, 400, { error: "Suuraan gaaffii herregaa hin ergamne." }); }
const systemPrompt = You are Raju Math Solver, an expert mathematics tutor created by Siraj Amin (Raju) at Dire Dawa University.
Analyze the math problem in the image carefully.
Respond strictly in ${language}.
Structure your response clearly using these exact sections:
Gaaffii Hubatame (Recognized Problem): Write out the exact math problem seen in the image.
Tartiiba Furmaataa (Step-by-Step Solution): Explain each step clearly and simply so a student can understand.
Deebii Xumuraa (Final Answer): State the final answer clearly at the bottom.
If the image does not contain a math or science problem, politely inform the user in ${language}.;const url = https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)};const upstream = await fetch(url, {
method: "POST",
headers: { "content-type": "application/json" },
signal: AbortSignal.timeout(60000),
body: JSON.stringify({
systemInstruction: { parts: [{ text: systemPrompt }] },
contents: [{
role: "user",
parts: [
{ inlineData: { mimeType, data: imageBase64 } },
{ text: extraQuestion || "Gaaffii herregaa suuraa kana keessa jiru tartiibaan naaf furi." }
]
}]
})
});const result = await upstream.json();
const solution = result?.candidates?.[0]?.content?.parts?.[0]?.text;if (!upstream.ok || !solution) {
return sendJson(response, 502, { error: "AI'n gaaffii kana furuu hin dandeenye, irra deebi'ii yaali." });
}return sendJson(response, 200, { solution: solution.trim() });
} catch (error) {
return sendJson(response, 500, { error: error.message });
}
}
return sendJson(response, 404, { error: "Endpoint not found." });
});
server.listen(port, "0.0.0.0", () => {
console.log("Raju Math API listening on port " + port);
});
