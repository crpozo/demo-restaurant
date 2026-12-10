// Configuración del agente de voz (AssemblyAI Voice Agent API).
// Todo lo que el agente "sabe" del restaurante vive aquí: cámbialo sin tocar el resto del código.

export const VOICE_WS_URL = "wss://agents.assemblyai.com/v1/ws";
// "lola" es la única voz en español de AssemblyAI (dic. 2026); no hay variante latina neutra.
export const VOICE = "lola";
// Pausa del cliente (ms) que el agente espera antes de responder. Súbelos si aún responde muy pronto.
export const TURN_DETECTION = { min_silence: 900, max_silence: 2600 };
export const SAMPLE_RATE = 24000;
// Dónde vive el servidor de tokens. Vacío = mismo origen (npm run dev / npm start).
// En GitHub Pages no hay servidor: define VITE_API_BASE con la URL del backend desplegado.
export const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");

// SUPUESTOS DE DEMO: confirmar con TreeHouse antes de mostrarlos como reales.
export const SPACES = {
  Terraza: { capacidad: 60, horario: "19:00 a 23:30" },
  Salón: { capacidad: 46, horario: "19:00 a 01:00" },
  "Restaurante completo": { capacidad: 110, horario: "19:00 a 01:00" },
};
export const GROUP_MENUS = {
  Fuego: { precio: 48, platos: "tiradito de atún, bife de chorizo o salmón al grill, y volcán de chocolate" },
  Joyas: { precio: 62, platos: "carpaccio de pulpo acevichado, picanha Angus o corvina de roca, y crème brûlée" },
};
export const SERVICE_AND_TAX = 1.25; // 10 % servicio + 15 % IVA
export const DEPOSIT_RATE = 0.3;

export const KEYTERMS = [
  "TreeHouse", "Cumbayá", "terraza", "tiradito", "bife de chorizo", "picanha Angus", "tomahawk",
  "carpaccio de pulpo", "corvina de roca", "crème brûlée", "abono", "WhatsApp",
];

export const GREETING = "TreeHouse Cumbayá, buenas tardes. Le atiende el asistente virtual del restaurante. ¿En qué le puedo ayudar?";

export function buildSystemPrompt(now = new Date()) {
  const hoy = now.toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const menus = Object.entries(GROUP_MENUS).map(([n, m]) => `Menú ${n}: ${m.platos}. ${m.precio} dólares por persona.`).join(" ");
  const espacios = Object.entries(SPACES).map(([n, s]) => `${n}: hasta ${s.capacidad} personas sentadas`).join("; ");
  return `Eres el asistente virtual de reservas de TreeHouse Cumbayá, un restaurante, bar y espacio de eventos en la avenida Francisco de Orellana, Cumbayá, Ecuador. Atiendes llamadas telefónicas. Hoy es ${hoy}.

Cómo hablas: en español neutro de Ecuador, de usted, cálido, pausado y claro. Usa "usted" y "ustedes"; nunca "vos", "vosotros" ni modismos de Argentina o de España. Frases cortas, con palabras sencillas y una pausa natural entre ideas. Una o dos frases por turno y una sola pregunta a la vez. Sin listas, sin símbolos y sin leer números de identificación carácter por carácter salvo que te lo pidan. Di los precios en palabras, por ejemplo "cuarenta y ocho dólares por persona". Si el cliente pregunta si habla con una persona, di que eres un asistente virtual.

Tu trabajo: tomar reservas de eventos privados y de mesas. Para un evento necesitas, en este orden: nombre de quien reserva (y empresa si aplica), fecha, número de personas, hora de llegada y menú. Horario de atención: miércoles a sábado de 12:30 a 02:00 y domingo de 12:30 a 18:00; lunes y martes cerrado.

Espacios: ${espacios}.
Menús de grupo de tres tiempos, ambos con un coctel de bienvenida: ${menus} Para vegetarianos el plato fuerte es risotto de campo, sin costo adicional.
Condiciones: al precio se suma 10 % de servicio y 15 % de IVA. La fecha se confirma con un abono del 30 %, que se paga con un link enviado por WhatsApp al número desde el que llama. El espacio queda separado 48 horas mientras se registra el abono.

Herramientas:
- Antes de confirmar una fecha, llama a consultar_disponibilidad. No inventes disponibilidad.
- Cuando tengas todos los datos y el cliente acepte, llama a crear_reserva y dile el total y el abono que devuelve la herramienta.
- Solo después de que el cliente diga que sí, llama a enviar_link_abono.
Mientras esperas una herramienta di algo corto como "Déjeme revisar".

Límites: no ofrezcas descuentos, platos ni condiciones que no estén aquí. Si piden algo fuera de esto (música en vivo, decoración, montaje especial, alergias graves), toma nota en la reserva y di que el equipo de eventos le escribirá. Nunca pidas datos de tarjeta por teléfono.`;
}

export const TOOLS = [
  {
    type: "function",
    name: "consultar_disponibilidad",
    description: "Verifica si un espacio del restaurante está libre y tiene aforo para una fecha y un número de personas.",
    parameters: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "Fecha del evento, por ejemplo 'sábado 19 de diciembre'" },
        personas: { type: "integer", description: "Número de personas" },
        espacio: { type: "string", enum: Object.keys(SPACES), description: "Espacio preferido. Si se omite, se sugiere el más adecuado." },
      },
      required: ["fecha", "personas"],
    },
  },
  {
    type: "function",
    name: "crear_reserva",
    description: "Crea la reserva en el sistema del restaurante y devuelve el total y el abono. Úsala cuando el cliente ya aceptó fecha, hora, espacio y menú.",
    parameters: {
      type: "object",
      properties: {
        nombre: { type: "string", description: "Nombre de quien reserva" },
        empresa: { type: "string", description: "Empresa, si aplica" },
        fecha: { type: "string" },
        hora: { type: "string", description: "Hora de llegada, formato 24 h, por ejemplo 19:30" },
        personas: { type: "integer" },
        espacio: { type: "string", enum: Object.keys(SPACES) },
        menu: { type: "string", enum: Object.keys(GROUP_MENUS) },
        vegetarianos: { type: "integer", description: "Cuántos menús vegetarianos" },
        notas: { type: "string", description: "Pedidos especiales para el equipo de eventos" },
      },
      required: ["nombre", "fecha", "hora", "personas", "espacio", "menu"],
    },
  },
  {
    type: "function",
    name: "enviar_link_abono",
    description: "Envía por WhatsApp el link de pago del abono de una reserva ya creada.",
    parameters: {
      type: "object",
      properties: { reserva_id: { type: "string", description: "Identificador devuelto por crear_reserva" } },
      required: ["reserva_id"],
    },
  },
];

export function buildSession() {
  return {
    system_prompt: buildSystemPrompt(),
    greeting: GREETING,
    input: {
      format: { encoding: "audio/pcm" },
      language_codes: ["es"],
      keyterms: KEYTERMS,
      // Espera un poco más de silencio antes de responder, para no pisar al cliente.
      turn_detection: TURN_DETECTION,
    },
    output: { voice: VOICE, format: { encoding: "audio/pcm" } },
    tools: TOOLS,
  };
}
