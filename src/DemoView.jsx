import React, { useEffect, useMemo, useRef, useState } from "react";
import AgentDesk from "./AgentDesk.jsx";
import { API_BASE, buildDemoSession } from "./voice/agentConfig.js";
import { useVoiceAgent } from "./voice/useVoiceAgent.js";
import { ArrowRight, Bookmark, Camera, Mic, Phone, PhoneOff, Heart, Check, CheckCheck, FileText, Martini, MessageCircle, RotateCcw, Send, ShieldCheck, TriangleAlert } from "lucide-react";

/* Vista · Demo guiada en tres escenas:
   1) reserva por chat, cruzando el sistema de reservas con la cámara del salón;
   2) cámara de la barra: inventario de licores y batches de cocteles;
   3) ventas y factura electrónica.
   Los videos son tomas reales de referencia (Pexels). Las detecciones, el chat y el envío al SRI son simulados. */

const usd = (n) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(n);
const usd0 = (n) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const ml = (n) => `${new Intl.NumberFormat("es-EC").format(Math.round(n))} ml`;
const hhmm = (d = new Date()) => d.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit", hour12: false });
// Campanita de notificación (dos notas), generada en el navegador: no necesita archivo de audio.
let dingCtx = null;
function ding() {
  try {
    dingCtx = dingCtx || new (window.AudioContext || window.webkitAudioContext)();
    const ac = dingCtx; ac.resume?.();
    [[1318.5, 0], [1760, 0.13]].forEach(([f, at]) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.75);
    });
  } catch { /* sin audio: la notificación igual se ve */ }
}
// Tono de llamada ("piii… piii…") mientras conecta. Devuelve la función que lo corta.
function ringback() {
  try {
    dingCtx = dingCtx || new (window.AudioContext || window.webkitAudioContext)();
    const ac = dingCtx; ac.resume?.();
    const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + 0.05;
    o.type = "sine"; o.frequency.value = 425; g.gain.value = 0;
    for (let i = 0; i < 12; i++) { // 1 s de tono, 0,7 s de silencio
      const t = t0 + i * 1.7;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 0.03); g.gain.setValueAtTime(0.14, t + 0.97); g.gain.linearRampToValueAtTime(0, t + 1);
    }
    o.connect(g).connect(ac.destination); o.start();
    return () => { try { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, 0.02); o.stop(ac.currentTime + 0.15); } catch { /* ya paró */ } };
  } catch { return () => {}; }
}
const ASSET = (f) => `${import.meta.env.BASE_URL}demo/${f}`;

