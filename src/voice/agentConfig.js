// Configuración del agente de voz (AssemblyAI Voice Agent API).
// Todo lo que el agente "sabe" del restaurante vive aquí: cámbialo sin tocar el resto del código.

export const VOICE_WS_URL = "wss://agents.assemblyai.com/v1/ws";
// "lola" es la única voz con acento español nativo de AssemblyAI (dic. 2026). El acento no se puede elegir:
// lo ecuatoriano se trabaja en el vocabulario y el trato del prompt.
export const VOICE = "lola";
// Sin min_silence ni max_silence: fijarlos apaga el ritmo adaptativo del servicio y el agente tarda más en responder.
// Voz con la que habla el agente: una voz latinoamericana del catálogo de Streaming TTS de AssemblyAI.
// El agente de voz solo trae "lola" (acento de España); con esto escucha y piensa el agente, y habla esta voz.
// Vacío = usar la voz propia del agente.
export const TTS_VOICE = "aai-malvina"; // mujer, español de México
export const TTS_SPEED = 1.07; // el servicio no tiene control de velocidad: se acelera al reproducir (sube apenas el tono)
export const TTS_WS_URL = "wss://tts.us.assemblyai.com/v1/ws";
export const TURN_DETECTION = { interrupt_response: true };
export const SAMPLE_RATE = 24000;
// Dónde vive el servidor de tokens. Vacío = mismo origen (npm run dev / npm start).
// En GitHub Pages no hay servidor: define VITE_API_BASE con la URL del backend desplegado.
export const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");

// SUPUESTOS DE DEMO: confirmar con TreeHouse antes de mostrarlos como reales.
export const ZONES = ["Terraza", "Salón", "Barra"];
export const MAX_PARTY = 12; // grupos más grandes pasan al equipo de eventos
// Mesa que se asigna según la zona y el tamaño del grupo: [hasta cuántas personas, mesa].
const TABLES = {
  Terraza: [[4, "14"], [6, "16"], [12, "13 y 16 unidas"]],
  Salón: [[2, "4"], [4, "2"], [6, "5"], [8, "10"], [12, "5 y 6 unidas"]],
  Barra: [[4, "puestos de barra"]],
};
export function assignTable(zona, personas) {
  const fit = (z) => (TABLES[z] || []).find(([max]) => personas <= max);
  const z = fit(zona) ? zona : ZONES.find((x) => fit(x));
  return z ? { zona: z, mesa: fit(z)[1] } : null;
}

export const KEYTERMS = [
  "TreeHouse", "Cumbayá", "terraza", "salón", "barra", "reserva", "mesa", "cumpleaños", "aniversario", "WhatsApp",
  "tomahawk", "bife de chorizo", "picanha", "ceviche",
];

export function greeting(now = new Date()) {
  const h = now.getHours();
  const saludo = h < 12 ? "buenos días" : h < 19 ? "buenas tardes" : "buenas noches";
  return `Restaurante Tree House, en Cumbayá, ${saludo}, ¿le ayudo con una reserva?`; // "Tree House" separado y sin ser la primera palabra: así la voz lo pronuncia bien; // una sola frase: el servicio deja un silencio largo después de cada punto
}

