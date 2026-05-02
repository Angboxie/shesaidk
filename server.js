const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const API_KEY = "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";
const PORT = 3000;

const MIME = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};

http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  if (req.method === "OPTIONS") { res.end(); return; }

  // ── GIF folder listing ──
  if (req.method === "GET" && req.url.startsWith("/api/gifs/")) {
    const folder = decodeURIComponent(req.url.replace("/api/gifs/", ""));
    const dir = path.join(__dirname, "assets", folder);
    fs.readdir(dir, (err, files) => {
      if (err || !files || !files.length) { res.writeHead(200); res.end("[]"); return; }
      const gifs = files.filter(f => /\.(gif|mp4|webp)$/i.test(f));
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(gifs));
    });
    return;
  }

  // ── AI analysis ──
  if (req.method === "POST" && req.url === "/api/analyze") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const { image, imageType, text } = JSON.parse(body);
        const parts = [];

        if (image) parts.push({ type: "image_url", image_url: { url: `data:${imageType};base64,${image}` } });
        if (text)  parts.push({ type: "text", text: `Chat messages:\n${text}` });

        parts.push({ type: "text", text: `You are a dating chat analyst. The user submitted this chat. For screenshots the user is on the RIGHT side. For text the user is the first person speaking.

Count EXACTLY how many of these signals are clearly present. Only count if literally visible in the chat.

RED FLAGS (bad for user — other person is not interested):
R1: user double texted (sent 2+ messages in a row without reply)
R2: other person replied with only one word (k, ok, yeah, sure, lol, haha)
R3: other person left user on read or delivered with no reply
R4: other person took hours to reply with no explanation
R5: user asked a question that got ignored or deflected
R6: other person cancelled plans or made excuses
R7: other person said busy without offering to reschedule
R8: other person used a full stop aggressively (k. sure. ok.)

GREEN FLAGS (good for user — other person IS interested):
G1: other person texted first unprompted
G2: other person said miss you / thinking of you / can't wait to see you
G3: other person made or confirmed concrete plans
G4: other person sent multiple messages in a row without user prompting
G5: other person used affectionate language or lots of emojis
G6: other person asked the user questions back
G7: other person complimented the user
G8: other person replied quickly and enthusiastically

Return ONLY raw JSON, no markdown, no backticks:
{"redFlags":<0-8>,"greenFlags":<0-8>,"reason":"<2 sentence brutal funny gen z verdict from the user's perspective>"}` });

        const payload = JSON.stringify({
          model: "gpt-4o",
          max_tokens: 600,
          messages: [{ role: "user", content: parts }]
        });

        const opts = {
          hostname: "api.openai.com",
          path: "/v1/chat/completions",
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${API_KEY}`,
            "Content-Length": Buffer.byteLength(payload)
          }
        };

        const proxy = https.request(opts, r => {
          let data = "";
          r.on("data", c => data += c);
          r.on("end", () => {
            try {
              const j = JSON.parse(data);
              if (j.error) { res.writeHead(500); res.end(JSON.stringify({ error: j.error.message })); return; }

              const raw = j.choices[0].message.content.replace(/```json|```/g, "").trim();
              const parsed = JSON.parse(raw);

              const red   = Math.min(8, Math.max(0, Number(parsed.redFlags)   || 0));
              const green = Math.min(8, Math.max(0, Number(parsed.greenFlags) || 0));

              // score: 0 = not cooked (good), 100 = very cooked (bad)
              const score = Math.min(100, Math.max(0, Math.round(50 + (red * 7) - (green * 7))));

              let level;
              if (score <= 20)      level = "Raw 🥩";
              else if (score <= 40) level = "Medium Rare 🩷";
              else if (score <= 60) level = "Medium 🍳";
              else if (score <= 80) level = "Fried 🔥";
              else                  level = "CHARCOAL 💀";

              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ score, level, reason: parsed.reason }));

            } catch(e) {
              res.writeHead(500);
              res.end(JSON.stringify({ error: "parse failed" }));
            }
          });
        });

        proxy.on("error", e => { res.writeHead(500); res.end(JSON.stringify({ error: e.message })); });
        proxy.write(payload);
        proxy.end();

      } catch(e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: "bad request" }));
      }
    });
    return;
  }

  // ── Static files ──
  const filePath = path.join(__dirname, req.url === "/" ? "index.html" : req.url);
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end("Not found"); return; }
    res.setHeader("Content-Type", MIME[path.extname(filePath)] || "text/plain");
    res.end(data);
  });

}).listen(PORT, () => console.log(`✅ SheSaidK running at http://localhost:${PORT}`));