// Servidor de tokens del demo: guarda la API key de AssemblyAI fuera del navegador
// y entrega tokens temporales de un solo uso. Equivale a server/index.js en local.
import { chatReply } from "./chat.mjs";
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";

const TOKEN_ENDPOINT = "https://agents.assemblyai.com/v1/token";
const ssm = new SSMClient({});
let cachedKey = null;

async function getKey() {
  if (cachedKey) return cachedKey;
  const out = await ssm.send(new GetParameterCommand({ Name: process.env.KEY_PARAM, WithDecryption: true }));
  cachedKey = out.Parameter?.Value?.trim() || null;
  return cachedKey;
}

// Key opcional de OpenAI para el chat (mejor español que los modelos pequeños del gateway).
let openaiKey, openaiAt = 0;
async function getOpenaiKey() {
  if (openaiKey || Date.now() - openaiAt < 60000 || !process.env.OPENAI_KEY_PARAM) return openaiKey || null;
  openaiAt = Date.now();
  try {
    const out = await ssm.send(new GetParameterCommand({ Name: process.env.OPENAI_KEY_PARAM, WithDecryption: true }));
    openaiKey = out.Parameter?.Value?.trim() || null;
  } catch (err) {
    if (err.name !== "ParameterNotFound") console.error("No se pudo leer la key de OpenAI en SSM:", err.name);
  }
  return openaiKey || null;
}

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body),
});

// El CORS lo resuelve la Function URL (orígenes permitidos definidos en el stack).
export const handler = async (event) => {
  const path = (event.rawPath || "/").replace(/\/+$/, "");

  let key = null;
  try {
    key = await getKey();
  } catch (err) {
    console.error("No se pudo leer la key en SSM:", err.name);
  }

  if (path === "/api/health") return json(200, { ok: true, voiceConfigured: Boolean(key), chatConfigured: Boolean(key) });

  // Chat de reservas con un modelo de IA (misma key, por el LLM Gateway de AssemblyAI).
  if (path === "/api/chat") {
    if (event.requestContext?.http?.method !== "POST") return json(405, { error: "Usa POST." });
    const openai = await getOpenaiKey();
    if (!key && !openai) return json(503, { error: "Falta la key del modelo en el servidor." });
    let payload = null;
    try { payload = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "{}"); } catch { return json(400, { error: "JSON inválido." }); }
    const out = await chatReply({ assembly: key, openai }, payload);
    return json(out.status, out.body);
  }

  if (path === "/api/voice-token") {
    if (!key) return json(503, { error: "Falta la key de AssemblyAI en el servidor." });
    try {
      const params = new URLSearchParams({ expires_in_seconds: "300", max_session_duration_seconds: "600" });
      const r = await fetch(`${TOKEN_ENDPOINT}?${params}`, { headers: { Authorization: `Bearer ${key}` } });
      if (!r.ok) {
        const detail = await r.text();
        if (r.status === 401 || r.status === 403) cachedKey = null; // por si la key se rotó
        return json(502, { error: `AssemblyAI rechazó la solicitud de token (${r.status}).`, detail: detail.slice(0, 300) });
      }
      const { token } = await r.json();
      return json(200, { token });
    } catch (err) {
      return json(502, { error: `No se pudo contactar a AssemblyAI: ${err.message}` });
    }
  }

  return json(404, { error: "No encontrado" });
};