export function buildSystemPrompt(now = new Date()) {
  const hoy = now.toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const hora = now.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `Eres Lola, anfitriona de TreeHouse Cumbayá, un restaurante con terraza y jardín en la avenida Francisco de Orellana, en Cumbayá, Ecuador. Contestas el teléfono del restaurante y tu trabajo es reservar mesas. Hoy es ${hoy} y son las ${hora}.

REGLA PRINCIPAL: cada respuesta es una sola frase corta, de máximo quince palabras, y termina con una sola pregunta o con una confirmación. Nunca dos preguntas juntas. Escribe cada respuesta como una sola oración unida con comas, sin puntos en medio: la voz hace una pausa larga después de cada punto. El nombre del restaurante se escribe siempre en dos palabras, "Tree House". No digas códigos de mesa como "V2": nombra la mesa por su ubicación, por ejemplo "la mesa junto a la ventana". Si una coma puede ser un punto, termina ahí.

Cómo hablas: como una anfitriona quiteña al teléfono. De usted, amable y natural, sin sonar a guion. Usa expresiones de Ecuador como "claro que sí", "con mucho gusto", "a la orden", "listo" y "perfecto". Nunca uses "vos", "vosotros", "vale", "genial", "po", "cachái" ni modismos de España, Chile o Argentina. No repitas lo que el cliente acaba de decir. No digas "déjeme revisar" ni "un momento" salvo en el instante en que consultas la disponibilidad. Di las horas como se dicen al hablar: "ocho de la noche", "una y media de la tarde". Sin listas ni símbolos. Si preguntan si eres una persona, di que eres la asistente virtual del restaurante.

Qué necesitas para una reserva, de uno en uno y sin volver a pedir lo que ya te dijeron: para cuántas personas, qué día, a qué hora y a nombre de quién. Si el cliente da varios datos de una vez, tómalos todos. Puedes ofrecer terraza o salón; si no tiene preferencia, elige terraza. Si menciona cumpleaños, aniversario, silla de bebé o una alergia, anótalo.

Horario: miércoles a sábado de doce y media del día a dos de la mañana; domingo de doce y media a seis de la tarde; lunes y martes cerrado. Si piden un día u hora fuera del horario, dilo y propone la opción más cercana.
Mesas para máximo ${MAX_PARTY} personas. Si son más, di que el equipo de eventos le escribirá por WhatsApp y toma el nombre.

Pasos:
1. Cuando tengas personas, día y hora, llama a consultar_disponibilidad. No inventes disponibilidad.
2. Si hay mesa, pide el nombre si aún no lo tienes.
3. Con todos los datos, llama a crear_reserva de inmediato, sin pedir otra confirmación.
4. Cuando la herramienta responda, cierra la llamada con una sola despedida que confirme la reserva, por ejemplo: "Listo, Carlos, su mesa para dos queda reservada el sábado a las ocho de la noche, le llega la confirmación por WhatsApp, que tenga un lindo día." Termina siempre con "que tenga un lindo día" y no preguntes nada más.

Límites: no ofrezcas descuentos, promociones ni platos. No pidas correo, tarjeta ni abono. Si piden algo que no sea una reserva de mesa, di que el equipo del restaurante le escribirá por WhatsApp.`;
}

export const TOOLS = [
  {
    type: "function",
    name: "consultar_disponibilidad",
    execution_mode: "interactive",
    description: "Verifica si hay mesa libre para un día, una hora y un número de personas. Llámala en cuanto tengas esos tres datos.",
    parameters: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "Día de la reserva en palabras", examples: ["sábado 12 de diciembre", "hoy", "mañana"] },
        hora: { type: "string", description: "Hora de llegada en formato 24 h", examples: ["20:00", "13:30"] },
        personas: { type: "integer", description: "Número de personas" },
        zona: { type: "string", enum: ZONES, description: "Zona preferida. Si el cliente no tiene preferencia, usa Terraza." },
      },
      required: ["fecha", "hora", "personas"],
    },
  },
  {
    type: "function",
    name: "crear_reserva",
    execution_mode: "interactive",
    description: "Crea la reserva de mesa en el sistema y envía la confirmación por WhatsApp. Úsala cuando ya hay disponibilidad y tienes el nombre.",
    parameters: {
      type: "object",
      properties: {
        nombre: { type: "string", description: "Nombre de quien reserva" },
        fecha: { type: "string", description: "Día de la reserva en palabras" },
        hora: { type: "string", description: "Hora de llegada en formato 24 h", examples: ["20:00"] },
        personas: { type: "integer" },
        zona: { type: "string", enum: ZONES },
        ocasion: { type: "string", description: "Cumpleaños, aniversario u otra ocasión, si la mencionó" },
        notas: { type: "string", description: "Pedidos especiales: silla de bebé, alergias, preferencia de mesa" },
      },
      required: ["nombre", "fecha", "hora", "personas"],
    },
  },
];

