import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowRight, BarChart3, CalendarClock, CirclePlay, CalendarDays, Camera, Check, Clock, LayoutGrid, MapPin, Minus,
  PhoneCall, Play, Plus, Receipt, RotateCcw, Send, Users, UtensilsCrossed, X,
} from "lucide-react";
import {
  Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import CamerasView from "./CamerasView.jsx";
import MenuView from "./MenuView.jsx";
import DemoView from "./DemoView.jsx";
import LiveCall from "./voice/LiveCall.jsx";
import { API_BASE } from "./voice/agentConfig.js";

/* TreeHouse OS — prototipo de demostración. Todos los datos son de prueba.
   Paleta tomada de las cartas de TreeHouse: verde salvia #13241A · crema #FFFFFF · beige #E6DFD3 · cobre #9C5F43 · tinta #13241A */

const usd = (n) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(n);
const usd0 = (n) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const pct = (n) => `${n.toFixed(1).replace(".", ",")} %`;

/* ───────────── Menú (tomado de las cartas de TreeHouse: restaurante, drinks y café) ───────────── */
const MENU = {
  Entradas: [["Tartar de atún", 15], ["Carpaccio de pulpo acevichado", 19], ["Gyozas de cangrejo", 15], ["Calamari fritti", 16], ["Ceviche peruano", 16], ["Sampler Full House", 27]],
  Fuego: [["Tomahawk", 34], ["Bife de chorizo", 24], ["Picanha Angus", 30], ["Bife ancho Angus", 31], ["Pulpo al grill", 35], ["Lomo fino", 25]],
  Fuertes: [["Salmón al grill", 24], ["Risotto de camarón y pulpo", 20], ["Corvina de roca", 26], ["Langostinos al tequila", 27], ["Hamburguesa Tree House", 13], ["Risotto de campo", 14]],
  Coctelería: [["Negroni", 11], ["Gin tonic", 11], ["Mojito", 11], ["Old fashion", 11], ["Paloma House", 11], ["Apple mule", 14], ["Sangría", 9], ["Fruitonic", 7], ["Cerveza Club", 4], ["Limonada frozen", 4.5]],
  Cafetería: [["Espresso", 1.6], ["Capuccino", 2.8], ["Cold brew", 3.7], ["Spanish latte", 3.5], ["Carajillo", 5.6], ["Affogato", 3.9]],
  Postres: [["Volcán de chocolate", 8], ["Tiramisú expresso", 8], ["Crème brûlée", 7], ["Trilogía de brownies", 9]],
};
const price = (name) => Object.values(MENU).flat().find(([n]) => n === name)[1];
const line = (name, qty = 1, sent = true) => ({ name, price: price(name), qty, sent });

const STATUS = {
  available: { label: "Disponible", fill: "#DEDDD6", text: "#55594F" },
  arrived: { label: "Llegaron", fill: "#C99672", text: "#2A1A0C" },
  seated: { label: "Sentados", fill: "#8FA590", text: "#162018" },
  bill: { label: "Cuenta pedida", fill: "#DDBB78", text: "#2A1F08" },
};

const INITIAL_TABLES = [
  { id: 1, shape: "round", seats: 4, x: 120, y: 200, status: "seated", guests: 3, waiter: "Camila", ago: 52, first: 6, last: 14, party: "Mesa sin reserva",
    order: [line("Tartar de atún"), line("Bife de chorizo", 2), line("Salmón al grill"), line("Negroni", 2), line("Cerveza Club")] },
  { id: 2, shape: "round", seats: 4, x: 250, y: 200, status: "available" },
  { id: 3, shape: "square", seats: 4, x: 380, y: 200, status: "seated", guests: 4, waiter: "Andrés", ago: 18, first: 5, last: 9, party: "Familia Jaramillo",
    order: [line("Sampler Full House"), line("Gin tonic", 2), line("Limonada frozen", 2)] },
  { id: 4, shape: "square", seats: 2, x: 495, y: 200, status: "arrived", guests: 2, party: "Sofía Andrade", ago: 4 },
  { id: 5, shape: "rect", seats: 6, x: 160, y: 345, status: "seated", guests: 6, waiter: "Camila", ago: 74, first: 8, last: 31, party: "Cumpleaños Vásconez",
    order: [line("Carpaccio de pulpo acevichado", 2), line("Tomahawk", 2), line("Picanha Angus", 2), line("Risotto de camarón y pulpo", 2), line("Old fashion", 3), line("Mojito", 3)] },
  { id: 6, shape: "rect", seats: 6, x: 350, y: 345, status: "bill", guests: 5, waiter: "Andrés", ago: 96, first: 7, last: 22, party: "Grupo Ortiz",
    order: [line("Gyozas de cangrejo", 2), line("Bife ancho Angus", 2), line("Corvina de roca", 2), line("Lomo fino"), line("Volcán de chocolate", 3), line("Espresso", 4), line("Negroni", 4)] },
  { id: 7, shape: "round", seats: 4, x: 500, y: 345, status: "available" },
  { id: 8, shape: "square", seats: 4, x: 120, y: 495, status: "seated", guests: 2, waiter: "Mateo", ago: 33, first: 4, last: 11, party: "Mesa sin reserva",
    order: [line("Ceviche peruano"), line("Hamburguesa Tree House", 2), line("Cerveza Club", 2)] },
  { id: 9, shape: "round", seats: 6, x: 270, y: 495, status: "seated", guests: 5, waiter: "Mateo", ago: 41, first: 9, last: 27, party: "Esteban Cordero",
    order: [line("Calamari fritti"), line("Tartar de atún"), line("Pulpo al grill"), line("Langostinos al tequila", 2), line("Bife de chorizo", 2), line("Gin tonic", 4)] },
  { id: 10, shape: "rect", seats: 8, x: 445, y: 495, status: "available" },
  { id: 11, shape: "round", seats: 4, x: 690, y: 150, status: "seated", guests: 4, waiter: "Valentina", ago: 12, first: 3, last: 3, party: "Mesa sin reserva",
    order: [line("Mojito", 2), line("Gin tonic", 2)] },
  { id: 12, shape: "round", seats: 4, x: 850, y: 150, status: "arrived", guests: 4, party: "Roberto Guzmán", ago: 2 },
  { id: 13, shape: "rect", seats: 6, x: 770, y: 290, status: "seated", guests: 6, waiter: "Valentina", ago: 63, first: 6, last: 18, party: "Cena de equipo · Kushki",
    order: [line("Sampler Full House", 2), line("Picanha Angus", 3), line("Salmón al grill", 2), line("Risotto de campo"), line("Cerveza Club", 6), line("Tiramisú expresso", 2)] },
  { id: 14, shape: "square", seats: 4, x: 690, y: 430, status: "available" },
  { id: 15, shape: "square", seats: 4, x: 850, y: 430, status: "seated", guests: 2, waiter: "Valentina", ago: 27, first: 5, last: 8, party: "María Paz Egas",
    order: [line("Carpaccio de pulpo acevichado"), line("Corvina de roca"), line("Bife de chorizo"), line("Negroni", 2)] },
  { id: 16, shape: "round", seats: 6, x: 770, y: 555, status: "available" },
];

const RESERVATIONS = [
  { time: "19:30", name: "Sofía Andrade", pax: 2, table: 4, state: "Llegó" },
  { time: "19:30", name: "Roberto Guzmán", pax: 4, table: 12, state: "Llegó" },
  { time: "20:00", name: "Lucía Montalvo", pax: 4, table: 2, state: "Confirmada" },
  { time: "20:30", name: "Juan Pablo Riofrío", pax: 8, table: 10, state: "Confirmada" },
  { time: "21:00", name: "Carolina Baquero", pax: 6, table: 16, state: "Por confirmar" },
  { time: "21:30", name: "Diego Salazar", pax: 3, table: 7, state: "Confirmada" },
];
const WAITLIST = [
  { name: "Paula Cevallos", pax: 2, wait: 12, quoted: 15, note: "Prefiere terraza" },
  { name: "Familia Burbano", pax: 5, wait: 7, quoted: 25, note: "Silla de bebé" },
  { name: "Nicolás Ante", pax: 3, wait: 3, quoted: 20, note: "Aviso por WhatsApp" },
];
const GUESTS = [
  { name: "Esteban Cordero", visits: 14, note: "Bife de chorizo a punto medio. Mesa 9.", avg: 46 },
  { name: "María Paz Egas", visits: 9, note: "Negroni sin naranja. Terraza.", avg: 52 },
  { name: "Grupo Ortiz", visits: 6, note: "Factura a nombre de empresa.", avg: 61 },
  { name: "Lucía Montalvo", visits: 4, note: "Celebra aniversario en diciembre.", avg: 38 },
];
const EVENT = { id: "RS-1212", date: "Sáb 12 dic", time: "20:00", name: "Daniela Paredes", pax: 4, space: "Terraza", table: "14", note: "Aniversario" };

/* ───────────── Shell ───────────── */
const NAV = [
  { id: "demo", label: "Demo", title: "Demo guiada", icon: CirclePlay },
  { id: "floor", label: "Salón", title: "Salón y cuentas", icon: LayoutGrid },
  { id: "insights", label: "Insights", title: "Insights y backoffice", icon: BarChart3 },
  { id: "menu", label: "Menú", title: "Menú y propuestas del chef", icon: UtensilsCrossed },
  { id: "cameras", label: "Cámaras", title: "Cámaras y preparación", icon: Camera },
  { id: "voice", label: "Agente", title: "Agente de voz", icon: PhoneCall },
];

export default function TreeHouseOS() {
  const [activeTab, setActiveTab] = useState("demo");
  const [eventBooked, setEventBooked] = useState(true);
  const [liveEvents, setLiveEvents] = useState([]); // reservas creadas por el agente en llamadas en vivo
  const events = [...liveEvents, ...(eventBooked ? [EVENT] : [])];
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
    const current = NAV.find((n) => n.id === activeTab);
  const rawDate = now.toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long" });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const timeLabel = now.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <MotionConfig reducedMotion="user">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Marcellus&family=Montserrat:wght@400;500;600;700&family=Roboto:wght@400;500&display=swap');
        .th-root { font-family: 'Montserrat', ui-sans-serif, system-ui, sans-serif; font-variant-numeric: tabular-nums; color-scheme: light; }
        .th-display { font-family: 'Marcellus', 'Iowan Old Style', Georgia, serif; font-weight: 400; letter-spacing: -0.005em; }
        .th-root button { font-family: 'Roboto', 'Montserrat', system-ui, sans-serif; }
        .th-root button:focus-visible, .th-root [role="button"]:focus-visible { outline: 2px solid #9C5F43; outline-offset: 2px; }
        .th-root svg [role="button"]:focus:not(:focus-visible) { outline: none; }
        .th-scroll::-webkit-scrollbar { width: 8px; height: 8px; } .th-scroll::-webkit-scrollbar-thumb { background: rgba(19,36,26,.25); border-radius: 8px; }
      `}</style>
      <div className="th-root flex h-full min-h-[560px] w-full flex-col bg-white text-[#13241A]">
        {/* Encabezado, con la estructura del sitio de TreeHouse: marca, navegación y acción */}
        <header className="relative z-20 flex shrink-0 flex-wrap items-center gap-x-8 gap-y-1 bg-white px-4 py-2 shadow-[0_2px_10px_rgba(0,0,0,0.12)] sm:px-8 lg:px-12">
          <div className="flex flex-col items-center leading-none" title="TreeHouse Cumbayá">
            <span className="th-display text-[25px] tracking-[0.04em] text-[#111]">TREEHOUSE</span>
            <span className="mt-0.5 text-[6.5px] font-semibold tracking-[0.22em] text-[#333]">GARDEN RESTO PUB</span>
          </div>
          <nav aria-label="Módulos" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto md:order-none md:mx-0 md:w-auto md:flex-1 md:justify-center md:gap-4">
            {NAV.map(({ id, label, icon: Icon }) => {
              const on = id === activeTab;
              return (
                <button key={id} onClick={() => setActiveTab(id)} aria-current={on ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-2 rounded px-2 py-2.5 text-[14px] font-medium md:px-3 md:text-[15px] transition-colors duration-200 ${on ? "text-[#9C5F43]" : "text-[#6B6B6B] hover:text-[#13241A]"}`}>
                  <Icon size={16} strokeWidth={1.7} />
                  {label}
                </button>
              );
            })}
          </nav>
          <button onClick={() => setActiveTab("voice")}
            className="ml-auto flex items-center gap-2 rounded-[3px] bg-[#13241A] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#20372A] md:ml-0">
            <PhoneCall size={15} strokeWidth={1.7} /> Reservar
          </button>
        </header>

        {/* Título de la vista + contenido */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className={activeTab === "demo" ? "sr-only" : "flex shrink-0 items-center justify-between gap-4 border-b border-[#E4E4E0] px-5 py-2.5"}>
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="th-display truncate text-[24px] leading-tight">{current.title}</h1>
              <span className="hidden text-[12px] text-[#6C7067] sm:inline">TreeHouse Cumbayá</span>
            </div>
            <div className="flex shrink-0 items-center gap-4 text-[12px] text-[#5C6059]">
              <span className="hidden rounded-[3px] border border-[#D9D9D4] bg-white px-2 py-0.5 text-[11px] md:inline">Datos de demostración</span>
              <span className="hidden lg:inline">{dateLabel}</span>
              <span className="font-semibold">{timeLabel}</span>
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={activeTab} className="absolute inset-0"
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
                {activeTab === "demo" && <DemoView onReservation={(r) => setLiveEvents((l) => [r, ...l.filter((x) => x.id !== r.id)])} />}
                {activeTab === "floor" && <FloorView events={events} />}
                {activeTab === "insights" && <InsightsView />}
                {activeTab === "menu" && <MenuView />}
                {activeTab === "cameras" && <CamerasView now={now} />}
                {activeTab === "voice" && <VoiceView onBooked={setEventBooked} onLiveReservation={(r) => setLiveEvents((l) => [r, ...l])} goFloor={() => setActiveTab("floor")} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Franja inferior, como la del sitio: dirección y horario */}
        <footer className="hidden shrink-0 flex-wrap items-center justify-center gap-x-10 gap-y-1 bg-[#13241A] px-5 py-2 text-[12px] text-[#E9ECE9] md:flex">
          <span className="flex items-center gap-2"><MapPin size={15} strokeWidth={1.6} className="text-[#C98A6B]" /> Av. Francisco de Orellana, <b className="font-semibold">Cumbayá</b></span>
          <span className="flex items-center gap-2"><CalendarClock size={15} strokeWidth={1.6} className="text-[#C98A6B]" /> Miércoles a sábado <b className="font-semibold">12:30 a 02:00</b> · Domingo <b className="font-semibold">12:30 a 18:00</b></span>
        </footer>
      </div>
    </MotionConfig>
  );
}

