require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();
app.use(helmet());
app.use(express.json({ limit: "20kb" }));
app.use(express.static("public"));
app.use("/api/", rateLimit({ windowMs: 60 * 1000, limit: 15 }));

app.post("/api/generate", async (req, res) => {
  try {
    const { message, language, tone } = req.body || {};
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Please enter an Instagram DM." });
    }
    if (message.length > 4000) {
      return res.status(400).json({ error: "Message is too long (max 4000 characters)." });
    }
    const allowedLanguages = ["Tamil", "English"];
    const allowedTones = ["Friendly", "Professional", "Funny", "Casual", "Short"];
    if (!allowedLanguages.includes(language) || !allowedTones.includes(tone)) {
      return res.status(400).json({ error: "Choose a valid language and tone." });
    }
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(500).json({ error: "Server API key is not configured yet." });

    const prompt = `You write helpful Instagram DM replies. Return exactly 3 distinct alternatives as JSON: {"replies":["...","...","..."]}.
Write in ${language}. Tone: ${tone}. Keep replies natural, respectful, and suitable for Instagram.
Incoming DM:
${message.trim()}`;

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.8 }
        })
      }
    );
    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini request failed:", data.error?.message || response.status);
      return res.status(502).json({ error: "AI service error. Check your Gemini API key and try again." });
    }
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(raw);
    const replies = Array.isArray(parsed.replies) ? parsed.replies.slice(0, 3) : [];
    if (replies.length !== 3 || replies.some(x => typeof x !== "string")) {
      return res.status(502).json({ error: "AI returned an unexpected response. Please try again." });
    }
    res.json({ replies });
  } catch (err) {
    console.error("Generate error:", err.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`KTM DM AI running on port ${port}`));
