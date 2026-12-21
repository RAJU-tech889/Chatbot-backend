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
method: "POST",
headers: {
"content-type": "application/json"
},
// Faayila guddaa (PDF/Sagalee) yeroo dubbisu sekondii 60 akka eegu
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
return sendJson(response, 200, {
reply: reply.trim()
});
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
