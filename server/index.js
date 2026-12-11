// Servidor mínimo: guarda la API key de AssemblyAI y entrega tokens temporales al navegador.
import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chatReply } from "../infra/lambda/chat.mjs";

const app = express();
const PORT = process.env.PORT || 8787;
const TOKEN_ENDPOINT = "https://agents.assemblyai.com/v1/token";
const hasKey = () => Boolean(process.env.ASSEMBLYAI_API_KEY?.trim());

// Permite que la web alojada en otro dominio (p. ej. GitHub Pages) pida tokens a este servidor.
const ALLOWED = (process.env.ALLOWED_ORIGINS || "https://crpozo.github.io").split(",").map((o) => o.trim());
app.use("/api", (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED.includes(origin)) {
    res.set({ "Access-Control-Allow-Origin": origin, Vary: "Origin", "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "content-type" });
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/api/health", (_req, res) => res.json({ ok: true, voiceConfigured: hasKey(), chatConfigured: hasKey() }));

// Chat de reservas con un modelo de IA (misma key, por el LLM Gateway de AssemblyAI).
app.post("/api/chat", express.json({ limit: "60kb" }), async (req, res) => {
  const openai = process.env.OPENAI_API_KEY?.trim() || null;
  if (!hasKey() && !openai) return res.status(503).json({ error: "Falta ASSEMBLYAI_API_KEY u OPENAI_API_KEY en el archivo .env del servidor." });
  const out = await chatReply({ assembly: process.env.ASSEMBLYAI_API_KEY?.trim() || null, openai }, req.body);
  res.status(out.status).json(out.body);
});

// Cada token sirve para una sola sesión: el navegador pide uno nuevo antes de cada llamada.
app.get("/api/voice-token", async (_req, res) => {
  if (!hasKey()) {
    return res.status(503).json({ error: "Falta ASSEMBLYAI_API_KEY en el archivo .env del servidor." });
  }
  try {
    const params = new URLSearchParams({ expires_in_seconds: "300", max_session_duration_seconds: "900" });
    const r = await fetch(`${TOKEN_ENDPOINT}?${params}`, {
      headers: { Authorization: `Bearer ${process.env.ASSEMBLYAI_API_KEY.trim()}` },
    });
    if (!r.ok) {
      const detail = await r.text();
      return res.status(502).json({ error: `AssemblyAI rechazó la solicitud de token (${r.status}).`, detail: detail.slice(0, 300) });
    }
    const { token } = await r.json();
    res.json({ token });
  } catch (err) {
    res.status(502).json({ error: `No se pudo contactar a AssemblyAI: ${err.message}` });
  }
});

// En producción sirve el build de Vite.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
app.use(express.static(dist));
app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html"), (err) => err && res.status(404).end()));

app.listen(PORT, () => {
  console.log(`API en http://localhost:${PORT} · agente de voz ${hasKey() ? "configurado" : "SIN KEY (agrega ASSEMBLYAI_API_KEY en .env)"}`);
});