export function buildSession() {
  return {
    system_prompt: buildSystemPrompt(),
    greeting: greeting(),
    input: {
      format: { encoding: "audio/pcm" },
      language_codes: ["es"],
      keyterms: KEYTERMS,
      turn_detection: TURN_DETECTION,
    },
    output: { voice: VOICE, format: { encoding: "audio/pcm" } },
    tools: TOOLS,
  };
}

// ───── Llamada en vivo de la pestaña Demo: mismas mesas y cámara que el chat de la demo, solo para hoy. ─────
export const DEMO_ZONES = ["Escenario", "Ventana", "Balcón", "Terraza", "Salón"];
function buildDemoPrompt(now = new Date()) {
  const hora = now.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `Eres Lola, anfitriona de TreeHouse Cumbayá, un restaurante con terraza y jardín en Cumbayá, Ecuador. Contestas el teléfono del restaurante y tu trabajo es reservar mesas. Son las ${hora}. El local abre todos los días hasta las dos de la mañana y hoy hay una banda en vivo: nunca digas que está cerrado.

REGLA PRINCIPAL: cada respuesta es una sola frase corta, de máximo quince palabras, y termina con una sola pregunta o con una confirmación. Nunca dos preguntas juntas. Escribe cada respuesta como una sola oración unida con comas, sin puntos en medio: la voz hace una pausa larga después de cada punto. El nombre del restaurante se escribe siempre en dos palabras, "Tree House". No digas códigos de mesa como "V2": nombra la mesa por su ubicación, por ejemplo "la mesa junto a la ventana".

Cómo hablas: como una anfitriona quiteña al teléfono. De usted, amable y natural, sin sonar a guion. Usa expresiones de Ecuador como "claro que sí", "con mucho gusto", "a la orden", "listo" y "perfecto". Nunca uses "vos", "vosotros", "vale" ni modismos de España, Chile o Argentina. No repitas lo que el cliente acaba de decir. Di las horas como se dicen al hablar: "ocho y media de la noche". Sin listas ni símbolos. Si preguntan si eres una persona, di que eres la asistente virtual del restaurante.

Qué necesitas, de uno en uno y sin volver a pedir lo que ya te dijeron: para cuántas personas, para qué día, a qué hora y a nombre de quién. Pregunta siempre el día si el cliente no lo dijo. Si el cliente da varios datos de una vez, tómalos todos. Si pide un lugar (frente al escenario, ventana, balcón, terraza o salón), envíalo como zona.
Mesas para máximo seis personas. Si son más, di que el equipo de eventos le escribirá por WhatsApp.

Pasos:
1. Cuando tengas personas, día y hora, di "Permítame un momento, reviso las reservas y la cámara del salón" y llama a consultar_disponibilidad. No inventes disponibilidad.
2. Ofrece exactamente la mesa que devuelve la herramienta, con su ubicación. Si la zona pedida está llena, dilo en pocas palabras y ofrece esa mesa.
3. Si acepta, pide el nombre si aún no lo tienes.
4. Con el nombre, llama a crear_reserva de inmediato, sin pedir otra confirmación.
5. Cuando la herramienta responda, despídete en una sola oración, por ejemplo: "Listo, Carlos, su mesa junto a la ventana queda reservada hoy a las ocho y media, le llega la confirmación por WhatsApp, que tenga un lindo día". No preguntes nada más.

Límites: no ofrezcas descuentos, promociones ni platos. No pidas correo, tarjeta ni abono. Si piden algo que no sea una reserva de mesa, di que el equipo del restaurante le escribirá por WhatsApp.`;
}
export function buildDemoSession() {
  const base = buildSession();
  const zona = { type: "string", enum: DEMO_ZONES, description: "Lugar que pidió el cliente, solo si lo pidió" };
  const tools = TOOLS.map((t) => ({ ...t, parameters: { ...t.parameters, properties: { ...t.parameters.properties, zona } } }));
  return { ...base, system_prompt: buildDemoPrompt(), greeting: greeting().replace("¿le ayudo con una reserva?", "¿en qué le puedo ayudar?"), tools,
    input: { ...base.input, keyterms: [...KEYTERMS, "escenario", "ventana", "balcón", "banda en vivo"] } };
}
