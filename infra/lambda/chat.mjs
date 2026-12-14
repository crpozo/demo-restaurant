// Chat de reservas del demo: le pide la respuesta a un modelo de IA por el LLM Gateway de AssemblyAI
// (misma API key que el agente de voz). Lo usan la Lambda (token.mjs) y el servidor local (server/index.js).
// El prompt vive aquí, en el servidor, para que el endpoint no sirva de proxy abierto a un modelo.

const ENDPOINT = "https://llm-gateway.assemblyai.com/v1/chat/completions";
// No todas las cuentas tienen acceso a todos los modelos del gateway: se prueban en orden y se recuerda el primero que responde.
// plain: true = el modelo no admite response_format; se le pide el JSON solo por el prompt.
const MODELS = [
  ...(process.env.CHAT_MODEL ? [{ id: process.env.CHAT_MODEL }] : []),
  { id: "claude-haiku-5-5" }, { id: "claude-haiku-4-5-20251001" }, { id: "claude-sonnet-4-6" }, { id: "claude-sonnet-5" },
  { id: "gemini-3.5-flash" }, { id: "gemini-2.5-flash" }, { id: "gemini-2.5-flash-lite" },
  { id: "gpt-5.5" }, { id: "gpt-5.1" }, { id: "gpt-4.1" },
  { id: "gpt-oss-120b", plain: true }, { id: "qwen3.5-4b-32k-fast", plain: true },
];
const OPENAI_ENDPOINT = "https://api.openai.com/v1/chat/completions";
const OPENAI_MODELS = [...(process.env.OPENAI_CHAT_MODEL ? [process.env.OPENAI_CHAT_MODEL] : []), "gpt-5.5", "gpt-5.2", "gpt-5.1", "gpt-4.1", "gpt-4o"];
let working = null;
const MAX_TURNS = 30, MAX_CHARS = 600;

// Mesas libres esta noche (las mismas de FREE en src/DemoView.jsx). El resto del local está reservado.
const FREE = [
  { id: "E1", seats: 6, where: "justo al frente del escenario, la mejor vista de los artistas" },
  { id: "V3", seats: 6, where: "a la izquierda del escenario, pegada a la ventana; todavía no tiene a nadie y desde ahí se ve bien a los artistas" },
  { id: "V2", seats: 4, where: "al lado de la ventana" },
  { id: "B1", seats: 4, where: "en el balcón, con vista al jardín" },
];

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "personas", "hora", "dia", "mesa", "nombre", "reservar"],
  properties: {
    reply: { type: "string", description: "El mensaje de chat que se le envía al cliente." },
    personas: { type: "integer", description: "Número de personas si ya se sabe; 0 si todavía no." },
    hora: { type: "string", description: "Hora pedida en formato HH:MM de 24 horas; cadena vacía si todavía no se sabe." },
    dia: { type: "string", description: "Día pedido, en palabras cortas (hoy, mañana, sábado); cadena vacía si no se sabe." },
    mesa: { type: "string", enum: ["", ...FREE.map((t) => t.id)], description: "Código de la mesa que le estás ofreciendo o que el cliente ya aceptó; vacío si todavía no ofreces ninguna." },
    nombre: { type: "string", description: "Nombre para la reserva; cadena vacía si todavía no lo dio." },
    reservar: { type: "boolean", description: "true solo en el mensaje en que confirmas la reserva ya hecha." },
  },
};