/* ───────────── Video de cámara con marcos que siguen la toma ───────────── */
// La toma se mueve despacio y el clip va y vuelve; los marcos se desplazan lo mismo que la imagen.
function CameraVideo({ src, poster, drift, label, children, scanning }) {
  const video = useRef(null), layer = useRef(null);
  useEffect(() => {
    let raf;
    const tick = () => {
      const v = video.current;
      if (v && v.duration && layer.current) {
        const half = v.duration / 2, t = v.currentTime;
        const p = t <= half ? t / half : 2 - t / half;
        layer.current.style.transform = `translate(${drift[0] * p}%, ${drift[1] * p}%)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [drift]);
  return (
    <div className="relative self-start overflow-hidden rounded-md bg-[#0D1711]">
      <video ref={video} src={src} poster={poster} autoPlay muted loop playsInline className="block w-full" />
      <div ref={layer} className="absolute inset-0 will-change-transform">{children}</div>
      {scanning && <div className="demo-scan pointer-events-none absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-white/25 to-transparent" />}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-[#0D1711]/85 to-transparent px-3 pb-6 pt-2 text-[10.5px] tracking-[0.06em] text-white">
        <span className="flex items-center gap-1.5"><Camera size={12} strokeWidth={1.6} />{label}</span>
        <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E0553D]" />EN VIVO</span>
      </div>
    </div>
  );
}

/* ───────────── Guiones de los agentes (simulados) ───────────── */
const WANT = { escenario: "al frente de los artistas", terraza: "en la terraza", salon: "en el salón", ventana: "junto a la ventana", balcon: "en el balcón", izquierda: "a la izquierda" };
const checkRun = (c, pick, taken) => {
  const count = (zone) => { const all = TABLES.filter((t) => t.zone === zone); return `${zone === "Escenario" ? "Frente al escenario" : zone}: ${all.filter((t) => t.at === "r" || taken.includes(t.id)).length} de ${all.length} mesas reservadas`; };
  const zones = ["Escenario", "Ventana", "Salón", "Terraza", "Balcón"];
  const frontFull = taken.includes("E1"), asked = c.zone === "terraza" ? "Terraza" : c.zone === "salon" ? "Salón" : "Escenario";
  const seesStage = pick && (pick.id === "E1" || pick.id === "V3");
  return {
    key: `check-${Date.now()}`, agents: ["chat", "reservas", "vision"],
    apps: [
      { id: "res", tab: "Sistema de reservas", url: "sistema/reservas/agenda", title: "Agenda de reservas", fields: [["fecha", "Fecha"], ["hora", "Hora"]], button: "Buscar", rows: zones.map(count) },
      { id: "cam", tab: "Cámaras", url: "sistema/camaras/cam-01", title: "CAM 01 · Salón · lectura de mesas", rowsNow: true,
        rows: ["16 mesas detectadas en este momento", "2 mesas largas armadas hoy: S3 y T4", pick ? `Mesa ${pick.id}: sin nadie${seesStage ? ", con vista directa al escenario" : ""}` : "Ninguna mesa libre para ese grupo"] },
    ],
    steps: [
      { a: "chat", say: `Entiende el pedido: ${c.pax} personas, ${c.day} a las ${c.time}${WANT[c.zone] ? `, ${WANT[c.zone]}` : ""}.` },
      { a: "reservas", say: "Toma control de la computadora y abre el sistema de reservas.", open: "res" },
      { a: "reservas", say: "Escribe la fecha.", type: ["fecha", c.day] },
      { a: "reservas", say: "Escribe la hora.", type: ["hora", c.time] },
      { a: "reservas", say: "Busca las reservas de esa hora.", click: true },
      { a: "reservas", read: zones.indexOf(asked), say: asked === "Terraza" ? "Lee el resultado: la terraza está llena." : asked === "Salón" ? "Lee el resultado: el salón está lleno."
        : frontFull ? "Lee el resultado: al frente del escenario ya está todo reservado." : "Lee el resultado: al frente del escenario queda una mesa sin reservar.", mark: 1 },
      { a: "vision", say: "Abre la cámara cenital y cuenta las mesas armadas hoy.", open: "cam" },
      { a: "vision", say: "Detecta dos mesas largas que no están en el plano.", read: 1 },
      { a: "vision", read: 2, say: !pick ? "No encuentra una mesa libre para ese grupo." : pick.id === "V3" ? "Ve que la mesa de la izquierda no tiene a nadie y que desde ahí todavía se ve a los artistas." : `Confirma en la imagen que la mesa ${pick.id} no tiene a nadie.`, mark: 2 },
      { a: "chat", say: pick ? (frontFull && c.zone === "escenario" ? `Le explica que adelante ya está reservado y le ofrece la mesa ${pick.id}.` : `Le ofrece al cliente la mesa ${pick.id}.`) : "Le avisa al cliente que no queda mesa a esa hora.", mark: 3 },
    ],
  };
};
// Llamada de ejemplo: tiempos (en segundos) de cada frase en public/demo/llamada.mp3.
const CALL = [
  ["a", 0.56, 6.14, "TreeHouse Cumbayá, buenas noches. Le atiende el asistente de reservas. ¿En qué le puedo ayudar?"],
  ["c", 6.60, 9.48, "Buenas noches. Quiero reservar una mesa para hoy."],
  ["a", 9.94, 12.73, "Con mucho gusto. ¿Para cuántas personas y a qué hora?"],
  ["c", 13.19, 16.80, "Somos cuatro, a las ocho y media. Si se puede, junto a la ventana."],
  ["a", 17.35, 20.79, "Permítame un momento, reviso las reservas y la cámara del salón."],
  ["a", 23.75, 31.88, "Gracias por esperar. A las ocho y media tengo disponible la mesa V2, junto a la ventana, para cuatro personas. ¿Desea que se la reserve?"],
  ["c", 32.44, 34.82, "Sí, por favor. A nombre de Andrés Molina."],
  ["a", 36.86, 47.00, "Listo, señor Molina. Su reserva queda confirmada: hoy a las ocho y media, mesa V2, para cuatro personas. Le enviaremos un recordatorio por WhatsApp. ¡Que tenga un lindo día!"],
  ["c", 47.46, 49.13, "Muchas gracias. Hasta luego."],
].map(([who, t, end, text]) => ({ who, t, end, text }));
const hhmmss = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
// Mensaje que no necesita la computadora: el agente de conversación lee y contesta.
const msgRun = (text) => ({
  key: `msg-${Date.now()}`, agents: ["chat", "reservas", "vision"], apps: [],
  steps: [
    { a: "chat", say: `Lee el mensaje del cliente: "${text.length > 60 ? `${text.slice(0, 60)}…` : text}"` },
    { a: "chat", say: "Entiende qué pide y qué datos faltan." },
    { a: "chat", say: "Le responde por el chat." },
  ],
});
const pourRun = (k, amount, drink) => ({
  key: `pour-${Date.now()}`, agents: ["vision", "inventario"],
  apps: [
    { id: "cam", tab: "Cámaras", url: "sistema/camaras/cam-05", title: "CAM 05 · Barra · estante de licores", rowsNow: true, rows: [`Detecta: ${drink.toLowerCase()} servido`, `Botella de ${PRODUCTS[k].name.toLowerCase()}: bajó ${amount} ml`] },
    { id: "inv", tab: "ERP · Inventario", url: "erp/inventario/salidas", title: "Registrar salida de bodega", fields: [["motivo", "Motivo"], [k, `${PRODUCTS[k].name} (ml)`]], button: "Registrar salida",
    rows: ["Salida registrada en el inventario", "Existencias actualizadas"] },
  ],
  steps: [
    { a: "vision", say: "Entra a la cámara de la barra.", open: "cam" },
    { a: "vision", say: `Ve que sirven un ${drink.toLowerCase()}.`, read: 0 },
    { a: "vision", say: "Mide cuánto bajó la botella.", read: 1 },
    { a: "inventario", say: "Abre el ERP de inventario.", open: "inv" },
    { a: "inventario", say: "Escribe el motivo.", type: ["motivo", `${drink} servido`] },
    { a: "inventario", say: `Escribe los ${amount} ml de ${PRODUCTS[k].name.toLowerCase()}.`, type: [k, amount] },
    { a: "inventario", say: "Registra la salida.", click: true, mark: 1 },
  ],
});
const bookRun = (r) => ({
  key: `book-${r.id}`, agents: ["chat", "reservas", "vision"],
  apps: [{ id: "new", tab: "Nueva reserva", url: "sistema/reservas/nueva", title: "Nueva reserva", fields: [["nombre", "Nombre"], ["pax", "Personas"], ["cuando", "Fecha y hora"], ["mesa", "Mesa"]], button: "Guardar reserva",
    rows: [`Reserva ${r.id} guardada`, `Mesa ${r.table} bloqueada a las ${r.time}`] }],
  steps: [
    { a: "chat", say: `El cliente aceptó la mesa ${r.table}. Pasa los datos al agente de reservas.` },
    { a: "reservas", say: "Abre el formulario de nueva reserva.", open: "new" },
    { a: "reservas", say: "Escribe el nombre.", type: ["nombre", r.name] },
    { a: "reservas", say: "Escribe el número de personas.", type: ["pax", r.pax] },
    { a: "reservas", say: "Escribe la fecha y la hora.", type: ["cuando", `${r.date} · ${r.time}`] },
    { a: "reservas", say: "Asigna la mesa.", type: ["mesa", `${r.table} · ${r.space}`] },
    { a: "reservas", say: "Guarda la reserva.", click: true, mark: 1 },
    { a: "reservas", say: `Confirma que quedó guardada como ${r.id}.`, read: 0 },
    { a: "chat", say: "Envía la confirmación al cliente y programa el recordatorio de una hora antes.", mark: 2 },
  ],
});
// Una mesa de la terraza cancela: el sistema la libera, la cámara confirma que quedó vacía y se avisa a quien la pidió.
const cancelRun = (r, t, old) => ({
  key: `cancel-${r.id}`, agents: ["reservas", "vision", "chat"],
  apps: [
    { id: "res", tab: "Sistema de reservas", url: "sistema/reservas/agenda", title: "Agenda de reservas · cambios", rowsNow: true,
      rows: [`${old.time} · ${old.name} · mesa ${t.id}: CANCELADA por el cliente, por chat`, `Lista de espera de la terraza: ${r.name}, ${r.pax} personas, ${r.time} (hoy en la mesa ${r.table})`] },
    { id: "cam", tab: "Cámaras", url: "sistema/camaras/cam-01", title: "CAM 01 · Salón · mesa " + t.id, rowsNow: true,
      rows: [`Mesa ${t.id}: las personas se levantan`, `Mesa ${t.id}: vacía, sin nadie sentado`] },
  ],
  steps: [
    { a: "chat", say: `Reconoce la cuenta que escribe: es ${old.name}, que ya había reservado por este chat. Quiere cancelar.` },
    { a: "reservas", say: `Abre la agenda y busca la reserva a nombre de ${old.name}.`, open: "res" },
    { a: "reservas", say: `Cancela la reserva de la mesa ${t.id} en la terraza.`, read: 0, mark: 1 },
    { a: "vision", say: "Abre la cámara del salón para confirmar la mesa.", open: "cam" },
    { a: "vision", say: `Ve que las personas de la mesa ${t.id} se levantan.`, read: 0, mark: 2 },
    { a: "vision", say: `Confirma que la mesa ${t.id} quedó vacía.`, read: 1, mark: 3 },
    { a: "reservas", say: "Busca quién había pedido la terraza a esa hora.", open: "res" },
    { a: "reservas", say: `Encuentra a ${r.name}, que preguntó por la terraza.`, read: 1 },
    { a: "chat", say: `Le escribe a ${r.name}, en el otro chat, para ofrecerle la mesa ${t.id}.`, mark: 4 },
  ],
});
const moveRun = (r, t) => ({
  key: `move-${r.id}`, agents: ["chat", "reservas"],
  apps: [{ id: "edit", tab: `Reserva ${r.id}`, url: `sistema/reservas/${r.id.toLowerCase()}`, title: `Editar reserva ${r.id} · ${r.name}`, fields: [["mesa", "Mesa"], ["nota", "Nota"]], button: "Guardar cambio",
    rows: [`Reserva ${r.id} movida a la mesa ${t.id}`, `Mesa ${r.table} liberada a las ${r.time}`] }],
  steps: [
    { a: "chat", say: "El cliente aceptó el cambio. Pasa los datos al agente de reservas." },
    { a: "reservas", say: `Abre la reserva ${r.id}.`, open: "edit" },
    { a: "reservas", say: "Cambia la mesa.", type: ["mesa", `${t.id} · ${t.zone}`] },
    { a: "reservas", say: "Anota el motivo.", type: ["nota", "Cambio por mesa liberada"] },
    { a: "reservas", say: "Guarda el cambio.", click: true, mark: 1 },
    { a: "reservas", say: `Confirma que la mesa ${r.table} quedó libre.`, read: 1 },
    { a: "chat", say: "Envía la confirmación del cambio al cliente.", mark: 2 },
  ],
});
const batchRun = (b, cost, low) => ({
  key: `batch-${b.id}-${Date.now()}`, agents: ["vision", "inventario"],
  apps: [
    { id: "cam", tab: "Cámaras", url: "sistema/camaras/cam-06", title: "CAM 06 · Barra · estación de batches", rowsNow: true,
      rows: [`Detecta: el personal prepara un batch de ${b.name} para ${b.n} personas`, ...Object.entries(b.uses).map(([k, a]) => `${PRODUCTS[k].name}: ${Math.round(a / 50)} medidas de 50 ml = ${ml(a)}`), `Licor usado en total: ${ml(Object.values(b.uses).reduce((x, y) => x + y, 0))}`] },
    { id: "inv", tab: "ERP · Inventario", url: "erp/inventario/salidas", title: "Registrar salida de bodega", fields: [["motivo", "Motivo"], ...Object.keys(b.uses).map((k) => [k, `${PRODUCTS[k].name} (ml)`])], button: "Registrar salida",
      rows: ["Salida registrada en el inventario", `Costo de licor ${usd(cost)} · ${usd(cost / b.n)} por coctel`] },
    ...(low.length ? [{ id: "buy", tab: "ERP · Compras", url: "erp/compras/pedidos", title: "Pedido a proveedor", fields: [["prod", "Producto"], ["cant", "Cantidad"]], button: "Crear pedido", rows: ["Pedido en borrador, pendiente de aprobación del gerente"] }] : []),
  ],
  steps: [
    { a: "vision", say: "Entra a la cámara de la estación de batches.", open: "cam" },
    { a: "vision", say: `Ve al personal preparar un batch de ${b.name} para ${b.n} personas.`, read: 0 },
    ...Object.entries(b.uses).map(([k, a], i) => ({ a: "vision", say: `Cuenta las medidas de ${PRODUCTS[k].name.toLowerCase()} que entran al recipiente: ${ml(a)}.`, read: i + 1 })),
    { a: "vision", say: "Suma el licor usado en el batch.", read: Object.keys(b.uses).length + 1 },
    { a: "inventario", say: "Toma control de la computadora y abre el ERP de inventario.", open: "inv" },
    { a: "inventario", say: "Escribe el motivo de la salida.", type: ["motivo", `Batch de ${b.name} × ${b.n}`] },
    ...Object.entries(b.uses).map(([k, amount]) => ({ a: "inventario", say: `Escribe los ${ml(amount)} de ${PRODUCTS[k].name.toLowerCase()}.`, type: [k, amount] })),
    { a: "inventario", say: "Registra la salida.", click: true, mark: 1 },
    { a: "inventario", say: "Lee el costo por coctel.", read: 1 },
    ...(low.length ? [
      { a: "inventario", say: `Ve que ${PRODUCTS[low[0]].name.toLowerCase()} quedó bajo el mínimo y abre compras.`, open: "buy" },
      { a: "inventario", say: "Escribe el producto.", type: ["prod", PRODUCTS[low[0]].name] },
      { a: "inventario", say: "Escribe la cantidad.", type: ["cant", "3 botellas"] },
      { a: "inventario", say: "Crea el pedido.", click: true },
      { a: "inventario", say: "Deja el pedido listo para que el gerente lo apruebe.", read: 0 },
    ] : []),
  ],
});
const invoiceRun = ({ table, buyer, buyerId, subtotal, service, iva, total }) => ({
  key: `inv-${Date.now()}`, agents: ["factura", "inventario", "chat"],
  apps: [
    { id: "pos", tab: "Punto de venta", url: "erp/pos/cuenta", title: `Cuenta · ${table}`, rowsNow: true,
      rows: [`${BILL.length} productos · subtotal ${usd(subtotal)}`, `Servicio 10 %: ${usd(service)} · IVA 15 %: ${usd(iva)}`, `Total a cobrar: ${usd(total)}`] },
    { id: "erp", tab: "ERP · Facturación", url: "erp/ventas/factura/nueva", title: "Nueva factura de venta", fields: [["cli", "Cliente"], ["ruc", "Cédula o RUC"], ["sub", "Subtotal"], ["tot", "Total con servicio e IVA"]], button: "Generar y firmar",
      rows: ["Factura creada en el ERP con el detalle de la cuenta", "Firmada con la firma electrónica del local"] },
    { id: "sri", tab: "ERP · Documentos", url: "erp/documentos/electronicos (pruebas)", title: "Documentos electrónicos · envío al SRI", fields: [["doc", "Comprobante"]], button: "Enviar al SRI",
      rows: ["Recibido por el SRI", "Estado: AUTORIZADO"] },
  ],
  steps: [
    { a: "factura", say: "Toma control de la computadora y abre la cuenta de la mesa.", open: "pos" },
    { a: "factura", say: `Lee el total a cobrar: ${usd(total)}.`, read: 2 },
    { a: "factura", say: "Entra al ERP, el sistema de facturación del local.", open: "erp" },
    { a: "factura", say: "Escribe el cliente, con los datos que ya dio al reservar.", type: ["cli", buyer] },
    { a: "factura", say: "Escribe la identificación.", type: ["ruc", buyerId] },
    { a: "factura", say: "Escribe el subtotal.", type: ["sub", usd(subtotal)] },
    { a: "factura", say: "Escribe el total.", type: ["tot", usd(total)] },
    { a: "factura", say: "Genera el comprobante.", click: true, mark: 1 },
    { a: "factura", say: "Verifica que quedó firmado.", read: 1, mark: 2 },
    { a: "factura", say: "Abre los documentos electrónicos del ERP.", open: "sri" },
    { a: "factura", say: "Selecciona la factura recién creada.", type: ["doc", `factura-${SERIE}-${SECUENCIAL}.xml`] },
    { a: "factura", say: "La envía al SRI.", click: true, mark: 3 },
    { a: "factura", say: "Recibe la autorización.", read: 1, mark: 4 },
    { a: "inventario", say: "Descuenta del inventario el licor de los cocteles vendidos." },
    { a: "factura", say: "Cuadra la venta con la factura para el cierre de caja." },
    { a: "chat", say: "Envía la factura al cliente por WhatsApp y correo." },
  ],
});

/* ───────────── Escena 1 · datos ───────────── */
// Mesas marcadas sobre la toma (coordenadas en una imagen de 1280 × 720).
// now: "o" ocupada / "f" libre en este momento · at: "r" reservada / "f" libre a la hora pedida.
const TABLES = [
  ["V1", "Ventana", 4, 118, 165, 150, 95, "o", "r"], ["V2", "Ventana", 4, 100, 288, 165, 105, "o", "f"], ["V3", "Ventana", 6, 122, 425, 150, 90, "f", "f"],
  ["S1", "Salón", 4, 375, 88, 130, 60, "o", "r"], ["S2", "Salón", 4, 535, 88, 110, 60, "o", "r"], ["S3", "Salón", 12, 365, 195, 265, 225, "o", "r"],
  ["E1", "Escenario", 6, 415, 515, 90, 80, "f", "f"], ["E2", "Escenario", 2, 575, 458, 75, 70, "o", "r"],
  ["T1", "Terraza", 2, 775, 85, 80, 62, "o", "r"], ["T2", "Terraza", 2, 900, 85, 75, 62, "f", "r"], ["T3", "Terraza", 2, 1050, 85, 80, 62, "o", "r"],
  ["T4", "Terraza", 10, 715, 195, 240, 225, "o", "r"], ["T5", "Terraza", 4, 1055, 180, 125, 100, "o", "r"], ["T6", "Terraza", 4, 1060, 315, 125, 100, "o", "r"],
  ["B1", "Balcón", 4, 735, 448, 75, 70, "f", "f"], ["B2", "Balcón", 2, 905, 455, 75, 62, "o", "r"],
].map(([id, zone, seats, x, y, w, h, now, at]) => ({ id, zone, seats, x, y, w, h, now, at }));
const ZONE_ORDER = ["Escenario", "Ventana", "Salón", "Terraza", "Balcón"];
const STAGE = { x: 322, y: 602, w: 346, h: 104 }; // dónde tocan los artistas, sobre la toma
// Mesas libres esta noche (las mismas que conoce el servidor en infra/lambda/chat.mjs).
const FREE = [
  { id: "E1", seats: 6, where: "justo al frente del escenario" },
  { id: "V3", seats: 6, where: "a la izquierda del escenario: todavía no tiene a nadie y desde ahí se ve bien a los artistas" },
  { id: "V2", seats: 4, where: "al lado de la ventana" },
  { id: "B1", seats: 4, where: "en el balcón, con vista al jardín" },
];
// Elige la mesa que se ofrece según lo que pidió el cliente y lo que ya está reservado.
function pickTable(pref, pax, time, taken, declined = []) {
  const avail = FREE.filter((t) => !taken.includes(t.id) && !declined.includes(t.id) && t.seats >= pax);
  const by = (...ids) => ids.map((id) => avail.find((t) => t.id === id)).find(Boolean);
  const ok = `Gracias por esperar. Revisé las reservas y la cámara del salón: a las ${time}`;
  const order = pax <= 4 ? by("V2", "B1", "E1", "V3") : by("E1", "V3");
  let t, lead = ok;
  if (pref === "escenario") {
    t = by("E1");
    if (!t) { t = by("V3") || avail[0]; lead = `Revisé las reservas y la cámara: al frente del escenario ya están reservadas las mesas a las ${time}. Sin embargo,`; }
  } else if (pref === "terraza") { t = by("B1") || order; lead = `Lo lamento, la terraza ya está completa a las ${time}: las 6 mesas están reservadas. Sin embargo,`; }
  else if (pref === "salon") { t = order; lead = `Lo siento, el salón está lleno a las ${time}: hay un cumpleaños de 12 y el resto está reservado. Sin embargo,`; }
  else if (pref === "ventana") { t = by("V2", "V3"); if (!t) { t = order; lead = "Junto a la ventana ya no tenemos mesas disponibles. Sin embargo,"; } }
  else if (pref === "balcon") { t = by("B1"); if (!t) { t = order; lead = "En el balcón ya no tenemos una mesa para ese grupo. Sin embargo,"; } }
  else if (pref === "izquierda") { t = by("V3") || order; }
  else { t = order; if (declined.length) lead = "Con gusto. También"; }
  return t ? { ...t, lead } : null;
}
const BOOKED = [
  ["19:30", "Familia Jaramillo", 4, "V1"], ["19:30", "Gabriela Paredes", 10, "T4"], ["20:00", "Lucía Montalvo", 4, "S1"], ["20:00", "Esteban Cordero", 4, "T5"],
  ["20:00", "Cumpleaños Vásconez", 12, "S3"], ["20:15", "María Paz Egas", 2, "T1"], ["20:30", "Diego Salazar", 4, "T6"], ["20:30", "Carolina Baquero", 2, "E2"],
];

/* ───────────── Escena 1 · entender el mensaje ───────────── */
const WORDS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/g, (w) => WORDS[w]);

function understand(text) {
  const t = norm(text), out = {};
  let rest = t;
  const tm = t.match(/(?:a las|a la|las|tipo|como a las)\s*(\d{1,2})(?:[:.h](\d{2}))?/) || t.match(/(\d{1,2})[:h.](\d{2})/) || t.match(/(\d{1,2})\s*(?:pm|am|de la noche|de la tarde)/);
  if (tm) {
    let h = Number(tm[1]);
    const m = tm[2] ? Number(tm[2]) : /y media/.test(t) ? 30 : 0;
    if (h >= 1 && h <= 11 && !/\bam\b|de la manana/.test(t)) h += 12;
    if (h <= 23 && m <= 59) { out.time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; rest = t.replace(tm[0], " "); }
  }
  rest = rest.replace(/\b1 (mesa|reserva|mesita)\b/g, " ").replace(/\bde 1\b/g, " "); // "una mesa" y "de una" no son personas
  const pm = rest.match(/(?:para|somos|seriamos|mesa de|mesa para)\s*(\d{1,2})\b/) || rest.match(/(\d{1,2})\s*(?:personas|pers|pax|adultos|amigos)/) || rest.match(/\b(\d{1,2})\b/);
  if (pm && Number(pm[1]) >= 1 && Number(pm[1]) <= 40) out.pax = Number(pm[1]);
  const day = t.match(/\b(hoy|manana|miercoles|jueves|viernes|sabado|domingo)\b/);
  if (day) out.day = { manana: "mañana", miercoles: "el miércoles", sabado: "el sábado" }[day[1]] || (day[1] === "hoy" ? "hoy" : `el ${day[1]}`);
  const zone = t.match(/\b(terraza|balcon|ventana|salon|izquierda)\b/);
  if (zone) out.zone = zone[1];
  else if (/escenario|artista|tarima|banda|musica|show|al frente|adelante/.test(t)) out.zone = "escenario";
  out.no = /\bno\b/.test(t);
  out.yes = /\b(si|ya|dale|perfecto|listo|bueno|de 1|claro|ok|okay|hazme|reservame|reservala|separame|separala|me interesa|esa|ese|me sirve)\b/.test(t);
  return out;
}
const cleanName = (text) => text.replace(/^(a nombre de|soy|me llamo|es|de)\s+/i, "").replace(/[.!]+$/, "").trim().split(/\s+/).slice(0, 3)
  .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");

const CHECK_STEPS = ["Reservas del sistema a esa hora", "Cámara: distribución de mesas de hoy", "Cruce de reservas y mesas"];

/* ───────────── Escena 1 ───────────── */
function ReservaScene({ reservations, onBook, onMove, next }) {
  const [msgs, setMsgs] = useState([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [view, setView] = useState({ phase: "start", time: null, pax: null, offer: null, checkStep: -1 });
  const [agentRun, setAgentRun] = useState(null); // los agentes solo actúan cuando llega un mensaje
  const [customer, setCustomer] = useState(0);
  const [tab, setTab] = useState("a"); // dos chats: "a" el cliente que reserva · "b" otro cliente que cancela
  const [msgs2, setMsgs2] = useState([]);
  const [typing2, setTyping2] = useState(false);
  const [unread, setUnread] = useState(false);
  const [unread2, setUnread2] = useState(false);
  const send2Ref = useRef(null);
  const ig = tab === "b";
  // Pestaña "Llamada": dos voces grabadas (cliente y asistente) reservan una mesa; los agentes trabajan al ritmo del audio.
  const [call, setCall] = useState({ state: "idle", t: 0 }); // idle · live · done
  const audio = useRef(null), callFired = useRef({});
  const [screen, setScreen] = useState("ad"); // el cliente llega desde un anuncio en redes y pasa al chat
  const [freed, setFreed] = useState({ id: null, step: 0 }); // mesa que canceló: 1 cancelada · 2 se levantan · 3 vacía
  const ctx = useRef({ phase: "start", declined: [] });
  const timers = useRef([]);
  const endRef = useRef(null);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [msgs.length, typing, msgs2.length, typing2, tab, Math.floor(call.t / 2)]);
  const taken = reservations.map((r) => r.table);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const sync = (extra = {}) => setView((v) => ({ ...v, phase: ctx.current.phase, time: ctx.current.time, pax: ctx.current.pax, offer: ctx.current.offer || null, ...extra }));
  const say = (text) => { setTyping(false); history.current.push({ role: "assistant", content: text }); setMsgs((m) => [...m, { who: "b", text, at: hhmm() }]); };
  const bot = (text, delay = 900) => { setTyping(true); later(() => say(text), delay); };
  // Lo que pasa en el chat y en la cámara lo marca el agente al llegar a cada paso, para que todo vaya a la vez.
  const marks = useRef(null);
  const makeReservation = (name, text) => {
    const c = ctx.current, t = TABLES.find((x) => x.id === c.offer);
    const r = { id: `RS-${String(Math.floor(1000 + Math.random() * 9000))}`, date: c.day.charAt(0).toUpperCase() + c.day.slice(1), time: c.time || "20:00", name, pax: c.pax || 2, space: t.zone, table: t.id, live: true, channel: "Chat de WhatsApp" };
    c.phase = "saving"; setTyping(true); sync();
    marks.current = (m) => {
      if (m === 1) { c.res = r; onBook(r); } // el agente guardó: aparece en la cámara y en la lista
      if (m === 2) {
        c.phase = "done"; say(typeof text === "function" ? text(r) : text); sync({ checkStep: 3 });
        // Poco después, otro cliente escribe por su cuenta para cancelar: llega como notificación al chat 2.
        if (!c.cancelAsked && !ctx.current.cancelSent) later(() => { if (ctx.current.cancelAsked) return; send2Ref.current("Hola, tengo que cancelar mi reserva de hoy"); setUnread2(true); ding(); }, 2200);
      }
    };
    setAgentRun(bookRun(r));
  };
  // Antes de la primera oferta se ve a los agentes revisar el sistema y la cámara; después sale el mensaje.
  const checkThen = (pick, text) => {
    const c = ctx.current;
    c.checked = true; c.phase = "checking"; sync({ offer: null, checkStep: 0 });
    setTyping(true);
    marks.current = (m) => {
      if (m === 1 || m === 2) setView((v) => ({ ...v, checkStep: m }));
      if (m === 3) { c.offer = pick?.id || null; c.phase = pick ? "offer" : "details"; say(text); sync({ checkStep: 3 }); }
    };
    setAgentRun(checkRun(c, pick, taken));
  };

  // Después de reservar: una mesa de la terraza cancela y el asistente le escribe al cliente por su cuenta.
  // Llamada real: la persona habla por el micrófono y el agente de voz reserva con las mismas mesas y cámara de la demo.
  const [voiceOk, setVoiceOk] = useState(false);
  const [recorded, setRecorded] = useState(false); // ver la llamada grabada en vez de la real
  const voicePick = useRef(null);
  const onVoiceTool = (name, args) => {
    const pax = Number(args.personas) || 2, time = args.hora || "20:00", day = String(args.fecha || "hoy").toLowerCase();
    const pref = { Escenario: "escenario", Ventana: "ventana", "Balcón": "balcon", Terraza: "terraza", "Salón": "salon" }[args.zona];
    if (pax > 6) return { disponible: false, motivo: "Las mesas libres hoy son para máximo seis personas. El equipo de eventos le escribirá por WhatsApp." };
    if (name === "consultar_disponibilidad") {
      const pick = pickTable(pref, pax, time, taken);
      voicePick.current = pick ? { id: pick.id, pax } : null;
      setView((v) => ({ ...v, time, pax, checkStep: 0 }));
      marks.current = (m) => { if (m >= 1 && m <= 3) setView((v) => ({ ...v, checkStep: m })); };
      setAgentRun(checkRun({ pax, time, day, zone: pref }, pick, taken));
      if (!pick) return { disponible: false, motivo: "No queda una mesa libre para ese grupo a esa hora." };
      const other = /Sin embargo/.test(pick.lead);
      return { disponible: true, mesa: pick.id, ubicacion: pick.where, fecha: day, hora: time, personas: pax, ...(other ? { aviso: `${args.zona} ya está completa a esa hora: ofrezca esta mesa como alternativa.` } : {}) };
    }
    if (name === "crear_reserva") {
      const prev = voicePick.current;
      const id = prev && !taken.includes(prev.id) && pax <= (FREE.find((f) => f.id === prev.id)?.seats || 0) ? prev.id : pickTable(pref, pax, time, taken)?.id;
      const tb = TABLES.find((x) => x.id === id);
      if (!tb) return { error: "Ya no queda una mesa libre para ese grupo." };
      const r = { id: `RS-${String(Math.floor(1000 + Math.random() * 9000))}`, date: day.charAt(0).toUpperCase() + day.slice(1), time, name: args.nombre || "Cliente", pax, space: tb.zone, table: tb.id, live: true, channel: "Llamada atendida por el asistente" };
      voicePick.current = null;
      onBook(r); // queda guardada aunque la animación de los agentes se corte al colgar
      marks.current = null;
      setAgentRun(bookRun(r));
      return { reserva_id: r.id, mesa: tb.id, ubicacion: FREE.find((f) => f.id === tb.id)?.where, fecha: day, hora: time, confirmacion_whatsapp: "enviada", siguiente_paso: "Despídase confirmando la mesa, el día y la hora, y termine con: que tenga un lindo día." };
    }
    return { error: `Herramienta desconocida: ${name}` };
  };
  const voice = useVoiceAgent({ onToolCall: onVoiceTool, session: buildDemoSession });
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [voice.messages.length, voice.partial]);
  // Ambiente de restaurante de fondo durante la llamada real, bajito, para que suene a un local de verdad.
  const ambient = useRef(null);
  useEffect(() => {
    const a = ambient.current; if (!a) return;
    if (voice.status === "live") { a.volume = 0.35; a.currentTime = 0; a.play().catch(() => {}); } else a.pause();
  }, [voice.status]);
  const ringStop = useRef(null);
  useEffect(() => { if (voice.status !== "connecting") { ringStop.current?.(); ringStop.current = null; } }, [voice.status]);
  useEffect(() => () => ringStop.current?.(), []);
  const vLive = voice.status === "live", vBusy = voice.status === "connecting";
  const liveCall = voiceOk && !recorded;
  const dial = () => { audio.current?.pause(); marks.current = null; setAgentRun(null); ringStop.current?.(); ringStop.current = ringback(); voice.start(); };
  const startCall = () => {
    const a = audio.current; if (!a) return;
    callFired.current = {}; a.currentTime = 0; setCall({ state: "live", t: 0 });
    marks.current = null; setAgentRun(null);
    a.play().catch(() => {});
  };
  const endCall = () => { audio.current?.pause(); setCall((c) => ({ ...c, state: "done" })); };
  const onCallTime = () => {
    const a = audio.current, t = a.currentTime, f = callFired.current;
    setCall((c) => (c.state === "live" ? { state: "live", t } : c));
    const tb = TABLES.find((x) => x.id === (taken.includes("V2") ? "B1" : "V2"));
    const c = { pax: 4, time: "20:30", day: "hoy", zone: "ventana" };
    if (t >= CALL[4].t && !f.check) { // "Permítame un momento": revisa reservas y cámara
      f.check = true;
      setView((v) => ({ ...v, time: c.time, checkStep: 0 }));
      marks.current = (m) => { if (m >= 1 && m <= 3) setView((v) => ({ ...v, checkStep: m })); };
      setAgentRun(checkRun(c, { id: tb.id }, taken));
    }
    if (t >= CALL[6].end && !f.book) { // el cliente da el nombre: guarda la reserva
      f.book = true;
      const r = { id: `RS-${String(Math.floor(1000 + Math.random() * 9000))}`, date: "Hoy", time: c.time, name: "Andrés Molina", pax: c.pax, space: tb.zone, table: tb.id, live: true, channel: "Llamada atendida por el asistente" };
      marks.current = (m) => { if (m === 1) onBook(r); };
      setAgentRun(bookRun(r));
    }
  };

  const cancelTarget = () => {
    const r = ctx.current.res; if (!r) return null;
    const t = TABLES.find((x) => x.id === (r.pax <= 4 ? "T5" : "T4")), b = BOOKED.find((x) => x[3] === t.id);
    return { r, t, old: { time: b[0], name: b[1] } };
  };
  // Chat 2: otro cliente cancela su mesa de la terraza. Los agentes la liberan y avisan al primer cliente en su chat.
  const send2 = (text) => {
    if (typing2) return;
    if (tab === "b") setDraft("");
    setMsgs2((m) => [...m, { who: "u", text, at: hhmm() }]);
    const c = ctx.current, x = cancelTarget();
    if (!x || freed.id) { setTyping2(true); later(() => { setTyping2(false); setMsgs2((m) => [...m, { who: "b", text: "Su reserva ya está cancelada. Estamos a la orden. ¡Que tenga un lindo día!", at: hhmm() }]); }, 900); return; }
    const { r, t, old } = x;
    c.cancelAsked = true;
    c.phase = "freeing"; c.swap = t.id; sync(); setFreed({ id: t.id, step: 0 }); setTyping2(true);
    marks.current = (m) => {
      if (m >= 1 && m <= 3) setFreed({ id: t.id, step: m });
      if (m === 1) { setTyping2(false); setMsgs2((l) => [...l, { who: "b", text: `Lamentamos que no pueda acompañarnos, ${old.name.split(" ")[0]}. Veo su reserva de hoy a las ${old.time}, mesa ${t.id} de la terraza: queda cancelada sin costo. Cuando guste, con gusto le agendamos otra fecha. ¡Que tenga un lindo día!`, at: hhmm() }]); }
      if (m === 4) {
        c.phase = "swap"; say(`Buenas noticias, ${r.name.split(" ")[0]}. Se acaba de liberar la mesa ${t.id} en la terraza: esa reserva canceló y la cámara confirma que la mesa ya está vacía. ¿Desea que cambie su reserva a la terraza o prefiere mantener la mesa ${r.table}?`); sync();
        setUnread(true); ding(); later(() => { setTab("a"); setUnread(false); }, 1600);
      }
    };
    setAgentRun(cancelRun(r, t, old));
  };
  send2Ref.current = send2;
  const swapReply = (text) => {
    const c = ctx.current, r = c.res, u = understand(text), t = TABLES.find((x) => x.id === c.swap);
    history.current.push({ role: "user", content: text });
    if (u.no && !u.yes || /quedar|mantener|mantengo|misma|donde estoy/i.test(text)) { c.phase = "done"; bot(`Con gusto, mantenemos su mesa ${r.table}. ¡Que tenga un lindo día!`); return sync(); }
    if (!u.yes && !/terraza|cambi/i.test(text)) return bot(`¿Desea que cambie su reserva a la mesa ${t.id} de la terraza?`);
    c.phase = "saving"; setTyping(true); sync();
    marks.current = (m) => {
      if (m === 1) { onMove(r.id, t.id, t.zone); c.res = { ...r, table: t.id, space: t.zone }; }
      if (m === 2) { c.phase = "done"; say(`Listo, ${r.name.split(" ")[0]}. Su reserva quedó en la mesa ${t.id} de la terraza, ${c.day} a las ${r.time}, para ${r.pax} personas. La mesa ${r.table} queda liberada. ¡Que tenga un lindo día!`); sync(); }
    };
    setAgentRun(moveRun(r, t));
    return undefined;
  };

  /* ── Con el servidor desplegado responde un modelo de IA; sin él, el guion de reglas ── */
  const [ai, setAi] = useState(false);
  const history = useRef([]);
  useEffect(() => {
    fetch(`${API_BASE}/api/health`).then((r) => r.json()).then((h) => { setAi(Boolean(h.chatConfigured)); setVoiceOk(Boolean(h.voiceConfigured)); }).catch(() => {});
  }, []);
  const askAi = async (text) => {
    const c = ctx.current, turn = (c.turn = (c.turn || 0) + 1);
    history.current.push({ role: "user", content: text });
    setTyping(true);
    let d;
    try {
      const r = await fetch(`${API_BASE}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.current, ocupadas: taken }) });
      if (!r.ok) throw new Error(String(r.status));
      d = await r.json();
      // Los modelos pequeños del gateway escriben mal en español: con ellos es mejor el guion.
      if (/qwen|gpt-oss|nano/i.test(d.model || "")) throw new Error("modelo débil");
      // En la demo el local siempre atiende hoy: si el modelo dice que está cerrado, sigue el guion.
      if (/cerrad/i.test(d.reply || "")) throw new Error("respuesta fuera de la demo");
    } catch {
      if (ctx.current !== c || c.turn !== turn) return undefined;
      history.current.pop(); setAi(false); setTyping(false);
      return ruleReply(text); // el modelo no respondió: sigue con el guion
    }
    if (ctx.current !== c || c.turn !== turn) return undefined; // se reinició el chat mientras respondía
    if (d.personas) c.pax = d.personas; if (d.hora) c.time = d.hora; if (d.dia) c.day = d.dia; if (d.nombre) c.name = d.nombre;
    c.day = c.day || "hoy";
    const pick = FREE.find((t) => t.id === d.mesa && !taken.includes(t.id)) || null;
    if (c.phase === "done") return say(d.reply);
    if (d.reservar && (pick || c.offer)) {
      if (pick) c.offer = pick.id;
      return makeReservation(c.name || "Cliente", d.reply);
    }
    if (c.pax && c.time && !c.checked && (pick || /reserv|c[aá]mara|libre|disponible|lleno|complet|colapsad/i.test(d.reply))) return checkThen(pick, d.reply);
    if (pick) c.offer = pick.id;
    c.phase = c.offer ? (!c.name && /nombre/i.test(d.reply) ? "name" : "offer") : "details";
    say(d.reply);
    return sync();
  };

  /* ── Guion de reglas ── */
  const offerText = (p, pax) => `${p.lead} tenemos disponible la mesa ${p.id} ${p.where}, para ${pax} personas. ¿Desea que se la reserve?`;
  const none = () => `A las ${ctx.current.time} ya no tenemos una mesa disponible para ${ctx.current.pax} personas. Si se libera alguna le aviso por este medio, o puedo ofrecerle otro horario.`;
  const propose = (pref) => {
    const c = ctx.current, p = pickTable(pref, c.pax, c.time, taken, c.declined);
    if (!p) { c.declined = []; return bot(none()); }
    c.offer = p.id; c.phase = "offer";
    bot(p.id === view.offer && pref ? `${p.lead} la mesa disponible para ${c.pax} personas es la misma ${p.id}, ${p.where}. ¿Desea que se la reserve?` : offerText(p, c.pax), 1100);
    return sync();
  };
  const check = () => {
    const c = ctx.current, p = pickTable(c.zone, c.pax, c.time, taken, c.declined);
    checkThen(p, p ? offerText(p, c.pax) : none());
  };
  const askMissing = (greet) => {
    const c = ctx.current;
    c.phase = "details";
    if (c.pax > 12) { c.pax = null; bot("Para grupos de más de 12 personas le atiende nuestro equipo de eventos, que le escribirá por este chat. Si prefiere una mesa, ¿para cuántas personas sería?"); return sync(); }
    if (c.pax && c.time) return check();
    bot(`${greet ? `${(() => { const h = new Date().getHours(); return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"; })()}, gracias por escribir a TreeHouse Cumbayá. Con gusto le ayudo con su reserva. ` : ""}${!c.pax && !c.time ? "¿Para cuántas personas y a qué hora sería?" : !c.pax ? "¿Para cuántas personas sería?" : "¿A qué hora desea la reserva?"}`);
    return sync();
  };

  const send = (raw) => {
    const text = raw.trim();
    if (text && tab === "b") return send2(text);
    if (!text || typing) return undefined;
    setDraft("");
    setMsgs((m) => [...m, { who: "u", text, at: hhmm() }]);
    marks.current = null; setAgentRun(msgRun(text)); // si hay que revisar o reservar, ese guion lo reemplaza
    if (ctx.current.phase === "swap") return swapReply(text); // la oferta la hizo el guion: la respuesta también
    return ai ? askAi(text) : ruleReply(text);
  };
  const ruleReply = (text) => {
    const c = ctx.current, u = understand(text);
    history.current.push({ role: "user", content: text });
    if (c.phase === "start" || c.phase === "details") {
      if (u.pax) c.pax = u.pax; if (u.time) c.time = u.time; if (u.day) c.day = u.day; if (u.zone) c.zone = u.zone;
      c.day = c.day || "hoy";
      return askMissing(c.phase === "start");
    }
    if (c.phase === "offer") {
      if (u.zone) return propose(u.zone);
      if (u.no && !u.yes) { c.declined.push(c.offer); return propose(null); }
      if (u.yes) { c.phase = "name"; bot("Con gusto. ¿A nombre de quién registro la reserva?"); return sync(); }
      return bot(`¿Desea que le reserve la mesa ${c.offer}?`);
    }
    if (c.phase === "name") {
      const name = cleanName(text) || "Cliente";
      return makeReservation(name, (r) => `Perfecto, ${name.split(" ")[0]}. Su reserva está confirmada: mesa ${r.table}, ${c.day} a las ${r.time}, para ${r.pax} personas. Le enviaremos un recordatorio una hora antes. ¡Que tenga un lindo día!`);
    }
    return bot("Estamos a la orden. ¡Que tenga un lindo día!");
  };

  const clearChat = () => {
    timers.current.forEach(clearTimeout); timers.current = []; marks.current = null;
    ctx.current = { phase: "start", declined: [] }; history.current = [];
    setMsgs([]); setTyping(false); setDraft(""); setMsgs2([]); setTyping2(false); setTab("a"); setUnread(false); setUnread2(false);
    setView({ phase: "start", time: null, pax: null, offer: null, checkStep: -1 });
  };
  const reset = () => { audio.current?.pause(); voice.stop(); setCall({ state: "idle", t: 0 }); setScreen("ad"); clearChat(); setCustomer(0); onBook(null); setAgentRun(null); setFreed({ id: null, step: 0 }); };
  // Otro cliente escribe: chat nuevo, pero las reservas anteriores siguen en el sistema.
  const nextCustomer = () => { clearChat(); setCustomer((n) => n + 1); };

  const chips = tab === "b" ? (typing2 || freed.id || msgs2.length ? [] : ["Hola, tengo que cancelar mi reserva de hoy"]) : typing ? [] : {
    start: ["Hola, quiero reservar una mesa"],
    details: ["Somos 5, hoy a las 8, al frente de los artistas"],
    offer: ["Ya, perfecto, hazme la reserva", "¿Y en la terraza?"],
    swap: ["Sí, cámbieme a la terraza", "Prefiero quedarme en mi mesa"],
    name: [`A nombre de ${["Carlos", "Andrea", "Mateo", "Sofía"][customer % 4]}`],
  }[view.phase] || [];

  const atHour = view.checkStep >= 3; // ya se cruzó con las reservas de la hora pedida
  const zones = ZONE_ORDER.map((z) => {
    const all = TABLES.filter((t) => t.zone === z);
    const free = all.filter((t) => (atHour ? (t.at === "f" || (freed.id === t.id && freed.step >= 3)) && !taken.includes(t.id) : t.now === "f")).length;
    return { z, total: all.length, free };
  });
  const rows = useMemo(() => {
    const list = BOOKED.map(([time, name, pax, table]) => ({ time, name, pax, table, gone: freed.id === table && freed.step >= 1 }));
    reservations.forEach((r) => list.push({ time: r.time, name: r.name, pax: r.pax, table: r.table, fresh: true }));
    return list.sort((a, b) => a.time.localeCompare(b.time));
  }, [reservations, freed]);

  // La misma toma se ve en la tarjeta de abajo y dentro de la pantalla del agente, cuando entra a "Cámaras".
  const salonCam = (
            <CameraVideo src={ASSET("mesas.mp4")} poster={ASSET("mesas.jpg")} drift={[-1.33, -2.78]} label="CAM 01 · SALÓN · CENITAL" scanning={view.phase === "checking" && view.checkStep === 1}>
              {/* Terraza resaltada como zona */}
              <div className="absolute rounded-[5px] border-2 border-[#F2C9A8] bg-[#F2C9A8]/15" style={{ left: `${(695 / 1280) * 100}%`, top: `${(58 / 720) * 100}%`, width: `${(515 / 1280) * 100}%`, height: `${(372 / 720) * 100}%` }}>
                <span className="absolute bottom-0 right-0 rounded-tl-[4px] bg-[#F2C9A8] px-1.5 text-[9.5px] font-bold leading-[15px] tracking-[0.12em] text-[#0D1711]">TERRAZA</span>
              </div>
              {/* Escenario visto desde arriba, con la banda tocando (dibujado sobre la toma) */}
              <div className="absolute" style={{ left: `${(STAGE.x / 1280) * 100}%`, top: `${(STAGE.y / 720) * 100}%`, width: `${(STAGE.w / 1280) * 100}%`, height: `${(STAGE.h / 720) * 100}%` }}>
                <span className="absolute -top-[15px] left-0 z-10 whitespace-nowrap bg-[#F2C9A8] px-1 text-[9px] font-semibold leading-[14px] text-[#0D1711]">Escenario · banda en vivo</span>
                <svg viewBox="0 0 346 104" preserveAspectRatio="none" className="h-full w-full" style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,.6))" }} aria-hidden="true">
                  <defs>
                    <radialGradient id="st-l1"><stop offset="0" stopColor="#FFD9A0" stopOpacity=".75" /><stop offset="1" stopColor="#FFD9A0" stopOpacity="0" /></radialGradient>
                    <radialGradient id="st-l2"><stop offset="0" stopColor="#FF9E7A" stopOpacity=".6" /><stop offset="1" stopColor="#FF9E7A" stopOpacity="0" /></radialGradient>
                    <pattern id="st-wood" width="346" height="13" patternUnits="userSpaceOnUse"><rect width="346" height="13" fill="#3B2416" /><rect y="12" width="346" height="1" fill="#24150D" /></pattern>
                  </defs>
                  <rect x="1" y="1" width="344" height="102" rx="5" fill="url(#st-wood)" stroke="#F2C9A8" strokeWidth="1.5" />
                  <g className="demo-lights"><ellipse cx="86" cy="52" rx="80" ry="46" fill="url(#st-l1)" /><ellipse cx="262" cy="52" rx="80" ry="46" fill="url(#st-l2)" /><ellipse cx="174" cy="58" rx="60" ry="40" fill="url(#st-l1)" /></g>
                  {/* parlantes al frente */}
                  <rect x="10" y="8" width="26" height="15" rx="2" fill="#0E0E10" stroke="#3A3A3E" /><rect x="310" y="8" width="26" height="15" rx="2" fill="#0E0E10" stroke="#3A3A3E" />
                  {/* guitarrista */}
                  <g className="demo-sway"><ellipse cx="70" cy="56" rx="17" ry="10" fill="#1E2A38" /><circle cx="70" cy="56" r="7.5" fill="#2A1B12" /><g transform="rotate(-24 70 44)"><ellipse cx="62" cy="42" rx="9" ry="6.5" fill="#B5652C" stroke="#5C2F12" /><rect x="70" y="40.5" width="26" height="3" rx="1" fill="#5C2F12" /></g></g>
                  {/* cantante con micrófono */}
                  <g className="demo-sway" style={{ animationDelay: ".2s" }}><ellipse cx="150" cy="42" rx="16" ry="10" fill="#7A2E2E" /><circle cx="150" cy="42" r="7.5" fill="#1A1210" /><line x1="150" y1="30" x2="150" y2="18" stroke="#B9B9BE" strokeWidth="1.6" /><circle cx="150" cy="17" r="3" fill="#D8D8DC" /></g>
                  {/* batería */}
                  <g><circle cx="205" cy="62" r="13" fill="#8A1F1F" stroke="#E8E2D6" strokeWidth="2" /><circle cx="186" cy="48" r="7.5" fill="#E8E2D6" stroke="#8C8478" /><circle cx="223" cy="46" r="7.5" fill="#E8E2D6" stroke="#8C8478" /><circle cx="180" cy="70" r="9" fill="#C9A64A" opacity=".9" className="demo-hit" /><circle cx="231" cy="68" r="10" fill="#C9A64A" opacity=".9" className="demo-hit" style={{ animationDelay: ".3s" }} /><ellipse cx="205" cy="84" rx="15" ry="8" fill="#22262B" /><circle cx="205" cy="84" r="7" fill="#3B2A1E" /></g>
                  {/* teclado */}
                  <g className="demo-sway" style={{ animationDelay: ".35s" }}><rect x="262" y="34" width="50" height="13" rx="1.5" fill="#F3F0E8" stroke="#18181A" /><g fill="#18181A">{[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <rect key={k} x={266 + k * 5.6} y="34" width="2.6" height="7.5" />)}</g><ellipse cx="287" cy="62" rx="16" ry="9.5" fill="#2F3B2F" /><circle cx="287" cy="62" r="7.5" fill="#3A2416" /></g>
                </svg>
              </div>
              {TABLES.map((t) => {
                const mine = reservations.find((r) => r.table === t.id), offered = !mine && (view.phase === "offer" || view.phase === "name") && view.offer === t.id && atHour;
                const fr = freed.id === t.id ? freed.step : 0, leaving = fr === 2 && !mine; // la mesa que canceló
                const free = fr >= 3 ? !mine : atHour ? t.at === "f" && !mine : t.now === "f";
                const color = mine ? "#FFFFFF" : leaving ? "#F2C14E" : free ? "#8FE0A0" : "#E0A98C";
                return (
                  <div key={t.id} className={`absolute rounded-[3px] transition-all duration-500 ${offered || leaving || (fr >= 3 && !mine && view.phase === "swap") ? "demo-pulse" : ""}`}
                    style={{ left: `${(t.x / 1280) * 100}%`, top: `${(t.y / 720) * 100}%`, width: `${(t.w / 1280) * 100}%`, height: `${(t.h / 720) * 100}%`, border: `${mine || offered ? 2.5 : 1.5}px ${free || mine ? "solid" : "dashed"} ${color}`, background: mine ? "rgba(255,255,255,.22)" : leaving ? "rgba(242,193,78,.25)" : offered || (fr >= 3 && !mine) ? "rgba(143,224,160,.22)" : "transparent", opacity: atHour && !free && !mine ? 0.55 : 1 }}>
                    <span className="absolute -top-[15px] left-0 whitespace-nowrap px-1 text-[9px] font-semibold leading-[14px]" style={{ background: color, color: "#0D1711" }}>
                      {t.id} · {mine ? `${mine.name.split(" ")[0]} ${mine.time}` : leaving ? "se levantan" : fr >= 3 ? "se liberó" : `${t.seats} p`}
                    </span>
                  </div>
                );
              })}
            </CameraVideo>
  );

  return (
    <div className="grid gap-4 xl:h-full xl:min-h-0 xl:grid-cols-[300px_minmax(0,1fr)_minmax(0,1.3fr)]">
      {/* Teléfono */}
      <div className="mx-auto flex w-full max-w-[380px] flex-col xl:min-h-0">
        <div role="tablist" aria-label="Canales" className="mb-2 grid shrink-0 grid-cols-3 gap-px overflow-hidden rounded-md border border-[#E4E4E0] bg-[#E4E4E0] text-[11px]">
          {[["a", "WhatsApp", "Reserva"], ["b", "Instagram", "Cancela"], ["c", "Llamada", "Reserva por voz"]].map(([id, n, l]) => (
            <button key={id} role="tab" aria-selected={tab === id} disabled={id === "b" && !ctx.current.res} onClick={() => { setTab(id); if (id === "a") setUnread(false); if (id === "b") setUnread2(false); }}
              className={`relative px-2 py-1.5 text-left leading-tight transition-colors disabled:text-[#B4B0A4] ${tab === id ? "bg-[#13241A] text-white" : "bg-white text-[#13241A]"}`}>
              <b className="block font-semibold">{n}</b>{l}
              {((id === "a" && unread && tab !== "a") || (id === "b" && unread2 && tab !== "b")) && <span className="absolute right-1.5 top-1.5 flex h-[18px] min-w-[18px] animate-pulse items-center justify-center rounded-full bg-[#E0553D] px-1 text-[10.5px] font-semibold text-white">1</span>}
            </button>
          ))}
        </div>
        <div className={`flex h-[600px] flex-col xl:h-auto xl:min-h-0 xl:flex-1 overflow-hidden rounded-[28px] border-[6px] border-[#13241A] ${tab === "b" ? "bg-white" : tab === "c" ? "bg-[#13241A]" : "bg-[#F4F1EC]"} shadow-[0_18px_40px_rgba(19,36,26,0.18)]`}>
          <audio ref={ambient} src={ASSET("ambiente.mp3")} preload="auto" loop />
          <audio ref={audio} src={ASSET("llamada.mp3")} preload="auto" onTimeUpdate={onCallTime} onEnded={endCall} />
          {tab === "c" && liveCall ? (
            <div className="flex min-h-0 flex-1 flex-col text-white">
              <div className="shrink-0 px-4 pb-3 pt-5 text-center">
                <div aria-live="polite" className="text-[11px] uppercase tracking-[0.14em] text-[#A9B4AD]">{vBusy ? "Llamando…" : vLive ? (voice.agentSpeaking ? "En curso · habla el asistente" : "En curso · le escucha") : voice.messages.length ? "Llamada finalizada" : "Llamada real"}</div>
                <div className="th-display mt-1 text-[22px] leading-tight">TreeHouse Cumbayá</div>
                <div className="mt-0.5 text-[11.5px] text-[#A9B4AD]">Contesta el asistente de voz, sin una persona</div>
                <div className="mt-3 flex h-7 items-end justify-center gap-[3px]" aria-hidden="true">
                  {Array.from({ length: 22 }, (_, i) => {
                    const on = vLive && (voice.agentSpeaking || voice.partial);
                    return <i key={i} className={`w-[3px] rounded-full ${on ? "demo-wave" : ""}`} style={{ height: on ? "100%" : "12%", background: on && !voice.agentSpeaking ? "#F2C9A8" : "#8FE0A0", animationDelay: `${(i % 7) * 0.09}s` }} />;
                  })}
                </div>
              </div>
              <ol className="th-scroll flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto bg-[#0D1711] px-3 py-3">
                {!voice.messages.length && !voice.partial && <li className="m-auto max-w-[230px] text-center text-[12px] leading-snug text-[#A9B4AD]">Llame y hable por el micrófono. Por ejemplo: <span className="text-white">"Quiero una mesa para cuatro hoy a las ocho y media, junto a la ventana"</span>. El asistente revisa la cámara y le reserva.</li>}
                {voice.messages.filter((m) => m.who !== "s").map((m, i) => (
                  <li key={i} className={`flex ${m.who === "c" ? "justify-end" : "justify-start"}`}>
                    <div className={`msg max-w-[86%] rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug ${m.who === "c" ? "bg-[#F2C9A8] text-[#0D1711]" : "bg-[#20372A] text-white"}`}>
                      <span className="block text-[9.5px] font-semibold uppercase tracking-[0.1em] opacity-70">{m.who === "c" ? "Usted" : "Asistente"}</span>{m.text}
                    </div>
                  </li>
                ))}
                {voice.partial && <li className="flex justify-end"><div className="max-w-[86%] rounded-lg border border-dashed border-[#F2C9A8]/60 px-2.5 py-1.5 text-[12.5px] leading-snug text-[#F2C9A8]">{voice.partial}</div></li>}
                <li ref={endRef} aria-hidden="true" />
              </ol>
              <div className="shrink-0 bg-[#0D1711] px-3 pb-3 pt-1">
                {voice.error && <p role="alert" className="mb-2 rounded bg-[#3A2018] px-2.5 py-1.5 text-[11.5px] leading-snug text-[#F2C9A8]">{voice.error}</p>}
                {vLive || vBusy
                  ? <button onClick={voice.stop} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C8452F] px-3 py-2.5 text-[13px] font-medium text-white"><PhoneOff size={15} /> Colgar</button>
                  : <button onClick={dial} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2F9E55] px-3 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#278748]"><Mic size={15} /> {voice.messages.length ? "Llamar de nuevo" : "Llamar y hablar"}</button>}
                {!vLive && !vBusy && <button onClick={() => setRecorded(true)} className="mt-2 w-full text-center text-[11.5px] text-[#A9B4AD] underline-offset-2 hover:underline">Oír una llamada grabada</button>}
              </div>
            </div>
          ) : tab === "c" ? (
            <div className="flex min-h-0 flex-1 flex-col text-white">
              <div className="shrink-0 px-4 pb-3 pt-5 text-center">
                <div className="text-[11px] uppercase tracking-[0.14em] text-[#A9B4AD]">{call.state === "idle" ? "Llamada entrante" : call.state === "live" ? `En curso · ${hhmmss(call.t)}` : "Llamada finalizada"}</div>
                <div className="th-display mt-1 text-[22px] leading-tight">+593 99 ••• 4127</div>
                <div className="mt-0.5 text-[11.5px] text-[#A9B4AD]">Contesta el asistente de voz, sin una persona</div>
                <div className="mt-3 flex h-7 items-end justify-center gap-[3px]" aria-hidden="true">
                  {Array.from({ length: 22 }, (_, i) => {
                    const line = CALL.find((l) => call.t >= l.t && call.t <= l.end), on = call.state === "live" && line;
                    return <i key={i} className={`w-[3px] rounded-full ${on ? "demo-wave" : ""}`} style={{ height: on ? "100%" : "12%", background: on && line.who === "c" ? "#F2C9A8" : "#8FE0A0", animationDelay: `${(i % 7) * 0.09}s` }} />;
                  })}
                </div>
              </div>
              <ol className="th-scroll flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto bg-[#0D1711] px-3 py-3">
                {call.state === "idle" && <li className="m-auto max-w-[220px] text-center text-[12px] leading-snug text-[#A9B4AD]">Un cliente llama para reservar. Al contestar se oye la conversación y se ve cómo trabajan los agentes.</li>}
                {call.state !== "idle" && CALL.filter((l) => call.state === "done" || call.t >= l.t).map((l, i) => (
                  <li key={i} className={`flex ${l.who === "c" ? "justify-end" : "justify-start"}`}>
                    <div className={`msg max-w-[86%] rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug ${l.who === "c" ? "bg-[#F2C9A8] text-[#0D1711]" : "bg-[#20372A] text-white"}`}>
                      <span className="block text-[9.5px] font-semibold uppercase tracking-[0.1em] opacity-70">{l.who === "c" ? "Cliente" : "Asistente"}</span>{l.text}
                    </div>
                  </li>
                ))}
                <li ref={endRef} aria-hidden="true" />
              </ol>
              <div className="shrink-0 bg-[#0D1711] px-3 pb-3 pt-1">
                {call.state === "live"
                  ? <button onClick={endCall} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C8452F] px-3 py-2.5 text-[13px] font-medium text-white"><PhoneOff size={15} /> Colgar</button>
                  : <button onClick={startCall} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2F9E55] px-3 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#278748]"><Phone size={15} /> {call.state === "done" ? "Repetir la llamada" : "Contestar con el asistente"}</button>}
                {voiceOk && call.state !== "live" && <button onClick={() => setRecorded(false)} className="mt-2 w-full text-center text-[11.5px] text-[#A9B4AD] underline-offset-2 hover:underline">Volver a la llamada real</button>}
              </div>
            </div>
          ) : screen === "ad" ? (
            <div className="flex min-h-0 flex-1 flex-col bg-white">
              <div className="flex shrink-0 items-center justify-between border-b border-[#EEEEEA] px-3 py-2 text-[13px] font-semibold text-[#13241A]"><span>Instagram</span><span className="flex gap-3 text-[#13241A]"><Heart size={17} strokeWidth={1.7} /><Send size={17} strokeWidth={1.7} /></span></div>
              <div className="flex shrink-0 items-center gap-2 px-3 py-2">
                <span className="th-display flex h-8 w-8 items-center justify-center rounded-full bg-[#13241A] text-[11px] text-white">TH</span>
                <span className="leading-tight"><span className="block text-[12.5px] font-semibold text-[#13241A]">treehouse.cumbaya</span><span className="block text-[11px] text-[#6C7067]">Publicidad</span></span>
              </div>
              <div className="relative min-h-0 flex-1 overflow-hidden bg-[#0D1711]">
                <img src={ASSET("anuncio.webp")} alt="Anuncio de Tree House: Esta Navidad nos reunimos en Tree House. Menú de tres tiempos, vino y espumante. 24 de diciembre, almuerzo o cena. Reserva tu mesa." className="h-full w-full object-cover" />
              </div>
              <button onClick={() => { setScreen("chat"); send("Hola, vi su anuncio en Instagram y quiero reservar una mesa"); }} className="flex shrink-0 items-center justify-between bg-[#13241A] px-3 py-2.5 text-left text-[13px] font-medium text-white transition-colors hover:bg-[#20372A]">
                <span className="flex items-center gap-2"><MessageCircle size={15} /> Reservar por WhatsApp</span><ArrowRight size={15} />
              </button>
              <div className="shrink-0 px-3 py-2">
                <div className="flex items-center justify-between text-[#13241A]"><span className="flex gap-3"><Heart size={19} strokeWidth={1.7} /><MessageCircle size={19} strokeWidth={1.7} /><Send size={19} strokeWidth={1.7} /></span><Bookmark size={19} strokeWidth={1.7} /></div>
                <p className="mt-1.5 text-[12px] leading-snug text-[#13241A]"><b className="font-semibold">treehouse.cumbaya</b> Esta Navidad nos reunimos en Tree House. Reserva tu mesa por WhatsApp.</p>
              </div>
            </div>
          ) : (<>
          <div className={`flex items-center gap-3 px-4 ${ig ? "border-b border-[#EEEEEA] bg-white py-2.5 text-[#13241A]" : "bg-[#13241A] py-3 text-white"}`}>
            <span className={`th-display flex h-9 w-9 items-center justify-center rounded-full text-[13px] ${ig ? "bg-[#13241A] text-white" : "bg-white text-[#13241A]"}`}>TH</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[14px] font-semibold">{ig ? "treehouse.cumbaya" : "TreeHouse Cumbayá"}</span>
              <span className={`block text-[11.5px] ${ig ? "text-[#6C7067]" : "text-[#A9B4AD]"}`}>{(tab === "b" ? typing2 : typing) ? "escribiendo…" : ai ? `${ig ? "Activo ahora" : "en línea"} · asistente con IA` : `${ig ? "Activo ahora" : "en línea"} · asistente de reservas`}</span>
            </span>
            <button onClick={reset} aria-label="Reiniciar el chat" title="Reiniciar el chat" className={`rounded p-1.5 ${ig ? "text-[#6C7067] hover:text-[#13241A]" : "text-[#A9B4AD] hover:text-white"}`}><RotateCcw size={16} /></button>
          </div>
          <ol className="th-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-3">
            <li className={`mx-auto px-2.5 py-1 text-center text-[10.5px] ${ig ? "text-[#8A8D85]" : "rounded bg-white/80 text-[#6C7067]"}`}>{tab === "b" ? "Mensaje directo de Instagram: el sistema reconoce a la clienta por su cuenta" : `Chat de demostración, con el formato de WhatsApp${customer > 0 ? ` · cliente ${customer + 1}` : ""}`}</li>
            {(tab === "b" ? msgs2 : msgs).map((m, i) => (
              <li key={i} className={`flex ${m.who === "u" ? "justify-end" : "justify-start"}`}>
                <div title={m.at} className={`msg max-w-[84%] px-3 py-2 text-[13.5px] leading-snug ${ig ? `rounded-[18px] ${m.who === "u" ? "rounded-br-[5px] bg-[#3797F0] text-white" : "rounded-bl-[5px] bg-[#EFEFEF] text-[#13241A]"}` : `rounded-lg shadow-sm ${m.who === "u" ? "rounded-tr-sm bg-[#DDEEDD] text-[#13241A]" : "rounded-tl-sm bg-white text-[#13241A]"}`}`}>
                  {m.text}
                  {!ig && <span className="ml-2 inline-flex translate-y-0.5 items-center gap-0.5 text-[10px] text-[#8A8D83]">{m.at}{m.who === "u" && <CheckCheck size={12} className="text-[#4F8FB0]" />}</span>}
                </div>
              </li>
            ))}
            {(tab === "b" ? typing2 : typing) && <li className="flex justify-start"><div className={`flex gap-1 px-3 py-3 ${ig ? "rounded-[18px] rounded-bl-[5px] bg-[#EFEFEF]" : "rounded-lg rounded-tl-sm bg-white shadow-sm"}`}>{[0, 1, 2].map((d) => <i key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8A8D83]" style={{ animationDelay: `${d * 0.15}s` }} />)}</div></li>}
            <li ref={endRef} aria-hidden="true" />
          </ol>
          {chips.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-3 pb-2">
              {chips.map((c) => <button key={c} onClick={() => send(c)} className="rounded-full border border-[#13241A] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#13241A] transition-colors hover:bg-[#13241A] hover:text-white">{c}</button>)}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); send(draft); }} className={`flex items-center gap-2 px-3 pb-3 ${ig ? "bg-white" : "bg-[#F4F1EC]"}`}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={ig ? "Enviar mensaje…" : "Escribe un mensaje"} aria-label="Mensaje"
              className="min-w-0 flex-1 rounded-full border border-[#DBDBDB] bg-white px-4 py-2.5 text-[13.5px] outline-none focus:border-[#13241A]" />
            <button type="submit" aria-label="Enviar" disabled={!draft.trim() || (tab === "b" ? typing2 : typing)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#13241A] text-white transition-colors hover:bg-[#20372A] disabled:bg-[#C9CCC6]"><Send size={16} /></button>
          </form>
          </>)}
        </div>
        <p className="mt-2 shrink-0 text-center text-[11.5px] text-[#6C7067]">{tab === "c" ? (liveCall ? "Llamada real: usted habla por el micrófono y el asistente reserva." : "Llamada grabada con voces sintéticas.") : screen === "ad" ? "Anuncio de ejemplo: al tocarlo, el cliente pasa al chat." : ai ? "Responde un modelo de IA: escribe lo que quieras." : "Respuestas guiadas: el modelo de IA no está conectado."}</p>
      </div>

      {/* Lo que hacen los agentes */}
      <AgentDesk fill run={agentRun} views={{ cam: salonCam }} onMark={(m) => marks.current?.(m)} idle="En espera. Los agentes empiezan a trabajar cuando el cliente envía un mensaje." />

      {/* Cámara y sistema de reservas */}
      <div className="flex min-w-0 flex-col gap-4 xl:h-full xl:min-h-0">
        <section className="shrink-0 rounded-lg border border-[#E4E4E0] bg-white p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="th-display text-[17px] leading-none text-[#13241A]">Cámara del salón</h2>
            <ul className="flex gap-3 text-[11px] text-[#565A52]">
              {(atHour ? [["#E0A98C", "Reservada"], ["#8FE0A0", view.time ? `Libre a las ${view.time}` : "Libre esta noche"]] : [["#E0A98C", "Ocupada"], ["#8FE0A0", "Libre ahora"]]).map(([c, l]) => (
                <li key={l} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm border-2" style={{ borderColor: c }} />{l}</li>
              ))}
            </ul>
          </div>
          {salonCam}
          <ul className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
            {zones.map(({ z, free }) => (
              <li key={z} className={`rounded-full border px-2 py-0.5 ${free ? "border-[#BFE0C6] bg-[#EEF6EF] text-[#2F6B42]" : "border-[#EBD3C5] bg-[#FBF3EE] text-[#9C5F43]"}`}>{z}: <b className="font-semibold">{free ? `${free} libre${free > 1 ? "s" : ""}` : "llena"}</b></li>
            ))}
          </ul>
        </section>

        <section className="flex min-h-[200px] flex-col rounded-lg border border-[#E4E4E0] bg-white p-3 xl:min-h-0 xl:flex-1">
          <div className="flex shrink-0 items-center justify-between gap-3">
            <h2 className="th-display text-[17px] leading-none text-[#13241A]">Reservas en el sistema</h2>
            {reservations.length > 0 && <button onClick={next} className="flex items-center gap-1.5 rounded-[3px] bg-[#13241A] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#20372A]">Siguiente: barra <ArrowRight size={13} /></button>}
          </div>
          <div className="th-scroll mt-2 min-h-0 flex-1 overflow-y-auto">
            <table className="w-full text-[12px]">
              <tbody>
                {[...rows].sort((a, b) => Number(Boolean(b.fresh || b.gone)) - Number(Boolean(a.fresh || a.gone))).map((r) => (
                  <tr key={`${r.time}${r.table}${r.name}`} className={`border-t border-[#EEEEEA] first:border-0 ${r.fresh ? "bg-[#EEF6EF]" : ""} ${r.gone ? "text-[#A9A69C] line-through" : ""}`}>
                    <td className="w-[46px] py-1.5 pl-2 font-semibold text-[#13241A]">{r.time}</td>
                    <td className="py-1.5">{r.name}{r.gone && <span className="ml-1.5 inline-block rounded-[3px] bg-[#FBF3EE] px-1.5 py-0.5 text-[10px] font-medium text-[#9C5F43] no-underline">Canceló</span>}{r.fresh && <span className="ml-1.5 inline-flex items-center gap-1 rounded-[3px] bg-[#13241A] px-1.5 py-0.5 text-[10px] font-medium text-white"><MessageCircle size={9} /> Nueva</span>}</td>
                    <td className="w-[50px] py-1.5 text-right text-[#6A6F6A]">{r.pax} p.</td>
                    <td className="w-[40px] py-1.5 pr-2 text-right text-[#6A6F6A]">{r.table}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}


/* ───────────── Escena 2 · barra ───────────── */
const BOTTLE_ML = 750;
// Posiciones de cada botella sobre la toma (centro x en una imagen de 960 × 600; fila 0 arriba, 1 abajo).
const PRODUCTS = {
  gin: { name: "Gin", row: 0, xs: [290, 375, 455], par: 1500, cost: 22 },
  tequila: { name: "Tequila blanco", row: 0, xs: [540, 620, 705], par: 1500, cost: 28 },
  bitter: { name: "Bitter rojo", row: 0, xs: [790], par: 500, cost: 24 },
  vodka: { name: "Vodka", row: 0, xs: [945, 1030, 1115, 1185], par: 1500, cost: 16 },
  ron: { name: "Ron añejo", row: 1, xs: [80, 160, 245, 325, 405], par: 2250, cost: 18 },
  whisky: { name: "Whisky", row: 1, xs: [490, 570, 655, 745], par: 1500, cost: 32 },
  triple: { name: "Triple sec", row: 1, xs: [880, 960, 1065, 1155], par: 1500, cost: 14 },
};
const INITIAL_STOCK = { gin: [100, 100, 55], tequila: [100, 80, 35], bitter: [70], vodka: [100, 100, 100, 45], ron: [100, 100, 100, 100, 60], whisky: [100, 100, 90, 40], triple: [100, 100, 75, 30] };
const BATCHES = [
  { id: "margarita", name: "Margarita", n: 20, price: 11, uses: { tequila: 1000, triple: 500 } },
  { id: "mojito", name: "Mojito", n: 20, price: 11, uses: { ron: 1000 } },
  { id: "gintonic", name: "Gin tonic", n: 20, price: 11, uses: { gin: 1000 } },
  { id: "mule", name: "Apple mule", n: 20, price: 14, uses: { vodka: 1000 } },
];
const POURS = [["gin", 50, "Gin tonic"], ["ron", 50, "Mojito"], ["tequila", 50, "Margarita"], ["whisky", 45, "Old fashion"], ["bitter", 30, "Negroni"]];
const totalMl = (levels) => levels.reduce((s, l) => s + l, 0) * (BOTTLE_ML / 100);
// Descuenta mililitros empezando por la botella abierta (la de menor nivel con contenido).
function consume(stock, uses) {
  const next = { ...stock };
  Object.entries(uses).forEach(([k, amount]) => {
    const levels = [...next[k]];
    let left = (amount / BOTTLE_ML) * 100;
    for (let i = levels.length - 1; i >= 0 && left > 0.01; i--) { const take = Math.min(levels[i], left); levels[i] -= take; left -= take; }
    next[k] = levels;
  });
  return next;
}
const costOf = (uses) => Object.entries(uses).reduce((s, [k, amount]) => s + (amount / BOTTLE_ML) * PRODUCTS[k].cost, 0);

function BarScene({ stock, setStock, log, addLog, next }) {
  const [pouring, setPouring] = useState(null);
  const [camTab, setCamTab] = useState("estante");
  const [poured, setPoured] = useState(0); // avance del vertido que mide la cámara, de 0 a 1
  const pourTimer = useRef(null);
  useEffect(() => () => clearInterval(pourTimer.current), []);
  const [agentRun, setAgentRun] = useState(null); // actúa cuando la cámara ve servir o preparar algo
  // El inventario se descuenta cuando el agente registra la salida en el ERP, no antes.
  const marks = useRef(null), busy = useRef(false);
  const start = (run, apply) => {
    busy.current = true;
    marks.current = (m) => { if (m === 1) apply(); if (m === "done") busy.current = false; };
    setAgentRun(run);
  };
  useEffect(() => {
    let i = 0;
    const tick = () => {
      if (busy.current) return; // el agente sigue con el registro anterior
      const [k, amount, drink] = POURS[i++ % POURS.length];
      start(pourRun(k, amount, drink), () => {
        setStock((s) => (totalMl(s[k]) > 300 ? consume(s, { [k]: amount }) : s));
        addLog({ text: `${drink} servido`, detail: `−${amount} ml de ${PRODUCTS[k].name.toLowerCase()}` });
      });
    };
    // La primera detección llega enseguida, para que la escena no arranque vacía.
    const first = setTimeout(tick, 900), t = setInterval(tick, 6000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  const make = (b) => {
    if (pouring) return;
    setPouring(b.id); setPoured(0);
    clearInterval(pourTimer.current);
    const t0 = Date.now();
    pourTimer.current = setInterval(() => { const p = Math.min(1, (Date.now() - t0 - 700) / 2400); setPoured(Math.max(0, p)); if (p >= 1) clearInterval(pourTimer.current); }, 90);
    const after = consume(stock, b.uses), cost = costOf(b.uses);
    start(batchRun(b, cost, Object.keys(b.uses).filter((k) => totalMl(after[k]) < PRODUCTS[k].par)), () => {
      setStock((s) => consume(s, b.uses));
      addLog({ text: `Batch de ${b.name} × ${b.n}`, detail: `${Object.entries(b.uses).map(([k, a]) => `${ml(a)} de ${PRODUCTS[k].name.toLowerCase()}`).join(" + ")} · costo de licor ${usd(cost)} (${usd(cost / b.n)} por coctel)`, big: true });
      setPouring(null);
    });
  };
  const bottles = Object.values(stock).reduce((n, l) => n + l.filter((x) => x > 0.5).length, 0);
  const low = Object.keys(PRODUCTS).filter((k) => totalMl(stock[k]) < PRODUCTS[k].par);
  const value = Object.keys(PRODUCTS).reduce((s, k) => s + (totalMl(stock[k]) / BOTTLE_ML) * PRODUCTS[k].cost, 0);

  const barCam = (
            <CameraVideo src={ASSET("barra.mp4")} poster={ASSET("barra.jpg")} drift={[-25.5, 3.4]} label="CAM 05 · BARRA · ESTANTE DE LICORES" scanning={Boolean(pouring)}>
              {Object.entries(PRODUCTS).flatMap(([k, p]) => p.xs.map((cx, i) => {
                const level = stock[k][i], empty = level < 0.5, lowB = level < 40;
                const color = empty ? "#E0553D" : lowB ? "#E8C36A" : "#8FE0A0";
                const top = p.row === 0 ? 38 : 400, h = p.row === 0 ? 254 : 200;
                return (
                  <div key={`${k}${i}`} className="absolute" style={{ left: `${((cx - 38) / 960) * 100}%`, top: `${(top / 600) * 100}%`, width: `${(76 / 960) * 100}%`, height: `${(h / 600) * 100}%`, border: `1.5px solid ${color}`, borderRadius: 3 }}>
                    <span className="absolute -top-[14px] left-0 whitespace-nowrap px-1 text-[8.5px] font-semibold leading-[13px]" style={{ background: color, color: "#0D1711" }}>{i === 0 && `${p.name.split(" ")[0]} `}{empty ? "0%" : `${Math.round(level)}%`}</span>
                    <span className="absolute inset-x-0 bottom-0 transition-[height] duration-700" style={{ height: `${level}%`, background: `${color}33` }} />
                  </div>
                );
              }))}
            </CameraVideo>
  );

  // Estación de batches: el personal mide el licor y la cámara cuenta cuánto entra al recipiente.
  const batch = BATCHES.find((b) => b.id === pouring);
  const batchCamEl = (hud) => (
    <CameraVideo src={ASSET("batch.mp4")} poster={ASSET("batch.jpg")} drift={[0, 0]} label="CAM 06 · BARRA · ESTACIÓN DE BATCHES" scanning={Boolean(batch)}>
      <div className="absolute rounded-[3px]" style={{ left: "34.5%", top: "34%", width: "16.5%", height: "49%", border: "1.5px solid #8FE0A0" }}>
        <span className="absolute -top-[15px] left-0 whitespace-nowrap bg-[#8FE0A0] px-1 text-[9px] font-semibold leading-[14px] text-[#0D1711]">Recipiente del batch</span>
        {batch && <span className="absolute inset-x-0 bottom-0 bg-[#8FE0A0]/25 transition-[height] duration-200" style={{ height: `${20 + poured * 60}%` }} />}
      </div>
      {hud && <div className="absolute bottom-[5%] right-[2.5%] w-[42%] rounded-[4px] bg-[#0D1711]/80 px-2.5 py-2 text-white backdrop-blur-sm">
        {batch ? (
          <>
            <div className="text-[10.5px] font-semibold tracking-[0.04em]">Batch de {batch.name} · evento de {batch.n} personas</div>
            {Object.entries(batch.uses).map(([k, a]) => {
              const now = Math.round((a * poured) / 50) * 50;
              return (
                <div key={k} className="mt-1.5">
                  <div className="flex justify-between text-[10px]"><span>{PRODUCTS[k].name}</span><span className="font-semibold tabular-nums">{ml(now)} de {ml(a)}</span></div>
                  <div className="mt-0.5 h-1 rounded bg-white/20"><div className="h-1 rounded bg-[#8FE0A0]" style={{ width: `${(now / a) * 100}%` }} /></div>
                </div>
              );
            })}
            <div className="mt-1.5 flex justify-between border-t border-white/20 pt-1 text-[10px]"><span>Licor usado</span><span className="font-semibold tabular-nums">{ml(Object.values(batch.uses).reduce((x, a) => x + Math.round((a * poured) / 50) * 50, 0))} · {Math.round(poured * batch.n)} de {batch.n} cocteles</span></div>
          </>
        ) : <div className="text-[10.5px]">Sin batch en preparación. Elija uno abajo para ver la medición.</div>}
      </div>}
    </CameraVideo>
  );
  const showBatch = Boolean(batch) || camTab === "batch";

  return (
    <div className="grid gap-4 xl:h-full xl:min-h-0 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.75fr)]">
      {/* Cámara y batches */}
      <div className="th-scroll flex min-w-0 flex-col gap-4 xl:min-h-0 xl:overflow-y-auto">
        <section className="shrink-0 rounded-lg border border-[#E4E4E0] bg-white p-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="th-display text-[17px] leading-none text-[#13241A]" title="Video real de referencia. El conteo y los niveles son simulados para la demo.">Cámara de la barra</h2>
            <span className="flex items-center gap-2 text-[11.5px] text-[#565A52]">
              {!showBatch && <span><b className="font-semibold text-[#13241A]">{bottles}</b> botellas</span>}
              <span className="flex overflow-hidden rounded-[3px] border border-[#D9D9D4]">
                {[["estante", "Estante"], ["batch", "Batches"]].map(([id, l]) => (
                  <button key={id} onClick={() => setCamTab(id)} disabled={Boolean(batch)} aria-pressed={(showBatch ? "batch" : "estante") === id} className={`px-2 py-0.5 text-[11px] ${(showBatch ? "batch" : "estante") === id ? "bg-[#13241A] text-white" : "bg-white text-[#13241A]"}`}>{l}</button>
                ))}
              </span>
            </span>
          </div>
          {showBatch ? batchCamEl(true) : barCam}
        </section>
        <section className="shrink-0 rounded-lg border border-[#E4E4E0] bg-white p-3">
          <h2 className="th-display text-[17px] leading-none text-[#13241A]">Batch para un evento · 20 personas</h2>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {BATCHES.map((b) => {
              const enough = Object.entries(b.uses).every(([k, a]) => totalMl(stock[k]) >= a);
              const cost = costOf(b.uses);
              return (
                <div key={b.id} title={`${Object.entries(b.uses).map(([k, a]) => `${ml(a)} de ${PRODUCTS[k].name.toLowerCase()}`).join(" + ")} · ${usd(cost / b.n)} de licor por coctel`} className="flex items-center justify-between gap-2 rounded-md border border-[#E4E4E0] py-1.5 pl-2.5 pr-1.5">
                  <span className="th-display min-w-0 truncate text-[15px] leading-tight text-[#13241A]">{b.name} × {b.n}</span>
                  <button onClick={() => make(b)} disabled={!enough || Boolean(pouring)} aria-label={`Preparar batch de ${b.name}`}
                    className="flex shrink-0 items-center gap-1.5 rounded-[3px] bg-[#13241A] px-2 py-1.5 text-[11.5px] font-medium text-white transition-colors hover:bg-[#20372A] disabled:cursor-not-allowed disabled:bg-[#E4E4E0] disabled:text-[#8A8D83]">
                    <Martini size={12} /> {pouring === b.id ? "Detectando…" : enough ? "Preparar" : "No alcanza"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <AgentDesk fill agents={["vision", "inventario"]} run={agentRun} views={{ cam: batch ? batchCamEl(false) : barCam }} onMark={(m) => marks.current?.(m)} idle="En espera. El agente actúa cuando la cámara ve servir un coctel o preparar un batch." />

      {/* Inventario y movimientos */}
      <div className="flex min-w-0 flex-col gap-4 xl:min-h-0">
        <section className="shrink-0 rounded-lg border border-[#E4E4E0] bg-white p-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="th-display text-[17px] leading-none text-[#13241A]">Inventario de licores</h2>
            <span className="text-[11.5px] text-[#6A6F6A]">En estante {usd0(value)}</span>
          </div>
          <table className="mt-2 w-full text-[12px]">
            <tbody>
              {Object.entries(PRODUCTS).map(([k, p]) => {
                const total = totalMl(stock[k]), isLow = total < p.par;
                return (
                  <tr key={k} className="border-t border-[#EEEEEA] first:border-0">
                    <td className="py-1">
                      <span className="flex items-center gap-1.5">{p.name}{isLow && <TriangleAlert size={11} className="text-[#9C5F43]" />}</span>
                      <span className="relative mt-0.5 block h-1 rounded bg-[#EEEEEA]">
                        <span className="block h-1 rounded transition-[width] duration-700" style={{ width: `${(total / (p.xs.length * BOTTLE_ML)) * 100}%`, background: isLow ? "#C99672" : "#8FA590" }} />
                        <i className="absolute -top-0.5 h-2 w-px bg-[#13241A]" style={{ left: `${(p.par / (p.xs.length * BOTTLE_ML)) * 100}%` }} title="Mínimo" />
                      </span>
                    </td>
                    <td className="w-[62px] py-1 text-right text-[#6A6F6A]">{(total / BOTTLE_ML).toFixed(1).replace(".", ",")} bot.</td>
                    <td className={`w-[70px] py-1 text-right font-semibold ${isLow ? "text-[#9C5F43]" : "text-[#13241A]"}`}>{ml(total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {low.length > 0 && (
            <div className="mt-2 rounded-md border border-[#E3C4B2] bg-[#FBF3EE] px-2.5 py-1.5 text-[11.5px] leading-snug text-[#7A4A28]">
              <b className="font-semibold">Bajo el mínimo.</b> Pedido sugerido: {low.map((k) => `${Math.ceil((PRODUCTS[k].xs.length * BOTTLE_ML - totalMl(stock[k])) / BOTTLE_ML)} de ${PRODUCTS[k].name.toLowerCase()}`).join(", ")}.
            </div>
          )}
        </section>
        <section className="flex min-h-[150px] flex-col rounded-lg border border-[#E4E4E0] bg-white p-3 xl:min-h-0 xl:flex-1">
          <div className="flex shrink-0 items-center justify-between gap-3">
            <h2 className="th-display text-[17px] leading-none text-[#13241A]">Movimientos de hoy</h2>
            <button onClick={next} className="flex items-center gap-1.5 rounded-[3px] bg-[#13241A] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#20372A]">Siguiente: factura <ArrowRight size={13} /></button>
          </div>
          <ul className="th-scroll mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto text-[12px]">
            {log.length === 0 && <li className="text-[#6C7067]">Los movimientos aparecen aquí a medida que la cámara los detecta.</li>}
            {log.map((l) => (
              <li key={l.id} className="grid grid-cols-[40px_1fr] gap-2 border-t border-[#EEEEEA] py-1.5 first:border-0">
                <span className="text-[#6A6F6A]">{l.at}</span>
                <span><span className={l.big ? "font-semibold text-[#13241A]" : ""}>{l.text}</span><span className="block text-[11px] leading-snug text-[#6A6F6A]">{l.detail}</span></span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/* ───────────── Escena 3 · ventas y factura ───────────── */
const BILL = [["Tartar de atún", 1, 15], ["Bife de chorizo", 2, 24], ["Salmón al grill", 1, 24], ["Mojito", 2, 11], ["Gin tonic", 2, 11]];
const BILL_USES = { ron: 100, gin: 100 };
const SRI_STEPS = ["Genera el comprobante (XML)", "Firma electrónica", "Envío al SRI", "Autorización"];
const RUC = "1790012345001", SERIE = "001002", SECUENCIAL = "000004817";
// Clave de acceso de 49 dígitos con dígito verificador módulo 11, con la estructura que pide el SRI.
function claveAcceso(date = new Date()) {
  const d = `${String(date.getDate()).padStart(2, "0")}${String(date.getMonth() + 1).padStart(2, "0")}${date.getFullYear()}`;
  const base = `${d}01${RUC}1${SERIE}${SECUENCIAL}123456781`; // 01 factura · ambiente 1 (pruebas) · emisión 1 (normal)
  let sum = 0, w = 2;
  for (let i = base.length - 1; i >= 0; i--) { sum += Number(base[i]) * w; w = w === 7 ? 2 : w + 1; }
  const dv = 11 - (sum % 11);
  return base + (dv === 11 ? 0 : dv === 10 ? 1 : dv);
}

function SalesScene({ reservation, setStock, addLog, invoice, setInvoice }) {
  const [step, setStep] = useState(invoice ? SRI_STEPS.length : -1);
  const [buyer, setBuyer] = useState({ name: "", id: "" });
  const [sales, setSales] = useState(4812.5);
  useEffect(() => { const t = setInterval(() => setSales((s) => s + 14 + Math.round(Math.random() * 30)), 4000); return () => clearInterval(t); }, []);
  const subtotal = BILL.reduce((s, [, q, p]) => s + q * p, 0), service = subtotal * 0.1, iva = subtotal * 0.15, total = subtotal + service + iva;
  const table = reservation ? `Mesa ${reservation.table} · ${reservation.name}` : "Mesa B1 · Carlos";
  const [agentRun, setAgentRun] = useState(null);
  const emit = () => {
    if (step >= 0 && !invoice) return;
    if (!invoice) setStep(0);
    setAgentRun(invoiceRun({ table, buyer: buyer.name.trim() || "Consumidor final", buyerId: buyer.id.trim() || "9999999999999", subtotal, service, iva, total }));
  };
  // La escena arranca sola: el agente cobra y factura sin esperar un clic.
  const emitRef = useRef(emit); emitRef.current = emit;
  useEffect(() => { const t = setTimeout(() => emitRef.current(), 600); return () => clearTimeout(t); }, []);
  // El agente marca cada paso al terminarlo en pantalla; con el último se da por emitida la factura.
  const onMark = (n) => {
    if (invoice || typeof n !== "number") return; // repetición: la factura ya está emitida
    setStep(n);
    if (n === SRI_STEPS.length) {
      setInvoice({ clave: claveAcceso(), at: hhmm(), buyer: buyer.name.trim() || "Consumidor final", buyerId: buyer.id.trim() || "9999999999999", total });
      setStock((s) => consume(s, BILL_USES));
      addLog({ text: `Venta facturada · ${table}`, detail: "−100 ml de ron añejo y −100 ml de gin, por 2 mojitos y 2 gin tonics", big: true });
    }
  };
  const done = Boolean(invoice);
  const kpis = [
    ["Ventas de hoy", usd0(sales + (done ? total : 0)), "68 % del pronóstico del día"],
    ["Facturas emitidas", done ? 87 : 86, "todas autorizadas por el SRI"],
    ["Ticket promedio", usd((sales + (done ? total : 0)) / (done ? 87 : 86)), "por factura"],
    ["Costo de licor", "18,4 %", "de las ventas de barra · meta 20 %"],
  ];

  return (
    <div className="flex flex-col gap-4 xl:h-full xl:min-h-0">
      <section className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#E4E4E0] lg:grid-cols-4">
        {kpis.map(([k, v, note]) => (
          <div key={k} className="flex items-baseline gap-2.5 bg-white px-4 py-2">
            <span className="th-display text-[24px] leading-none text-[#13241A]">{v}</span>
            <span className="min-w-0"><span className="block text-[12px] text-[#13241A]">{k}</span><span className="block truncate text-[11px] text-[#6A6F6A]">{note}</span></span>
          </div>
        ))}
      </section>
      <div className="grid gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.25fr)_minmax(0,0.95fr)]">
        <section className="th-scroll min-w-0 rounded-lg border border-[#E4E4E0] bg-white p-3 xl:min-h-0 xl:overflow-y-auto">
          <h2 className="th-display text-[17px] leading-none text-[#13241A]" title="La mesa que se reservó por chat pide la cuenta. El agente la factura en el ERP del local.">Cuenta · {table}</h2>
          <table className="mt-2 w-full text-[12.5px]">
            <tbody>
              {BILL.map(([n, q, p]) => (
                <tr key={n} className="border-t border-[#EEEEEA] first:border-0"><td className="py-1">{n}</td><td className="w-[40px] py-1 text-center text-[#6A6F6A]">× {q}</td><td className="w-[70px] py-1 text-right">{usd(q * p)}</td></tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-1 grid grid-cols-[1fr_auto] gap-y-0.5 border-t border-[#E4E4E0] pt-2 text-[12px] text-[#565A52]">
            <dt>Subtotal</dt><dd className="text-right">{usd(subtotal)}</dd>
            <dt>Servicio 10 %</dt><dd className="text-right">{usd(service)}</dd>
            <dt>IVA 15 %</dt><dd className="text-right">{usd(iva)}</dd>
            <dt className="pt-1 text-[13.5px] font-semibold text-[#13241A]">Total</dt><dd className="pt-1 text-right text-[15px] font-semibold text-[#13241A]">{usd(total)}</dd>
          </dl>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <input value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} disabled={step >= 0} placeholder="Nombre" title="Vacío: consumidor final" aria-label="Nombre para la factura" className="min-w-0 rounded-[3px] border border-[#D9D9D4] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#13241A] disabled:bg-[#F4F4F1]" />
            <input value={buyer.id} onChange={(e) => setBuyer({ ...buyer, id: e.target.value.replace(/\D/g, "").slice(0, 13) })} disabled={step >= 0} placeholder="Cédula o RUC" inputMode="numeric" aria-label="Cédula o RUC" className="min-w-0 rounded-[3px] border border-[#D9D9D4] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#13241A] disabled:bg-[#F4F4F1]" />
          </div>
          <button onClick={emit} disabled={step >= 0} className="mt-2 flex w-full items-center justify-center gap-2 rounded-[3px] bg-[#13241A] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#20372A] disabled:bg-[#E4E4E0] disabled:text-[#8A8D83]">
            <FileText size={14} /> {done ? "Factura emitida" : step >= 0 ? "Emitiendo…" : "Cobrar y emitir factura"}
          </button>
        </section>

        <AgentDesk fill run={agentRun} onMark={onMark} idle="Al cobrar la cuenta, aquí se ve al agente entrar al ERP, llenar la factura y enviarla al SRI." />

        <div className="th-scroll flex min-w-0 flex-col gap-4 xl:min-h-0 xl:overflow-y-auto">
          <section className="shrink-0 rounded-lg border border-[#E4E4E0] bg-white p-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="th-display text-[17px] leading-none text-[#13241A]">Factura electrónica</h2>
              <span className="rounded-[3px] border border-[#D9D9D4] px-2 py-0.5 text-[10.5px] text-[#5C6059]">Simulación · pruebas</span>
            </div>
            <ol className="mt-2 grid grid-cols-4 gap-1">
              {SRI_STEPS.map((s, i) => {
                const ok = step > i, doing = step === i;
                return (
                  <li key={s} className={`flex items-center gap-1 rounded-md border px-1.5 py-1 text-[11.5px] leading-snug transition-colors ${ok ? "border-[#13241A] bg-[#13241A] text-white" : doing ? "border-[#9C5F43] text-[#9C5F43]" : "border-[#E4E4E0] text-[#8A8D85]"}`}>
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[9px]">{ok ? <Check size={10} /> : i + 1}</span><span className="truncate" title={s}>{["XML", "Firma", "Envío", "SRI"][i]}</span>
                  </li>
                );
              })}
            </ol>
            {done ? (
              <div className="mt-2 rounded-md border border-[#D3D9D3] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="th-display text-[15px] text-[#13241A]">Factura {SERIE.slice(0, 3)}-{SERIE.slice(3)}-{SECUENCIAL}</span>
                  <span className="flex items-center gap-1 rounded-[3px] bg-[#E3F1E5] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#2F6B42]"><ShieldCheck size={12} /> AUTORIZADO · {invoice.at}</span>
                </div>
                <dl className="mt-2 grid grid-cols-[62px_1fr] gap-x-2 gap-y-1 text-[11.5px] leading-snug">
                  <dt className="text-[#6A6F6A]">Emisor</dt><dd>RUC {RUC} (demostración)</dd>
                  <dt className="text-[#6A6F6A]">Cliente</dt><dd>{invoice.buyer} · {invoice.buyerId}</dd>
                  <dt className="text-[#6A6F6A]">Total</dt><dd className="font-semibold text-[#13241A]">{usd(invoice.total)}</dd>
                  <dt className="text-[#6A6F6A]">Clave</dt><dd className="break-all font-mono text-[10.5px]">{invoice.clave}</dd>
                </dl>
              </div>
            ) : (
              <p className="mt-2 rounded-md border border-dashed border-[#DDD6CA] px-3 py-3 text-[12px] text-[#6C7067]">La factura autorizada aparece aquí al cobrar la cuenta.</p>
            )}
          </section>
          <section className="shrink-0 rounded-lg border border-[#E4E4E0] bg-white p-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="th-display text-[17px] leading-none text-[#13241A]">Mejoras en la facturación</h2>
              <span className="text-[10.5px] text-[#6C7067]">Sin cambiar de sistema</span>
            </div>
            <table className="mt-2 w-full text-[11.5px] leading-snug">
              <thead><tr className="text-left text-[10px] uppercase tracking-[0.08em] text-[#8A8D85]"><th className="w-[44%] pb-1 font-medium">Hoy</th><th className="pb-1 font-medium">Con los agentes</th></tr></thead>
              <tbody>
                {[
                  ["La factura se digita a mano", "Se llena sola al cerrar la cuenta"],
                  ["Se piden otra vez los datos del cliente", "Vienen de la reserva por WhatsApp"],
                  ["El licor se descuenta al cierre", "Se descuenta al facturar"],
                  ["El cliente espera la factura impresa", "Le llega por WhatsApp y correo"],
                  ["Caja y facturas se cuadran a mano", "Cierre cuadrado y alerta si el SRI rechaza"],
                ].map(([was, now]) => (
                  <tr key={was} className="border-t border-[#EEEEEA] align-top">
                    <td className="py-1 pr-2 text-[#8A8D85]">{was}</td>
                    <td className="py-1 text-[#13241A]"><span className="flex gap-1.5"><Check size={12} className="mt-0.5 shrink-0 text-[#2F6B42]" />{now}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ───────────── Contenedor ───────────── */
const Card = ({ children }) => <section className="rounded-lg border border-[#E4E4E0] bg-white p-5">{children}</section>;
const CardTitle = ({ children }) => <h2 className="th-display text-[22px] text-[#13241A]">{children}</h2>;
const Label = ({ children }) => <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D85]">{children}</div>;

const SCENES = [
  { id: "reserva", n: 1, label: "Reservas por chat y llamada", hint: "WhatsApp, Instagram y teléfono, sin una persona" },
  { id: "barra", n: 2, label: "Barra e inventario", hint: "La cámara cuenta el licor en tiempo real" },
  { id: "ventas", n: 3, label: "Ventas y factura al SRI", hint: "El agente factura en el ERP, sin digitar" },
];

export default function DemoView({ onReservation }) {
  const [scene, setScene] = useState("reserva");
  const [reservations, setReservations] = useState([]);
  const reservation = reservations[0] || null;
  const [stock, setStock] = useState(INITIAL_STOCK);
  const [log, setLog] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const logId = useRef(0);
  const addLog = (entry) => setLog((l) => [{ ...entry, id: ++logId.current, at: hhmm() }, ...l].slice(0, 30));
  const book = (r) => { setReservations((l) => (r ? [...l, r] : [])); if (r) onReservation(r); };

  return (
    <div className="th-scroll h-full overflow-y-auto">
      <style>{`
        @keyframes demo-scan { from { top: -15%; } to { top: 100%; } }
        .demo-scan { animation: demo-scan 1.3s linear infinite; }
        @keyframes demo-pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(143,224,160,.7); } 50% { box-shadow: 0 0 0 7px rgba(143,224,160,0); } }
        .demo-pulse { animation: demo-pulse 1.4s ease-out infinite; }
        @keyframes demo-band { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-8%) scale(1.07); } }
        @keyframes demo-sway { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(.6%, -2.2%); } }
        .demo-sway { animation: demo-sway .7s ease-in-out infinite; }
        @keyframes demo-hit { 0%, 100% { opacity: .9; } 50% { opacity: .45; } }
        .demo-hit { animation: demo-hit .35s linear infinite; }
        @keyframes demo-lights { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
        .demo-lights { animation: demo-lights 1.8s ease-in-out infinite; }
        @keyframes demo-wave { 0%, 100% { transform: scaleY(.25); } 50% { transform: scaleY(1); } }
        .demo-wave { animation: demo-wave .6s ease-in-out infinite; transform-origin: bottom; }
      `}</style>
      <div className={`mx-auto flex max-w-[1400px] flex-col gap-4 p-4 xl:h-full xl:min-h-[560px]`}>
        <nav aria-label="Escenas de la demo" className="grid gap-px overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#E4E4E0] sm:grid-cols-3">
          {SCENES.map((s) => {
            const on = s.id === scene;
            return (
              <button key={s.id} onClick={() => setScene(s.id)} aria-current={on ? "step" : undefined}
                className={`flex items-center gap-3 px-4 py-2 text-left transition-colors ${on ? "bg-[#13241A] text-white" : "bg-white text-[#13241A] hover:bg-[#F1F4F1]"}`}>
                <span className={`th-display flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[15px] ${on ? "border-white/60" : "border-[#D9D9D4]"}`}>{s.n}</span>
                <span className="min-w-0"><span className="block text-[14px] font-medium">{s.label}</span><span className={`block truncate text-[11.5px] ${on ? "text-[#A9B4AD]" : "text-[#6C7067]"}`}>{s.hint}</span></span>
              </button>
            );
          })}
        </nav>
        {/* La escena 1 queda montada para no perder el chat al cambiar de escena */}
        <div className={scene === "reserva" ? "xl:min-h-0 xl:flex-1" : "hidden"}><ReservaScene reservations={reservations} onBook={book} onMove={(id, table, space) => setReservations((l) => l.map((r) => (r.id === id ? { ...r, table, space } : r)))} next={() => setScene("barra")} /></div>
        {scene === "barra" && <div className="xl:min-h-0 xl:flex-1"><BarScene stock={stock} setStock={setStock} log={log} addLog={addLog} next={() => setScene("ventas")} /></div>}
        {scene === "ventas" && <div className="xl:min-h-0 xl:flex-1"><SalesScene reservation={reservation} setStock={setStock} addLog={addLog} invoice={invoice} setInvoice={setInvoice} /></div>}
      </div>
    </div>
  );
}