/* ───────────── Vista 1 · Salón ───────────── */
let tablesMemo = null, waitMemo = null; // conservan el salón y la espera al cambiar de vista

function FloorView({ events }) {
  const base = useRef(Date.now()).current;
  const [tables, setTablesRaw] = useState(() => tablesMemo || INITIAL_TABLES.map((t) => ({
    ...t, order: t.order || [], seatedAt: t.ago != null ? base - t.ago * 60000 : null,
    firstAt: t.first != null ? base - (t.ago - t.first) * 60000 : null, lastAt: t.last != null ? base - t.last * 60000 : null,
  })));
  const setTables = (fn) => setTablesRaw((prev) => { const next = fn(prev); tablesMemo = next; return next; });
  const [selected, setSelected] = useState(null);
  const [side, setSide] = useState("Reservas");
  const [waitlist, setWaitRaw] = useState(() => waitMemo || WAITLIST.map((w) => ({ ...w, since: base - w.wait * 60000 })));
  const setWaitlist = (fn) => setWaitRaw((prev) => { const next = fn(prev); waitMemo = next; return next; });
  const [seating, setSeating] = useState(null); // grupo en espera al que se le está asignando mesa
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t); }, []);

  const update = (id, fn) => setTables((ts) => ts.map((t) => (t.id === id ? fn(t) : t)));
  const sel = tables.find((t) => t.id === selected);
  const minsSince = (ts) => Math.max(0, Math.round((now - ts) / 60000));
  const seatingParty = waitlist.find((w) => w.name === seating);
  const waiting = [
    ...tables.filter((t) => t.status === "arrived").map((t) => ({ name: t.party, pax: t.guests, mins: minsSince(t.seatedAt), table: t.id })),
    ...waitlist.map((w) => ({ ...w, mins: minsSince(w.since) })),
  ].sort((a, b) => b.mins - a.mins);
  const fits = (t) => seatingParty && t.status === "available" && t.seats >= seatingParty.pax;
  const pickTable = (t) => {
    if (!seatingParty) return setSelected(t.id === selected ? null : t.id);
    if (!fits(t)) return;
    update(t.id, (x) => ({ ...x, status: "seated", guests: seatingParty.pax, party: seatingParty.name, waiter: "Camila", seatedAt: Date.now(), firstAt: null, lastAt: null, order: [] }));
    setWaitlist((ws) => ws.filter((w) => w.name !== seatingParty.name));
    setSeating(null); setSelected(t.id);
  };
  const pickWaiting = (w) => {
    if (w.table) { setSeating(null); setSelected(w.table); }
    else { setSelected(null); setSeating(seating === w.name ? null : w.name); }
  };
  const busy = tables.filter((t) => t.status === "seated" || t.status === "bill");
  const covers = busy.reduce((s, t) => s + t.guests, 0);
  const open = busy.reduce((s, t) => s + t.order.reduce((a, l) => a + l.price * l.qty, 0), 0);

  return (
    <div className="flex h-full flex-col overflow-y-auto text-[#13241A] md:flex-row md:overflow-hidden">
      {/* Panel izquierdo */}
      <aside className="order-2 flex w-full shrink-0 flex-col border-t border-[#E4E4E0] bg-[#FFFFFF] md:order-1 md:w-[264px] md:border-r md:border-t-0">
        <div className="flex border-b border-[#E4E4E0] px-2" role="tablist">
          {["Reservas", "En espera", "Comensales"].map((t) => (
            <button key={t} role="tab" aria-selected={side === t} onClick={() => setSide(t)}
              className={`-mb-px flex-1 border-b-2 px-1 py-3 text-[12px] font-medium transition-colors ${side === t ? "border-[#13241A] text-[#13241A]" : "border-transparent text-[#6C7067] hover:text-[#13241A]"}`}>
              {t}{t === "En espera" ? ` (${waiting.length})` : ""}
            </button>
          ))}
        </div>
        <div className="th-scroll min-h-0 flex-1 overflow-y-auto p-3">
          {side === "Reservas" && (
            <>
              <SideLabel>Hoy · turno de cena</SideLabel>
              <ul className="flex flex-col gap-1">
                {RESERVATIONS.map((r) => (
                  <li key={r.name}>
                    <button onClick={() => setSelected(r.table)} className={`flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[#F1F4F1] ${selected === r.table ? "bg-[#F1F4F1]" : ""}`}>
                      <span className="w-10 text-[13px] font-semibold text-[#13241A]">{r.time}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px]">{r.name}</span>
                        <span className="block text-[11.5px] text-[#6C7067]">{r.pax} pers. · Mesa {r.table} · {r.state}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {events.length > 0 && (
                <>
                  <SideLabel className="mt-5">Tomadas por el asistente</SideLabel>
                  <div className="flex flex-col gap-2">
                    {events.map((ev) => (
                      <div key={ev.id} className="rounded-md border border-[#D3D9D3] bg-white p-3">
                        <div className="flex items-baseline justify-between gap-2 text-[13px]"><span className="font-semibold text-[#13241A]">{ev.date} · {ev.time}</span><span className="shrink-0 text-[11px] text-[#6C7067]">{ev.id}</span></div>
                        <div className="mt-1 text-[13px]">{ev.name}</div>
                        <div className="text-[11.5px] text-[#6C7067]">{ev.pax} pers. · {ev.space} · Mesa {ev.table}{ev.note ? ` · ${ev.note}` : ""}</div>
                        <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[#9C5F43]"><PhoneCall size={12} strokeWidth={1.6} /> {ev.channel || (ev.live ? "Llamada en vivo" : "Llamada de ejemplo")} · confirmada por WhatsApp</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {side === "En espera" && (
            <>
              <SideLabel>{waiting.length} grupos · {waiting.reduce((n, w) => n + w.pax, 0)} personas</SideLabel>
              {waiting.length === 0 && <p className="px-1 text-[12.5px] text-[#6C7067]">Nadie espera mesa en este momento.</p>}
              <ul className="flex flex-col gap-2">
                {waiting.map((w) => (
                  <li key={w.name}>
                    <button onClick={() => pickWaiting(w)} aria-pressed={seating === w.name}
                      className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors hover:bg-[#F1F4F1] ${seating === w.name ? "border-[#13241A] bg-[#F1F4F1]" : "border-[#E4E4E0]"}`}>
                      <span className="flex items-baseline justify-between text-[13px]"><span>{w.name}</span><span className={`font-semibold ${w.quoted && w.mins > w.quoted ? "text-[#9C5F43]" : "text-[#13241A]"}`}>{w.mins} min</span></span>
                      <span className="block text-[11.5px] text-[#6C7067]">{w.pax} pers. · {w.table ? `con reserva · Mesa ${w.table} lista` : `sin reserva · estimado ${w.quoted} min`}</span>
                      {w.note && <span className="block text-[11.5px] text-[#6C7067]">{w.note}</span>}
                      {w.quoted && <span className="mt-2 block h-1 rounded bg-[#E4E4E0]"><span className="block h-1 rounded bg-[#6F8A72]" style={{ width: `${Math.min(100, (w.mins / w.quoted) * 100)}%` }} /></span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {side === "Comensales" && (
            <>
              <SideLabel>Clientes frecuentes en sala</SideLabel>
              <ul className="flex flex-col gap-2">
                {GUESTS.map((g) => (
                  <li key={g.name} className="rounded-md border border-[#E4E4E0] px-3 py-2.5">
                    <div className="flex items-baseline justify-between text-[13px]"><span>{g.name}</span><span className="text-[11.5px] text-[#6C7067]">{g.visits} visitas</span></div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-[#565A52]">{g.note}</div>
                    <div className="mt-1 text-[11.5px] text-[#6C7067]">Ticket promedio {usd0(g.avg)} por persona</div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </aside>

      {/* Mapa */}
      <section className="relative order-1 flex min-h-[420px] min-w-0 flex-1 md:order-2 md:min-h-0">
        <div className="flex min-w-0 flex-1 flex-col">
        <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[#E4E4E0] px-5 py-2.5 text-[12px] text-[#565A52] ${sel ? "" : "lg:hidden"}`}>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span><b className="font-semibold text-[#13241A]">{busy.length}/{tables.length}</b> mesas ocupadas</span>
            <span><b className="font-semibold text-[#13241A]">{covers}</b> comensales</span>
            <span><b className="font-semibold text-[#13241A]">{usd0(open)}</b> en cuentas abiertas</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {Object.entries(STATUS).map(([k, s]) => (
              <span key={k} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: s.fill }} />{s.label}</span>
            ))}
          </div>
        </div>
        {seatingParty && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D3D9D3] bg-[#F1F4F1] px-5 py-2 text-[12.5px] text-[#13241A]">
            <span>Toca una mesa libre para sentar a <b className="font-semibold">{seatingParty.name}</b> ({seatingParty.pax} pers.). Se resaltan las que tienen puestos suficientes.</span>
            <button onClick={() => setSeating(null)} className="rounded border border-[#D3D9D3] bg-[#FFFFFF] px-2 py-1 text-[12px] font-medium hover:bg-[#F1F4F1]">Cancelar</button>
          </div>
        )}
        <div className="relative min-h-0 flex-1 p-2">
          {/* Con el panel cerrado, los datos van en las esquinas que el plano deja libres */}
          <div className={sel ? "hidden" : "pointer-events-none absolute inset-0 hidden lg:block"}>
            <dl className="absolute left-6 top-5 flex flex-col gap-4">
              {[[`${busy.length}/${tables.length}`, "mesas ocupadas"], [covers, "comensales en sala"], [usd0(open), "en cuentas abiertas"]].map(([v, k]) => (
                <div key={k}><dd className="th-display text-[34px] leading-none text-[#13241A]">{v}</dd><dt className="mt-1 text-[12px] text-[#6C7067]">{k}</dt></div>
              ))}
            </dl>
            <ul className="absolute right-6 top-5 flex flex-col gap-2 text-[12px] text-[#565A52]">
              {Object.entries(STATUS).map(([k, st]) => (
                <li key={k} className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm" style={{ background: st.fill }} />{st.label}</li>
              ))}
              <li className="mt-1 flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-[#13241A]" />Espera sin reserva</li>
              <li className="flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-[#C08A66]" />Espera con reserva</li>
            </ul>
            <div className="pointer-events-auto absolute bottom-5 left-6 w-[215px]">
              <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#9C5F43]">Esperando mesa · {waiting.reduce((n, w) => n + w.pax, 0)} personas</div>
              {waiting.length === 0 && <p className="text-[12.5px] text-[#6C7067]">Nadie espera mesa en este momento.</p>}
              <ul className="flex flex-col">
                {waiting.map((w) => (
                  <li key={w.name}>
                    <button onClick={() => pickWaiting(w)} aria-pressed={seating === w.name}
                      className={`flex w-full items-baseline justify-between gap-3 border-t border-[#EEEEEA] px-1 py-1.5 text-left text-[12.5px] transition-colors hover:bg-[#F1F4F1] ${seating === w.name ? "bg-[#F1F4F1]" : ""}`}>
                      <span className="min-w-0 truncate"><b className="font-semibold text-[#13241A]">{w.name}</b> <span className="text-[#6C7067]">· {w.pax} p · {w.table ? `Mesa ${w.table}` : "sin reserva"}</span></span>
                      <span className={`shrink-0 font-semibold ${w.quoted && w.mins > w.quoted ? "text-[#9C5F43]" : "text-[#13241A]"}`}>{w.mins}′</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <p className="absolute bottom-5 right-6 max-w-[220px] text-right text-[12px] leading-relaxed text-[#6C7067]">Toca una mesa para ver su cuenta, o un grupo en espera para sentarlo.</p>
          </div>
          <svg viewBox="-632 -28 1418 884" className="h-full w-full" role="group" aria-label="Plano isométrico del salón">
            {/* Losas: salón, terraza y entrada */}
            <Box x={30} y={110} w={545} d={500} z0={-12} h={12} fill="#FFFFFF" line="#DCDCD6" />
            <Box x={610} y={40} w={320} d={570} z0={-12} h={12} fill="#F2F5F1" line="#D3D9D3" />
            <Box x={30} y={630} w={900} d={112} z0={-12} h={12} fill="#FFFFFF" line="#E3C4B2" />
            <FloorLabel x={48} y={134}>SALÓN</FloorLabel>
            <FloorLabel x={628} y={64}>TERRAZA</FloorLabel>
            <FloorLabel x={48} y={734} fill="#9C5F43">ENTRADA · ESPERANDO MESA</FloorLabel>
            {/* Jardineras al fondo de la terraza y del salón */}
            {[640, 720, 800, 880].map((x) => <Planter key={x} x={x} y={44} w={44} d={14} />)}
            {[190, 300, 410, 520].map((y) => <Planter key={y} x={34} y={y} w={14} d={44} />)}
            {/* Barra */}
            <Box x={30} y={40} w={545} d={44} h={34} fill="#E6DFD3" line="#D3C9B8" />
            <FloorLabel x={48} y={68} z={34} fill="#7A6247">BARRA</FloorLabel>
            {[150, 200, 250, 300, 350, 400, 450, 500].map((x) => <Cyl key={x} cx={x} cy={100} r={7} h={18} fill="#D8D0C2" />)}
            {[...tables].sort((p, q) => p.x + p.y - (q.x + q.y)).map((t) => (
              <TableShape key={t.id} t={t} selected={t.id === selected} now={now} mode={seatingParty ? (fits(t) ? "target" : "dim") : null} onSelect={() => pickTable(t)} />
            ))}
            {waiting.length === 0 && <FloorLabel x={330} y={694} size={14}>Nadie espera mesa en este momento</FloorLabel>}
            {waiting.map((w, i) => (
              <WaitingGroup key={w.name} w={w} x={60 + (860 / Math.max(5, waiting.length)) * i} active={seating === w.name} onSelect={() => pickWaiting(w)} />
            ))}
          </svg>
        </div>
        </div>

        <AnimatePresence initial={false}>
          {sel && (
            <motion.aside key="panel" aria-label={`Mesa ${sel.id}`}
              initial={{ width: 0, opacity: 0 }} animate={{ width: 380, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}
              className="absolute inset-y-0 right-0 z-10 max-w-full shrink-0 overflow-hidden border-l border-[#E4E4E0] bg-[#FFFFFF] md:static">
              <div className="flex h-full w-[380px] max-w-[100vw] flex-col">
                <TablePanel t={sel} now={now} update={update} close={() => setSelected(null)} />
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}

const SideLabel = ({ children, className = "" }) => (
  <div className={`mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D83] ${className}`}>{children}</div>
);

function chairs(t) {
  const out = [];
  if (t.shape === "round") {
    const r = (t.seats > 4 ? 40 : 32) + 11;
    for (let i = 0; i < t.seats; i++) {
      const a = (i / t.seats) * Math.PI * 2 - Math.PI / 2 + (t.seats === 4 ? Math.PI / 4 : 0);
      out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, rot: (a * 180) / Math.PI + 90 });
    }
  } else if (t.shape === "square") {
    const d = 43;
    if (t.seats === 2) out.push({ x: -d, y: 0, rot: 90 }, { x: d, y: 0, rot: 90 });
    else out.push({ x: 0, y: -d, rot: 0 }, { x: 0, y: d, rot: 0 }, { x: -d, y: 0, rot: 90 }, { x: d, y: 0, rot: 90 });
  } else {
    const w = t.seats > 6 ? 160 : 124, n = t.seats / 2;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5);
      out.push({ x, y: -41, rot: 0 }, { x, y: 41, rot: 0 });
    }
  }
  return out;
}

/* ── Dibujo isométrico: (x, y) son coordenadas de planta y z la altura ── */
const iso = (x, y, z = 0) => [(x - y) * 0.866, (x + y) * 0.5 - z];
const poly = (...pts) => pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
// Oscurece (amt > 0) o aclara (amt < 0) un color hex para las caras laterales.
function shade(hex, amt) {
  const to = amt < 0 ? 255 : 0, k = Math.abs(amt);
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, "0")).join("")}`;
}

function Box({ x, y, w, d, z0 = 0, h, fill, line, topStroke, dash }) {
  const z = z0 + h, edge = line || shade(fill, 0.12);
  return (
    <g strokeLinejoin="round">
      <polygon points={poly(iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z0), iso(x, y + d, z0))} fill={shade(fill, 0.1)} stroke={edge} strokeWidth="1" />
      <polygon points={poly(iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z0), iso(x + w, y, z0))} fill={shade(fill, 0.2)} stroke={edge} strokeWidth="1" />
      <polygon points={poly(iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z))} fill={fill} stroke={topStroke || edge} strokeWidth={topStroke ? 2.5 : 1} strokeDasharray={dash} style={{ transition: "fill .25s" }} />
    </g>
  );
}

function Cyl({ cx, cy, r, z0 = 0, h, fill, topStroke, dash }) {
  const [sx, sy] = iso(cx, cy, z0 + h), rx = r * 1.2247, ry = r * 0.7071;
  return (
    <g>
      <path d={`M${sx - rx} ${sy} v${h} a${rx} ${ry} 0 0 0 ${rx * 2} 0 v${-h} z`} fill={shade(fill, 0.16)} />
      <ellipse cx={sx} cy={sy} rx={rx} ry={ry} fill={fill} stroke={topStroke || shade(fill, 0.1)} strokeWidth={topStroke ? 2.5 : 1} strokeDasharray={dash} style={{ transition: "fill .25s" }} />
    </g>
  );
}

// Texto acostado sobre el piso, a lo largo del eje x de la planta.
function FloorLabel({ x, y, z = 0, fill = "#8A8D83", size = 12, children }) {
  const [sx, sy] = iso(x, y, z);
  return <text transform={`matrix(0.866 0.5 -0.866 0.5 ${sx} ${sy})`} fill={fill} fontSize={size} letterSpacing="1.5">{children}</text>;
}

function Planter({ x, y, w, d }) {
  const [sx, sy] = iso(x + w / 2, y + d / 2, 16);
  return (
    <g>
      <Box x={x} y={y} w={w} d={d} h={14} fill="#D9D4C9" />
      <circle cx={sx - 9} cy={sy - 6} r="10" fill="#6F8F75" /><circle cx={sx + 8} cy={sy - 5} r="9" fill="#5E7F66" /><circle cx={sx} cy={sy - 13} r="9" fill="#86A58A" />
    </g>
  );
}

// Persona: sombra, cuerpo y cabeza. (sx, sy) es el punto donde se apoya.
function Figure({ sx, sy, fill, seated }) {
  const h = seated ? 13 : 20;
  return (
    <g>
      {!seated && <ellipse cx={sx + 2} cy={sy + 1} rx="8" ry="4" fill="rgba(19,36,26,.14)" />}
      <rect x={sx - 5.5} y={sy - h} width="11" height={h + 2} rx="5.5" fill={fill} stroke="#FFFFFF" strokeWidth="0.8" />
      <circle cx={sx} cy={sy - h - 5.5} r="5" fill={fill} stroke="#FFFFFF" strokeWidth="0.8" />
    </g>
  );
}

function TableShape({ t, selected, now, mode, onSelect }) {
  const s = STATUS[t.status];
  const mins = t.seatedAt ? Math.max(0, Math.round((now - t.seatedAt) / 60000)) : null;
  const w = t.shape === "rect" ? (t.seats > 6 ? 160 : 124) : 62;
  const r = t.seats > 4 ? 40 : 32;
  const sub = t.status === "available" ? `${t.seats} p` : t.status === "arrived" ? "espera" : `${mins}′`;
  const topStroke = mode === "target" ? "#13241A" : selected ? "#13241A" : undefined;
  const dash = mode === "target" ? "6 4" : undefined;
  const occupied = t.status === "seated" || t.status === "bill";
  const seats = chairs(t).map((c, i) => ({ ...c, i })).sort((p, q) => p.x + p.y - (q.x + q.y));
  const seat = (c) => {
    const [px, py] = iso(t.x + c.x, t.y + c.y, 12);
    return (
      <g key={c.i}>
        <Cyl cx={t.x + c.x} cy={t.y + c.y} r={9} h={12} fill={shade(s.fill, -0.3)} />
        {occupied && c.i < t.guests && <Figure sx={px} sy={py} fill="#2F4336" seated />}
      </g>
    );
  };
  const [lx, ly] = iso(t.x, t.y, 26);
  const [hx, hy] = iso(t.x + 10, t.y + 10, 0);
  return (
    <g role="button" tabIndex={0} style={{ cursor: mode === "dim" ? "default" : "pointer", opacity: mode === "dim" ? 0.3 : 1, transition: "opacity .2s" }}
      aria-label={`Mesa ${t.id}, ${s.label}`} aria-pressed={selected}
      onClick={onSelect} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect())}>
      {/* sombra sobre el piso */}
      {t.shape === "round"
        ? <ellipse cx={hx} cy={hy} rx={r * 1.2247} ry={r * 0.7071} fill="rgba(19,36,26,.08)" />
        : <polygon points={poly(iso(t.x - w / 2 + 10, t.y - 21), iso(t.x + w / 2 + 10, t.y - 21), iso(t.x + w / 2 + 10, t.y + 41), iso(t.x - w / 2 + 10, t.y + 41))} fill="rgba(19,36,26,.08)" />}
      {seats.filter((c) => c.x + c.y < 0).map(seat)}
      {t.shape === "round" ? (
        <>
          <Cyl cx={t.x} cy={t.y} r={7} h={20} fill={shade(s.fill, 0.3)} />
          <Cyl cx={t.x} cy={t.y} r={r} z0={20} h={6} fill={s.fill} topStroke={topStroke} dash={dash} />
        </>
      ) : (
        <>
          <Box x={t.x - w / 2 + 18} y={t.y - 9} w={w - 36} d={18} h={20} fill={shade(s.fill, 0.3)} />
          <Box x={t.x - w / 2} y={t.y - 31} w={w} d={62} z0={20} h={6} fill={s.fill} topStroke={topStroke} dash={dash} />
        </>
      )}
      <text x={lx} y={ly + 1} textAnchor="middle" fontSize="16" fontWeight="600" fill={s.text}>{t.id}</text>
      <text x={lx} y={ly + 13} textAnchor="middle" fontSize="10" fill={s.text} opacity="0.8">{sub}</text>
      {seats.filter((c) => c.x + c.y >= 0).map(seat)}
    </g>
  );
}

function WaitingGroup({ w, x, active, onSelect }) {
  const late = w.quoted && w.mins > w.quoted;
  const fill = w.table ? "#C08A66" : "#13241A"; // cobre: con reserva (igual que "Llegaron") · verde: sin reserva
  const shown = Math.min(w.pax, 8);
  // De pie en dos filas, de atrás hacia adelante.
  const people = Array.from({ length: shown }, (_, j) => ({ px: x + 14 + Math.floor(j / 2) * 22 + (j % 2) * 6, py: 668 + (j % 2) * 24 }))
    .sort((p, q) => p.px + p.py - (q.px + q.py));
  const span = 14 + Math.ceil(shown / 2) * 22 + 8;
  const [cx, cy] = iso(x + span / 2, 681, 0);
  const name = w.name.length > 17 ? `${w.name.slice(0, 16)}…` : w.name;
  const tagW = Math.max(112, name.length * 6.6 + 44);
  return (
    <g role="button" tabIndex={0} style={{ cursor: "pointer" }} aria-pressed={active}
      aria-label={`${w.name}, ${w.pax} personas, esperan hace ${w.mins} minutos${w.table ? `, mesa ${w.table} lista` : ", sin reserva"}`}
      onClick={onSelect} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect())}>
      <polygon points={poly(iso(x, 656), iso(x + span, 656), iso(x + span, 706), iso(x, 706))} strokeLinejoin="round"
        fill={active ? "#F1F4F1" : "rgba(0,0,0,0)"} stroke={active ? "#13241A" : "#E9D6CA"} strokeWidth={active ? 2 : 1} strokeDasharray={active ? undefined : "4 4"} />
      {people.map((q, j) => { const [sx, sy] = iso(q.px, q.py); return <Figure key={j} sx={sx} sy={sy} fill={fill} />; })}
      {/* etiqueta flotante sobre el grupo */}
      <line x1={cx} y1={cy - 34} x2={cx} y2={cy - 46} stroke="#13241A" strokeWidth="1" />
      <rect x={cx - tagW / 2} y={cy - 82} width={tagW} height="36" rx="4" fill="#FFFFFF" stroke={active ? "#13241A" : "#D9D9D4"} strokeWidth={active ? 2 : 1} />
      <text x={cx} y={cy - 67} textAnchor="middle" fontSize="12" fontWeight="600" fill="#13241A">{name} <tspan fill={late ? "#9C5F43" : "#6C7067"} fontWeight={late ? 700 : 500}>· {w.mins}′</tspan></text>
      <text x={cx} y={cy - 53} textAnchor="middle" fontSize="10.5" fill="#6C7067">{w.pax} pers. · {w.table ? `Mesa ${w.table} lista` : "sin reserva"}</text>
    </g>
  );
}

function TablePanel({ t, now, update, close }) {
  const [cat, setCat] = useState("Entradas");
  const [pax, setPax] = useState(Math.min(2, t.seats));
  useEffect(() => setPax(Math.min(2, t.seats)), [t.id]);
  const s = STATUS[t.status];
  const min = (ts) => Math.max(0, Math.round((now - ts) / 60000));
  const subtotal = t.order.reduce((a, l) => a + l.price * l.qty, 0);
  const service = subtotal * 0.1, iva = subtotal * 0.15;
  const pending = t.order.filter((l) => !l.sent).reduce((a, l) => a + l.qty, 0);

  const add = (name, p) => update(t.id, (x) => {
    const i = x.order.findIndex((l) => l.name === name && !l.sent);
    const order = i >= 0 ? x.order.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l)) : [...x.order, { name, price: p, qty: 1, sent: false }];
    return { ...x, order };
  });
  const step = (idx, d) => update(t.id, (x) => ({ ...x, order: x.order.map((l, j) => (j === idx ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0) }));
  const send = () => update(t.id, (x) => ({ ...x, order: x.order.map((l) => ({ ...l, sent: true })), firstAt: x.firstAt || Date.now(), lastAt: Date.now() }));
  const seat = (guests) => update(t.id, (x) => ({ ...x, status: "seated", guests, waiter: x.waiter || "Camila", party: x.party || "Mesa sin reserva", seatedAt: Date.now(), firstAt: null, lastAt: null, order: [] }));
  const free = () => { update(t.id, (x) => ({ ...x, status: "available", guests: 0, party: null, order: [], seatedAt: null, firstAt: null, lastAt: null })); close(); };

  return (
    <>
      <div className="flex items-start justify-between gap-3 border-b border-[#E4E4E0] px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h2 className="th-display text-[28px] leading-none text-[#13241A]">Mesa {t.id}</h2>
            <span className="rounded px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: s.fill, color: s.text }}>{s.label}</span>
          </div>
          <div className="mt-1.5 truncate text-[12.5px] text-[#565A52]">
            {t.status === "available" ? `${t.seats} puestos` : `${t.party} · ${t.guests} pers.${t.waiter ? ` · atiende ${t.waiter}` : ""}`}
          </div>
        </div>
        <button onClick={close} aria-label="Cerrar panel" className="rounded p-1.5 text-[#6C7067] transition-colors hover:bg-[#E4E4E0] hover:text-[#13241A]"><X size={18} /></button>
      </div>

      {t.status === "available" && (
        <div className="flex flex-col gap-4 p-5">
          <p className="text-[13px] leading-relaxed text-[#565A52]">La mesa está libre. Indica cuántas personas se sientan para abrir la cuenta.</p>
          <div className="flex items-center justify-between rounded-md border border-[#E4E4E0] px-4 py-3">
            <span className="text-[13px]">Comensales</span>
            <div className="flex items-center gap-4">
              <IconBtn label="Quitar comensal" onClick={() => setPax(Math.max(1, pax - 1))}><Minus size={14} /></IconBtn>
              <span className="w-5 text-center text-[16px] font-semibold text-[#13241A]">{pax}</span>
              <IconBtn label="Añadir comensal" onClick={() => setPax(Math.min(t.seats, pax + 1))}><Plus size={14} /></IconBtn>
            </div>
          </div>
          <PrimaryBtn onClick={() => seat(pax)}><Users size={15} /> Sentar {pax} {pax === 1 ? "persona" : "personas"}</PrimaryBtn>
        </div>
      )}

      {t.status === "arrived" && (
        <div className="flex flex-col gap-4 p-5">
          <p className="text-[13px] leading-relaxed text-[#565A52]">{t.party} llegó hace {min(t.seatedAt)} min con reserva para {t.guests}. La mesa está montada.</p>
          <PrimaryBtn onClick={() => seat(t.guests)}><Check size={15} /> Sentar y abrir cuenta</PrimaryBtn>
        </div>
      )}

      {(t.status === "seated" || t.status === "bill") && (
        <>
          <div className="th-scroll min-h-0 flex-1 overflow-y-auto">
            {/* Tiempos */}
            <div className="grid grid-cols-3 gap-px border-b border-[#E4E4E0] bg-[#E4E4E0]">
              {[
                ["Sentados", `${min(t.seatedAt)} min`],
                ["Primera orden", t.firstAt ? `a los ${Math.max(1, Math.round((t.firstAt - t.seatedAt) / 60000))} min` : "sin orden"],
                ["Última comanda", t.lastAt ? `hace ${min(t.lastAt)} min` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="bg-[#FFFFFF] px-4 py-3">
                  <div className="flex items-center gap-1 text-[10.5px] uppercase tracking-[0.06em] text-[#8A8D83]"><Clock size={10} />{k}</div>
                  <div className="mt-1 text-[13.5px] font-semibold text-[#13241A]">{v}</div>
                </div>
              ))}
            </div>
            {t.lastAt && min(t.lastAt) >= 25 && t.status === "seated" && (
              <div className="border-b border-[#E4E4E0] px-5 py-2 text-[12px] text-[#9C5F43]">Sin atención hace {min(t.lastAt)} min. Conviene pasar por la mesa.</div>
            )}

            {/* Cuenta */}
            <ul className="px-5 py-3">
              {t.order.length === 0 && <li className="py-6 text-center text-[13px] text-[#6C7067]">Cuenta abierta, sin productos. Agrega desde la carta.</li>}
              {t.order.map((l, i) => (
                <li key={`${l.name}-${l.sent}`} className="flex items-center gap-3 border-b border-[#EEEEEA] py-2 text-[13px] last:border-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{l.name}</span>
                    {!l.sent && <span className="text-[11px] text-[#9C5F43]">Por enviar a cocina</span>}
                  </span>
                  {l.sent ? <span className="w-[74px] text-center text-[#565A52]">× {l.qty}</span> : (
                    <span className="flex w-[74px] items-center justify-between">
                      <IconBtn small label={`Quitar ${l.name}`} onClick={() => step(i, -1)}><Minus size={12} /></IconBtn>
                      <span className="font-semibold">{l.qty}</span>
                      <IconBtn small label={`Añadir ${l.name}`} onClick={() => step(i, 1)}><Plus size={12} /></IconBtn>
                    </span>
                  )}
                  <span className="w-[68px] text-right text-[#13241A]">{usd(l.price * l.qty)}</span>
                </li>
              ))}
            </ul>

            {/* Agregar rápido */}
            {t.status === "seated" && (
              <div className="border-t border-[#E4E4E0] px-5 py-4">
                <div className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D83]">Agregar a la orden</div>
                <div className="th-scroll -mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-1">
                  {Object.keys(MENU).map((c) => (
                    <button key={c} onClick={() => setCat(c)}
                      className={`shrink-0 rounded px-2.5 py-1.5 text-[12px] font-medium transition-colors ${cat === c ? "bg-[#13241A] text-[#FFFFFF]" : "text-[#565A52] hover:bg-[#E4E4E0]"}`}>{c}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MENU[cat].map(([name, p]) => (
                    <button key={name} onClick={() => add(name, p)}
                      className="flex min-h-[54px] flex-col justify-between rounded-md border border-[#E4E4E0] px-2.5 py-2 text-left transition-colors hover:border-[#9FB0A0] hover:bg-[#F1F4F1] active:bg-[#E4E4E0]">
                      <span className="text-[12.5px] leading-tight">{name}</span>
                      <span className="text-[11.5px] text-[#6C7067]">{usd(p)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Totales */}
          <div className="border-t border-[#E4E4E0] bg-[#FFFFFF] px-5 py-4">
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-[12.5px] text-[#565A52]">
              <dt>Subtotal</dt><dd className="text-right">{usd(subtotal)}</dd>
              <dt>Servicio 10 %</dt><dd className="text-right">{usd(service)}</dd>
              <dt>IVA 15 %</dt><dd className="text-right">{usd(iva)}</dd>
              <dt className="pt-1.5 text-[14px] font-semibold text-[#13241A]">Total</dt><dd className="pt-1.5 text-right text-[16px] font-semibold text-[#13241A]">{usd(subtotal + service + iva)}</dd>
            </dl>
            <div className="mt-3.5 flex gap-2">
              {t.status === "seated" ? (
                <>
                  <PrimaryBtn disabled={!pending} onClick={send}><Send size={14} /> Enviar a cocina{pending ? ` (${pending})` : ""}</PrimaryBtn>
                  <GhostBtn disabled={!t.order.length || pending > 0} onClick={() => update(t.id, (x) => ({ ...x, status: "bill" }))}><Receipt size={14} /> Pedir cuenta</GhostBtn>
                </>
              ) : (
                <>
                  <PrimaryBtn onClick={free}><Check size={14} /> Registrar pago y liberar</PrimaryBtn>
                  <GhostBtn onClick={() => update(t.id, (x) => ({ ...x, status: "seated" }))}>Reabrir</GhostBtn>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

const IconBtn = ({ children, label, onClick, small }) => (
  <button aria-label={label} onClick={onClick} className={`flex items-center justify-center rounded border border-[#D3D9D3] text-[#13241A] transition-colors hover:bg-[#E4E4E0] ${small ? "h-6 w-6" : "h-8 w-8"}`}>{children}</button>
);
const PrimaryBtn = ({ children, ...p }) => (
  <button {...p} className="flex flex-1 items-center justify-center gap-2 rounded-[3px] bg-[#13241A] px-3 py-2.5 text-[13px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#20372A] disabled:cursor-not-allowed disabled:bg-[#E4E4E0] disabled:text-[#8A8D83]">{children}</button>
);
const GhostBtn = ({ children, ...p }) => (
  <button {...p} className="flex items-center justify-center gap-2 rounded-md border border-[#D3D9D3] px-3 py-2.5 text-[13px] font-medium text-[#13241A] transition-colors hover:bg-[#E4E4E0] disabled:cursor-not-allowed disabled:text-[#B5B2A6] disabled:hover:bg-transparent">{children}</button>
);

/* ───────────── Vista 2 · Insights ───────────── */
const HOURS = ["12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "00", "01"];
const CURVE = [0.05, 0.09, 0.1, 0.07, 0.04, 0.03, 0.04, 0.07, 0.11, 0.13, 0.11, 0.08, 0.05, 0.03];
const SUNDAY = [0.16, 0.22, 0.24, 0.18, 0.11, 0.06, 0.03];
const DAYS = [
  { d: "Mié", total: 5200, lv: [5, 4, 5, 3] }, { d: "Jue", total: 6800, lv: [6, 4, 6, 4] },
  { d: "Vie", total: 9400, lv: [7, 5, 9, 6] }, { d: "Sáb", total: 11200, lv: [8, 6, 10, 7] },
  { d: "Dom", total: 6100, lv: [7, 7, 7, 7], sunday: true },
];
const SALES_PER_LABOR_HOUR = 110;
const ppl = (n) => `${n} ${n === 1 ? "persona" : "personas"}`;

function forecast(day) {
  const curve = day.sunday ? SUNDAY : CURVE;
  return curve.map((c, i) => {
    const ventas = Math.round(day.total * c);
    const recomendado = Math.max(3, Math.round(ventas / SALES_PER_LABOR_HOUR));
    const programado = day.lv[i < 5 ? 0 : i < 7 ? 1 : i < 12 ? 2 : 3];
    return { h: `${HOURS[i]}h`, ventas, recomendado, programado };
  });
}

function InsightsView() {
  const today = new Date().getDay(); // 0 dom … 6 sáb
  const [dayIx, setDayIx] = useState(today === 0 ? 4 : today >= 3 ? today - 3 : 0);
  const data = useMemo(() => forecast(DAYS[dayIx]), [dayIx]);
  const prog = data.reduce((s, r) => s + r.programado, 0), rec = data.reduce((s, r) => s + r.recomendado, 0);
  const over = data.reduce((s, r) => s + Math.max(0, r.programado - r.recomendado), 0);
  const under = data.reduce((s, r) => s + Math.max(0, r.recomendado - r.programado), 0);
  const worstOver = data.reduce((a, r) => (r.programado - r.recomendado > a.programado - a.recomendado ? r : a));
  const worstUnder = data.reduce((a, r) => (r.recomendado - r.programado > a.recomendado - a.programado ? r : a));

  // P&L "en vivo": las ventas avanzan cada pocos segundos
  const [pl, setPl] = useState({ ventas: 4812.5, alimentos: 1150.2, bebidas: 360.9, labor: 1337.9, tick: 0 });
  useEffect(() => {
    const t = setInterval(() => setPl((p) => {
      const add = 18 + ((p.tick * 37) % 47);
      return { ventas: p.ventas + add, alimentos: p.alimentos + add * (0.2 + ((p.tick * 13) % 9) / 100), bebidas: p.bebidas + add * 0.075, labor: p.labor + 6.4, tick: p.tick + 1 };
    }), 3500);
    return () => clearInterval(t);
  }, []);
  const food = ((pl.alimentos + pl.bebidas) / pl.ventas) * 100, labor = (pl.labor / pl.ventas) * 100, opex = 0.245 * pl.ventas;
  const util = pl.ventas - pl.alimentos - pl.bebidas - pl.labor - opex;

  const kpis = [
    { k: "Ventas de hoy", v: usd0(pl.ventas), note: "68 % del pronóstico del día", ok: true },
    { k: "Food cost", v: pct(food), note: "Meta 30,0 % · alimentos y bebidas", ok: food <= 30 },
    { k: "Labor cost", v: pct(labor), note: "Meta 28,0 %", ok: labor <= 28 },
    { k: "Prime cost", v: pct(food + labor), note: "Meta máx. 60,0 %", ok: food + labor <= 60 },
  ];
  const rows = [["Ventas netas", pl.ventas], ["Costo de alimentos", -pl.alimentos], ["Costo de bebidas", -pl.bebidas], ["Mano de obra", -pl.labor], ["Gastos operativos", -opex], ["Utilidad operativa", util]];

  return (
    <div className="th-scroll h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-5 p-5">
        {/* P&L */}
        <section aria-label="Indicadores en tiempo real" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#E4E4E0] lg:grid-cols-4">
          {kpis.map((x) => (
            <div key={x.k} className="bg-[#FFFFFF] px-5 py-4">
              <div className="text-[12px] text-[#6A6F6A]">{x.k}</div>
              <div className="th-display mt-1 text-[34px] leading-none text-[#13241A]" style={{ fontVariantNumeric: "tabular-nums lining-nums" }}>{x.v}</div>
              <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[#6A6F6A]">
                <i className={`h-1.5 w-1.5 rounded-full ${x.ok ? "bg-[#5F8A6E]" : "bg-[#B5745A]"}`} />{x.ok ? "En meta" : "Sobre meta"} · {x.note}
              </div>
            </div>
          ))}
        </section>

        <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
          {/* Demanda y staffing */}
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Demanda prevista y personal</CardTitle>
                <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Ventas por hora frente a personas en turno. Modelo con historial, clima y eventos de la zona.</p>
              </div>
              <div className="flex rounded-md border border-[#E4E4E0] p-0.5" role="tablist" aria-label="Día">
                {DAYS.map((d, i) => (
                  <button key={d.d} role="tab" aria-selected={i === dayIx} onClick={() => setDayIx(i)}
                    className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${i === dayIx ? "bg-[#13241A] text-[#F3F3F1]" : "text-[#5C6059] hover:bg-[#F1F4F1]"}`}>{d.d}</button>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-[#5C6059]">
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#DDD6CA]" />Ventas previstas</span>
              <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-[#9C5F43]" />Personal programado</span>
              <span className="flex items-center gap-1.5"><i className="h-0 w-4 border-t-2 border-dashed border-[#13241A]" />Personal recomendado</span>
            </div>
            <div className="mt-2 h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#EEEEEA" />
                  <XAxis dataKey="h" tickLine={false} axisLine={{ stroke: "#D9D9D4" }} tick={{ fill: "#6A6F6A", fontSize: 11 }} />
                  <YAxis yAxisId="v" width={46} tickLine={false} axisLine={false} tick={{ fill: "#6A6F6A", fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                  <YAxis yAxisId="p" orientation="right" width={28} tickLine={false} axisLine={false} allowDecimals={false} domain={[0, "dataMax + 2"]} tick={{ fill: "#6A6F6A", fontSize: 11 }} />
                  <Tooltip cursor={{ fill: "rgba(26,46,37,.05)" }} contentStyle={{ background: "#FFFFFF", border: "1px solid #D9D9D4", borderRadius: 6, fontSize: 12, boxShadow: "none" }}
                    formatter={(v, n) => (n === "ventas" ? [usd0(v), "Ventas previstas"] : [`${v} personas`, n === "programado" ? "Programado" : "Recomendado"])} />
                  <Bar yAxisId="v" dataKey="ventas" fill="#DDD6CA" radius={[3, 3, 0, 0]} maxBarSize={30} />
                  <Line yAxisId="p" type="stepAfter" dataKey="programado" stroke="#9C5F43" strokeWidth={2} dot={false} />
                  <Line yAxisId="p" type="stepAfter" dataKey="recomendado" stroke="#13241A" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 grid gap-px overflow-hidden rounded-md border border-[#E4E4E0] bg-[#E4E4E0] sm:grid-cols-[auto_auto_1fr]">
              <Stat k="Horas programadas" v={`${prog} h`} sub={`Recomendadas ${rec} h`} />
              <Stat k="Riesgo de hora extra" v={`${under} h`} sub={`${over} h sobran en horas valle`} />
              <div className="bg-white px-4 py-3 text-[12.5px] leading-relaxed text-[#3B4039]">
                <b className="font-semibold text-[#13241A]">Ajuste sugerido.</b>{" "}
                {under > 0
                  ? <>A las {worstOver.h} sobran {ppl(worstOver.programado - worstOver.recomendado)} y a las {worstUnder.h} {worstUnder.recomendado - worstUnder.programado === 1 ? "falta" : "faltan"} {ppl(worstUnder.recomendado - worstUnder.programado)}. Retrasar entradas cubre el pico sin horas extra, y recortar el resto del valle ahorra cerca de {usd0(Math.max(0, over - under) * 4.1 + under * 6.4)} en el día.</>
                  : <>El turno cubre toda la demanda. A las {worstOver.h} sobran {ppl(worstOver.programado - worstOver.recomendado)}; recortar esas {over} h ahorra cerca de {usd0(over * 4.1)}.</>}
              </div>
            </div>
          </Card>

          {/* P&L detalle */}
          <Card>
            <CardTitle>Ganancias y pérdidas del día</CardTitle>
            <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Se actualiza con cada cuenta cerrada y cada recepción de inventario.</p>
            <table className="mt-4 w-full text-[13px]">
              <tbody>
                {rows.map(([k, v], i) => {
                  const last = i === rows.length - 1;
                  return (
                    <tr key={k} className={last ? "border-t border-[#13241A] font-semibold text-[#13241A]" : "border-t border-[#EEEEEA] first:border-0"}>
                      <td className="py-2.5">{k}</td>
                      <td className="w-[90px] py-2.5">
                        <div className="h-1.5 rounded bg-[#EEEEEA]"><div className="h-1.5 rounded transition-[width] duration-700" style={{ width: `${Math.min(100, (Math.abs(v) / pl.ventas) * 100)}%`, background: last ? "#13241A" : v < 0 ? "#B9A88C" : "#8FA590" }} /></div>
                      </td>
                      <td className="w-[62px] py-2.5 text-right text-[12px] text-[#6A6F6A]">{pct((Math.abs(v) / pl.ventas) * 100)}</td>
                      <td className="w-[96px] py-2.5 text-right">{v < 0 ? "−" : ""}{usd0(Math.abs(v))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-4 border-t border-[#EEEEEA] pt-3 text-[12px] leading-relaxed text-[#5C6059]">
              El costo de alimentos sube 1,4 puntos frente al miércoles pasado. La causa principal es la merma de proteína en parrilla que registró la cámara de descarte (ver Cámaras).
            </p>
          </Card>
        </div>

      </div>
    </div>
  );
}

const Card = ({ children }) => <section className="rounded-lg border border-[#E4E4E0] bg-[#FFFFFF] p-5">{children}</section>;
const CardTitle = ({ children }) => <h2 className="th-display text-[22px] text-[#13241A]">{children}</h2>;
const Stat = ({ k, v, sub }) => (
  <div className="bg-[#FFFFFF] px-4 py-3">
    <div className="text-[11.5px] text-[#6A6F6A]">{k}</div>
    <div className="mt-0.5 text-[17px] font-semibold text-[#13241A]">{v}</div>
    <div className="text-[11.5px] text-[#6A6F6A]">{sub}</div>
  </div>
);

/* ───────────── Vista 3 · Agente de voz ───────────── */
const CALL = [
  { who: "a", t: "0:02", text: "TreeHouse Cumbayá, buenas tardes. ¿Le ayudo con una reserva?" },
  { who: "c", t: "0:07", text: "Hola, buenas tardes. Sí, quiero una mesa para este sábado en la noche." },
  { who: "a", t: "0:12", text: "Claro que sí. ¿Para cuántas personas?" },
  { who: "c", t: "0:15", text: "Somos cuatro. A las ocho, si se puede en la terraza." },
  { who: "s", t: "0:19", text: "Disponibilidad verificada · Terraza · sáb 12 dic, 20:00 · Mesa 14 libre para 4" },
  { who: "a", t: "0:21", text: "Perfecto, tengo mesa en la terraza a las ocho de la noche. ¿A nombre de quién?" },
  { who: "c", t: "0:27", text: "Daniela Paredes. Es nuestro aniversario." },
  { who: "s", t: "0:31", text: "Reserva RS-1212 creada · Mesa 14 · Terraza · sáb 12 dic, 20:00 · 4 personas" },
  { who: "s", t: "0:32", text: "Confirmación enviada por WhatsApp" },
  { who: "a", t: "0:33", text: "Listo, Daniela, su mesa para cuatro queda reservada el sábado a las ocho de la noche, y anoto el aniversario. Le llega la confirmación por WhatsApp. Que tenga un lindo día." },
  { who: "c", t: "0:44", text: "Muchas gracias, igualmente." },
];
const FIELDS = [
  { k: "Intención", v: "Reserva de mesa", at: 2 },
  { k: "Fecha", v: "Sábado 12 de diciembre", at: 2 },
  { k: "Personas", v: "4", at: 4 },
  { k: "Hora", v: "20:00", at: 4 },
  { k: "Zona y mesa", v: "Terraza · Mesa 14", at: 5 },
  { k: "Nombre", v: "Daniela Paredes", at: 7 },
  { k: "Ocasión", v: "Aniversario", at: 7 },
  { k: "Confirmación", v: "Enviada por WhatsApp", at: 9 },
];
const BOOKED_AT = 8;

function VoiceView({ onBooked, onLiveReservation, goFloor }) {
  const [mode, setMode] = useState("demo");
  const [configured, setConfigured] = useState(null); // null: sin servidor · false: falta la key · true: listo
  useEffect(() => {
    fetch(`${API_BASE}/api/health`).then((r) => r.json()).then((h) => { setConfigured(Boolean(h.voiceConfigured)); if (h.voiceConfigured) setMode("live"); }).catch(() => setConfigured(null));
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-[#E4E4E0] bg-[#FFFFFF] px-6 py-2">
        <div className="flex rounded-md border border-[#E4E4E0] p-0.5" role="tablist" aria-label="Modo">
          {[["live", "Llamada en vivo"], ["demo", "Llamada de ejemplo"]].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
              className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${mode === id ? "bg-[#13241A] text-[#F3F3F1]" : "text-[#5C6059] hover:bg-[#F1F4F1]"}`}>{label}</button>
          ))}
        </div>
        <span className="text-[12px] text-[#6A6F6A]">
          {configured === true ? "AssemblyAI conectado: habla con el agente desde el micrófono." : configured === false ? "Falta ASSEMBLYAI_API_KEY en el servidor para la llamada en vivo." : "La llamada en vivo necesita el servidor de tokens; esta página no lo tiene conectado."}
        </span>
      </div>
      <div className="min-h-0 flex-1">
        {mode === "live"
          ? <LiveCall configured={configured === true} onReservation={onLiveReservation} goFloor={goFloor} />
          : <DemoCall onBooked={onBooked} goFloor={goFloor} />}
      </div>
    </div>
  );
}

function DemoCall({ onBooked, goFloor }) {
  const [step, setStep] = useState(CALL.length);
  const [playing, setPlaying] = useState(false);
  const endRef = useRef(null);
  useEffect(() => {
    if (!playing) return;
    if (step >= CALL.length) { setPlaying(false); return; }
    const next = CALL[step];
    const t = setTimeout(() => setStep((s) => s + 1), next.who === "s" ? 700 : 900 + Math.min(1800, next.text.length * 9));
    return () => clearTimeout(t);
  }, [playing, step]);
  useEffect(() => { onBooked(step >= BOOKED_AT); }, [step]);
  useEffect(() => { if (playing) endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [step, playing]);
  const replay = () => { setStep(0); setPlaying(true); };
  const booked = step >= BOOKED_AT;
  const clock = step === 0 ? "0:00" : CALL[step - 1].t;

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      {/* Transcripción */}
      <section className="flex min-h-[440px] min-w-0 flex-1 flex-col lg:min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E0] px-6 py-3">
          <div className="flex items-center gap-3 text-[12.5px] text-[#5C6059]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#13241A] text-[#F3F3F1]"><PhoneCall size={14} strokeWidth={1.6} /></span>
            <span>
              <span className="block font-semibold text-[#13241A]">Llamada entrante · +593 9•• ••• 471</span>
              <span>{playing ? "En curso" : step >= CALL.length ? "Finalizada" : "En pausa"} · {clock} de 0:44 · atendida por el agente de reservas</span>
            </span>
          </div>
          <button onClick={replay} className="flex items-center gap-2 rounded-md border border-[#DDD6CA] bg-[#FFFFFF] px-3 py-2 text-[12.5px] font-medium text-[#13241A] transition-colors hover:bg-[#F1F4F1]">
            {playing ? <RotateCcw size={14} /> : <Play size={14} />} {playing ? "Reiniciar" : "Reproducir la llamada"}
          </button>
        </div>
        <div className="th-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <ol className="mx-auto flex max-w-[680px] flex-col gap-3">
            {CALL.slice(0, step).map((m, i) => (
              <motion.li key={i} initial={playing ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
                className={m.who === "s" ? "flex justify-center" : `flex ${m.who === "c" ? "justify-end" : "justify-start"}`}>
                {m.who === "s" ? (
                  <span className="flex items-center gap-2 rounded border border-[#D9D9D4] px-3 py-1.5 text-[11.5px] text-[#5C6059]"><Check size={12} className="text-[#5F8A6E]" /> {m.text}</span>
                ) : (
                  <div className={`max-w-[84%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed ${m.who === "a" ? "bg-[#13241A] text-[#F3F3F1]" : "border border-[#E4E4E0] bg-[#FFFFFF] text-[#13241A]"}`}>
                    <div className={`mb-1 text-[11px] ${m.who === "a" ? "text-[#C9D2C7]" : "text-[#8A8D85]"}`}>{m.who === "a" ? "Agente TreeHouse" : "Cliente"} · {m.t}</div>
                    {m.text}
                  </div>
                )}
              </motion.li>
            ))}
            {playing && step < CALL.length && CALL[step].who !== "s" && (
              <li className={`flex ${CALL[step].who === "c" ? "justify-end" : "justify-start"} text-[12px] text-[#8A8D85]`}>{CALL[step].who === "a" ? "El agente está hablando…" : "El cliente está hablando…"}</li>
            )}
            <li ref={endRef} aria-hidden="true" />
          </ol>
        </div>
      </section>

      {/* Datos extraídos */}
      <aside className="th-scroll flex w-full shrink-0 flex-col gap-5 border-t border-[#E4E4E0] bg-[#FFFFFF] p-5 lg:w-[340px] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div>
          <h2 className="th-display text-[22px] text-[#13241A]">Lo que entendió el agente</h2>
          <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Los campos se llenan mientras avanza la llamada.</p>
        </div>
        <dl className="flex flex-col">
          {FIELDS.map((f) => {
            const on = step >= f.at;
            return (
              <div key={f.k} className="grid grid-cols-[104px_1fr] gap-3 border-t border-[#EEEEEA] py-2.5 text-[12.5px] first:border-0">
                <dt className="text-[#6A6F6A]">{f.k}</dt>
                <dd className={`transition-colors duration-500 ${on ? "font-medium text-[#13241A]" : "text-[#B4B0A4]"}`}>{on ? f.v : "Pendiente"}</dd>
              </div>
            );
          })}
        </dl>
        <div className={`rounded-md border p-4 transition-colors duration-500 ${booked ? "border-[#13241A] bg-[#13241A] text-[#F3F3F1]" : "border-dashed border-[#DDD6CA] text-[#8A8D85]"}`}>
          {booked ? (
            <>
              <div className="flex items-center gap-2 text-[13px] font-semibold"><CalendarDays size={15} strokeWidth={1.6} /> Reserva {EVENT.id} confirmada</div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#D5DCD2]">Mesa {EVENT.table} en la {EVENT.space.toLowerCase()}, {EVENT.date.toLowerCase()} a las {EVENT.time}, para {EVENT.pax} personas. El salón ya la ve en sus reservas.</p>
              <div className="mt-3 flex items-center gap-2 rounded bg-[#20372A] px-2.5 py-2 text-[11.5px] text-[#E6DFD3]"><Check size={13} className="shrink-0" /> Confirmación enviada por WhatsApp</div>
              <button onClick={goFloor} className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-[#FFFFFF] px-3 py-2 text-[12.5px] font-semibold text-[#13241A] transition-colors hover:bg-[#F1F4F1]">Ver en Salón <ArrowRight size={14} /></button>
            </>
          ) : (
            <div className="text-[12.5px]">La reserva aparecerá aquí cuando el agente la cree.</div>
          )}
        </div>
      </aside>
    </div>
  );
}