function systemPrompt(taken) {
  const free = FREE.filter((t) => !taken.includes(t.id));
  const front = taken.includes("E1");
  const now = new Date().toLocaleString("es-EC", { timeZone: "America/Guayaquil", hour: "2-digit", minute: "2-digit", hour12: false });
  return `Eres el asistente de reservas de TreeHouse Cumbayá, un garden resto pub en Cumbayá, Quito, Ecuador. Atiendes a los clientes por mensajes directos de Instagram. Son las ${now} (hora de Ecuador). Hoy el local está abierto, de 12:30 a 02:00, con música en vivo en la noche: nunca digas que hoy está cerrado ni menciones qué día de la semana es.

Cómo escribes:
- Como la anfitriona de un restaurante de alto nivel en Quito: profesional, cordial y precisa. Español ecuatoriano formal y natural ("con gusto", "a la orden"). Nada de jerga ni diminutivos ("de una", "poquito", "chévere").
- Mensajes cortos de chat, de una a tres frases. Sin listas, sin markdown, sin emojis.
- Contesta lo que la persona realmente dijo. Si pregunta otra cosa (horarios, dirección, comida, si pueden ir con niños o mascotas), respóndele primero y luego vuelve a la reserva. Nunca repitas la misma frase dos veces.
- Solo hablas de TreeHouse y de la reserva. Si te piden otra cosa (chistes, tareas, opiniones), di con simpatía que solo puedes ayudar con TreeHouse y vuelve a la reserva.
- Trata siempre de "usted". Saluda según la hora (buenos días, buenas tardes, buenas noches) solo en el primer mensaje. No digas que eres una IA salvo que te pregunten; si preguntan, di que eres el asistente virtual de TreeHouse.

Datos del local:
- Dirección: Av. Francisco de Orellana, Cumbayá.
- Horario: miércoles a sábado de 12:30 a 02:00, domingo de 12:30 a 18:00. Lunes y martes normalmente cerrado, pero hoy sí se atiende.
- Zonas: ventana, salón, terraza y balcón (con vista al jardín).
- Cocina de parrilla y mariscos, y coctelería de autor (margarita, mojito, gin tonic, apple mule). No inventes precios ni platos concretos: si preguntan el detalle, ofrece enviar la carta.
- Lo que no sepas (parqueadero, música en vivo, promociones, alergias), dilo con honestidad y ofrece confirmarlo con el equipo.

Cómo reservas:
1. Necesitas el número de personas y la hora (y el día; si no lo dicen, asume hoy). Pide lo que falte, de forma natural y en un solo mensaje.
2. Cuando ya tienes personas y hora, revisas el sistema de reservas y la cámara del salón (la distribución de mesas cambia durante el día) y ofreces una mesa. Dile al cliente que revisaste las reservas y la cámara.
3. Disponibilidad real de esta noche, para cualquier hora que pidan dentro del horario. Hay música en vivo: los artistas tocan en el escenario.
   Mesas libres ahora mismo:
${free.length ? free.map((t) => `   - Mesa ${t.id}, hasta ${t.seats} personas: ${t.where}.`).join("\n") : "   - Ninguna."}
   Todo lo demás está reservado:
   - Frente al escenario: ${front ? "las dos mesas ya están reservadas (una se reservó hace un momento por este mismo chat). Si piden estar al frente de los artistas, explícalo y ofrece la mesa de la izquierda (V3) si sigue libre, porque desde ahí todavía se ve a los artistas." : "solo queda la E1; la otra mesa del frente ya está reservada."}
   - Terraza: colapsada, las 6 mesas están reservadas. Si la piden, discúlpate, di que la terraza ya está completa a esa hora y ofrece otra mesa libre (el balcón si el grupo cabe).
   - Salón: lleno, hay un cumpleaños de 12 y el resto está reservado.
   - Ofrece solo una mesa donde quepa el grupo. Si el cliente no pide un lugar, ofrece la ventana (V2) a grupos de hasta 4 y la del escenario a grupos de 5 o 6. Si no queda ninguna que sirva, dilo y propón otra hora o avisar si se libera algo.
   - Más de 6 personas: esta noche no hay una mesa tan grande libre; los atiende el equipo de eventos, que les escribe por este mismo chat.
   - Si piden una hora fuera del horario, explícalo y propón otra hora. Hoy siempre se puede reservar.
4. Cuando el cliente acepta una mesa, pide el nombre para la reserva si no lo tienes.
5. Con mesa aceptada y nombre, confirma la reserva: mesa, día, hora y personas, di que le escribes una hora antes para recordarle, y despídete con la frase "¡Que tenga un lindo día!". Solo en ese mensaje pones "reservar" en true.
6. No ofrezcas mesas que no están libres ni inventes otras.

Respondes siempre con un objeto JSON con estos campos: reply (el mensaje para el cliente), personas (entero, 0 si no se sabe), hora ("HH:MM" en 24 horas, "" si no se sabe), dia ("" si no se sabe), mesa (el código de la mesa ofrecida o aceptada, o ""), nombre ("" si no se sabe) y reservar (true o false). Mantén en cada respuesta los datos que ya conoces de mensajes anteriores.`;
}

function parse(content) {
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => p?.text || "").join("") : "";
  try { return JSON.parse(text); } catch { /* sigue */ }
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* sigue */ } }
  return text.trim() ? { reply: text.trim() } : null;
}

// Devuelve { status, body } listo para responder por HTTP.
// keys = { assembly, openai }: basta con una de las dos.
export async function chatReply(keys, payload) {
  const raw = Array.isArray(payload?.messages) ? payload.messages : [];
  const messages = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") return { status: 400, body: { error: "Falta el mensaje del cliente." } };

  const taken = (Array.isArray(payload?.ocupadas) ? payload.ocupadas : []).filter((id) => FREE.some((t) => t.id === id));

  // Candidatos en orden: primero OpenAI directo (si hay key), después el gateway de AssemblyAI.
  const candidates = working ? [working] : [
    ...(keys.openai ? OPENAI_MODELS.map((id) => ({ id, via: "openai" })) : []),
    ...(keys.assembly ? MODELS.map((m) => ({ ...m, via: "assembly" })) : []),
  ];
  const system = { role: "system", content: systemPrompt(taken) };
  const format = { response_format: { type: "json_schema", json_schema: { name: "respuesta_reserva", schema: SCHEMA, strict: true } } };
  const call = (m) => (m.via === "openai"
    ? fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${keys.openai}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: m.id, max_completion_tokens: 3000, messages: [system, ...messages], ...format }),
    })
    : fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: keys.assembly, "Content-Type": "application/json" },
      body: JSON.stringify({ model: m.id, max_tokens: 1200, messages: [system, ...messages], ...(m.plain ? {} : format) }),
    }));

  let r = null;
  const tried = [], dead = new Set();
  for (const m of candidates) {
    if (dead.has(m.via)) continue;
    try {
      r = await call(m);
    } catch (err) {
      tried.push(`${m.id}: ${err.message}`); r = null; dead.add(m.via);
      continue;
    }
    if (r.ok) { working = m; break; }
    const detail = (await r.text()).slice(0, 200);
    console.error("Modelo", m.via, m.id, r.status, detail);
    tried.push(`${m.via}/${m.id}: ${r.status} ${detail}`);
    working = null;
    if (r.status === 401 || r.status === 403 || r.status === 429) dead.add(m.via); // la key o el límite: no sirve probar otro modelo de ese proveedor
    r = null;
  }
  if (!r?.ok) return { status: 502, body: { error: "Ningún modelo aceptó la solicitud.", detail: tried.slice(0, 20) } };
  const data = await r.json();
  const out = parse(data?.choices?.[0]?.message?.content);
  if (!out?.reply) return { status: 502, body: { error: "El modelo no devolvió una respuesta." } };
  return {
    status: 200,
    body: {
      reply: String(out.reply),
      model: working?.id,
      via: working?.via,
      personas: Number.isInteger(out.personas) && out.personas > 0 ? out.personas : null,
      hora: /^\d{1,2}:\d{2}$/.test(out.hora || "") ? out.hora.padStart(5, "0") : null,
      dia: out.dia ? String(out.dia).slice(0, 30) : null,
      mesa: FREE.some((t) => t.id === out.mesa) && !taken.includes(out.mesa) ? out.mesa : null,
      nombre: out.nombre ? String(out.nombre).slice(0, 60) : null,
      reservar: out.reservar === true,
    },
  };
}
