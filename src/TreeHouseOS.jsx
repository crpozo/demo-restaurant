import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowRight, BarChart3, CalendarDays, Camera, Check, Clock, LayoutGrid, Link2, Minus,
  PhoneCall, Play, Plus, Receipt, RotateCcw, Send, ShieldCheck, Users, X,
} from "lucide-react";
import {
  Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import LiveCall from "./voice/LiveCall.jsx";
import { API_BASE } from "./voice/agentConfig.js";

/* TreeHouse OS — prototipo de demostración. Todos los datos son de prueba.
   Paleta tomada de las cartas de TreeHouse: verde salvia #425244 · crema #FCF9F4 · beige #E0D2BC · cobre #98673D · tinta #1B1F1B */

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
  available: { label: "Disponible", fill: "#DDD6C6", text: "#55594F" },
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
const EVENT = { id: "EV-1219", date: "Sáb 19 dic", time: "19:30", name: "Constructora Ilaló", contact: "Daniela Paredes", pax: 50, space: "Terraza", menu: "menú Fuego", total: 3000, deposit: 900 };

/* ───────────── Shell ───────────── */
const NAV = [
  { id: "floor", label: "Salón", title: "Salón y cuentas", icon: LayoutGrid },
  { id: "insights", label: "Insights", title: "Insights y backoffice", icon: BarChart3 },
  { id: "voice", label: "Agente", title: "Agente de voz", icon: PhoneCall },
];

export default function TreeHouseOS() {
  const [activeTab, setActiveTab] = useState("floor");
  const [eventBooked, setEventBooked] = useState(true);
  const [liveEvents, setLiveEvents] = useState([]); // reservas creadas por el agente en llamadas en vivo
  const events = [...liveEvents, ...(eventBooked ? [EVENT] : [])];
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  const dark = false;
  const current = NAV.find((n) => n.id === activeTab);
  const rawDate = now.toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long" });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const timeLabel = now.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <MotionConfig reducedMotion="user">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Montserrat:wght@400;500;600;700&display=swap');
        .th-root { font-family: 'Montserrat', ui-sans-serif, system-ui, sans-serif; font-variant-numeric: tabular-nums; color-scheme: light; }
        .th-display { font-family: 'Cormorant Garamond', 'Iowan Old Style', Georgia, serif; font-weight: 600; letter-spacing: 0; }
        .th-root button:focus-visible, .th-root [role="button"]:focus-visible { outline: 2px solid #98673D; outline-offset: 2px; }
        .th-scroll::-webkit-scrollbar { width: 8px; height: 8px; } .th-scroll::-webkit-scrollbar-thumb { background: #gba(66,82,68,.3); border-radius: 8px; }
      `}</style>
      <div className="th-root flex h-full min-h-[560px] w-full bg-[#F6F1E8] text-[#1B1F1B]">
        {/* Sidebar */}
        <nav aria-label="Módulos" className="flex w-[68px] shrink-0 flex-col items-center gap-1 border-r border-[#DDE3D8] bg-[#EEF1EA] py-4">
          <div className="th-display mb-5 text-[24px] leading-none text-[#2B372D]" title="TreeHouse Cumbayá">TH</div>
          {NAV.map(({ id, label, icon: Icon }) => {
            const on = id === activeTab;
            return (
              <button key={id} onClick={() => setActiveTab(id)} aria-current={on ? "page" : undefined}
                className={`flex w-[56px] flex-col items-center gap-1 rounded-md py-2.5 text-[10.5px] font-medium transition-colors duration-200 ${on ? "bg-[#425244] text-[#FCF9F4]" : "text-[#5F6B61] hover:bg-[#DDE3D8] hover:text-[#2B372D]"}`}>
                <Icon size={18} strokeWidth={1.6} />
                {label}
              </button>
            );
          })}
          <div className="mt-auto flex h-8 w-8 items-center justify-center rounded-full bg-[#E0D2BC] text-[11px] font-semibold text-[#2B372D]" title="Camila Rosero · Jefa de salón">CR</div>
        </nav>

        {/* Header + contenido */}
        <div className={`flex min-w-0 flex-1 flex-col transition-colors duration-300 ${dark ? "bg-[#111C17]" : "bg-[#F6F1E8]"}`}>
          <header className={`flex h-14 shrink-0 items-center justify-between gap-4 border-b px-5 transition-colors duration-300 ${dark ? "border-[#24392F] text-[#E8E4D9]" : "border-[#E3DACA] text-[#1B1F1B]"}`}>
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="th-display truncate text-[25px]">{current.title}</h1>
              <span className={`hidden text-[12px] sm:inline ${dark ? "text-[#8FA096]" : "text-[#6B6F68]"}`}>TreeHouse Cumbayá</span>
            </div>
            <div className={`flex shrink-0 items-center gap-4 text-[12px] ${dark ? "text-[#A9B4AD]" : "text-[#5C6059]"}`}>
              <span className={`hidden rounded border px-2 py-0.5 text-[11px] md:inline ${dark ? "border-[#2F4A3D]" : "border-[#D9CFBB]"}`}>Datos de demostración</span>
              <span className="hidden lg:inline">{dateLabel}</span>
              <span className="font-semibold">{timeLabel}</span>
            </div>
          </header>
          <div className="relative min-h-0 flex-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={activeTab} className="absolute inset-0"
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
                {activeTab === "floor" && <FloorView events={events} />}
                {activeTab === "insights" && <InsightsView />}
                {activeTab === "voice" && <VoiceView onBooked={setEventBooked} onLiveReservation={(r) => setLiveEvents((l) => [r, ...l])} goFloor={() => setActiveTab("floor")} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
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
    <div className="flex h-full flex-col overflow-y-auto text-[#1B1F1B] md:flex-row md:overflow-hidden">
      {/* Panel izquierdo */}
      <aside className="order-2 flex w-full shrink-0 flex-col border-t border-[#E3DACA] bg-[#FCF9F4] md:order-1 md:w-[264px] md:border-r md:border-t-0">
        <div className="flex border-b border-[#E3DACA] px-2" role="tablist">
          {["Reservas", "En espera", "Comensales"].map((t) => (
            <button key={t} role="tab" aria-selected={side === t} onClick={() => setSide(t)}
              className={`-mb-px flex-1 border-b-2 px-1 py-3 text-[12px] font-medium transition-colors ${side === t ? "border-[#425244] text-[#1B1F1B]" : "border-transparent text-[#6C7067] hover:text-[#1B1F1B]"}`}>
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
                    <button onClick={() => setSelected(r.table)} className={`flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[#EEF1EA] ${selected === r.table ? "bg-[#EEF1EA]" : ""}`}>
                      <span className="w-10 text-[13px] font-semibold text-[#1B1F1B]">{r.time}</span>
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
                  <SideLabel className="mt-5">Eventos privados</SideLabel>
                  <div className="flex flex-col gap-2">
                    {events.map((ev) => (
                      <div key={ev.id} className="rounded-md border border-[#CFD6CB] bg-[#EEF1EA] p-3">
                        <div className="flex items-baseline justify-between gap-2 text-[13px]"><span className="font-semibold text-[#1B1F1B]">{ev.date} · {ev.time}</span><span className="shrink-0 text-[11px] text-[#6C7067]">{ev.id}</span></div>
                        <div className="mt-1 text-[13px]">{ev.name}</div>
                        <div className="text-[11.5px] text-[#6C7067]">{ev.pax} pers. · {ev.space} · {ev.menu}</div>
                        <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[#98673D]"><PhoneCall size={12} strokeWidth={1.6} /> {ev.live ? "Tomada en vivo por el agente de voz" : "Tomada por el agente de voz"} · abono pendiente</div>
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
                      className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors hover:bg-[#EEF1EA] ${seating === w.name ? "border-[#425244] bg-[#EEF1EA]" : "border-[#E3DACA]"}`}>
                      <span className="flex items-baseline justify-between text-[13px]"><span>{w.name}</span><span className={`font-semibold ${w.quoted && w.mins > w.quoted ? "text-[#98673D]" : "text-[#1B1F1B]"}`}>{w.mins} min</span></span>
                      <span className="block text-[11.5px] text-[#6C7067]">{w.pax} pers. · {w.table ? `con reserva · Mesa ${w.table} lista` : `sin reserva · estimado ${w.quoted} min`}</span>
                      {w.note && <span className="block text-[11.5px] text-[#6C7067]">{w.note}</span>}
                      {w.quoted && <span className="mt-2 block h-1 rounded bg-[#E3DACA]"><span className="block h-1 rounded bg-[#6F8A72]" style={{ width: `${Math.min(100, (w.mins / w.quoted) * 100)}%` }} /></span>}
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
                  <li key={g.name} className="rounded-md border border-[#E3DACA] px-3 py-2.5">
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
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[#E3DACA] px-5 py-2.5 text-[12px] text-[#565A52]">
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span><b className="font-semibold text-[#1B1F1B]">{busy.length}/{tables.length}</b> mesas ocupadas</span>
            <span><b className="font-semibold text-[#1B1F1B]">{covers}</b> comensales</span>
            <span><b className="font-semibold text-[#1B1F1B]">{usd0(open)}</b> en cuentas abiertas</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {Object.entries(STATUS).map(([k, s]) => (
              <span key={k} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: s.fill }} />{s.label}</span>
            ))}
          </div>
        </div>
        <div className="th-scroll flex items-stretch gap-2 overflow-x-auto border-b border-[#E3DACA] bg-[#FCF9F4] px-5 py-2.5" aria-label="Grupos esperando mesa">
          <div className="flex shrink-0 flex-col justify-center pr-2">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D83]">Esperando mesa</span>
            <span className="text-[13px] font-semibold text-[#1B1F1B]">{waiting.length} grupos · {waiting.reduce((n, w) => n + w.pax, 0)} pers.</span>
          </div>
          {waiting.length === 0 && <span className="self-center text-[12.5px] text-[#6C7067]">Nadie espera mesa en este momento.</span>}
          {waiting.map((w) => (
            <button key={w.name} onClick={() => pickWaiting(w)} aria-pressed={seating === w.name}
              className={`flex shrink-0 items-center gap-3 rounded-md border px-3 py-1.5 text-left transition-colors hover:bg-[#EEF1EA] ${seating === w.name ? "border-[#425244] bg-[#EEF1EA]" : "border-[#E3DACA]"}`}>
              <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-[#E0D2BC] px-1.5 text-[12px] font-semibold text-[#2B372D]" title={`${w.pax} personas`}>{w.pax}</span>
              <span>
                <span className="block text-[12.5px] font-medium text-[#1B1F1B]">{w.name}</span>
                <span className="block text-[11px] text-[#6C7067]">
                  <span className={w.quoted && w.mins > w.quoted ? "font-semibold text-[#98673D]" : ""}>{w.mins} min</span> · {w.table ? `reserva · Mesa ${w.table}` : `sin reserva · est. ${w.quoted} min`}
                </span>
              </span>
            </button>
          ))}
        </div>
        {seatingParty && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFD6CB] bg-[#EEF1EA] px-5 py-2 text-[12.5px] text-[#2B372D]">
            <span>Toca una mesa libre para sentar a <b className="font-semibold">{seatingParty.name}</b> ({seatingParty.pax} pers.). Se resaltan las que tienen puestos suficientes.</span>
            <button onClick={() => setSeating(null)} className="rounded border border-[#CFD6CB] bg-[#FCF9F4] px-2 py-1 text-[12px] font-medium hover:bg-white">Cancelar</button>
          </div>
        )}
        <div className="min-h-0 flex-1 p-3">
          <svg viewBox="0 0 960 640" className="h-full w-full" role="group" aria-label="Plano del salón">
            <rect x="30" y="110" width="545" height="500" rx="10" fill="#FCF9F4" stroke="#E3DACA" />
            <rect x="610" y="40" width="320" height="570" rx="10" fill="none" stroke="#CFD6CB" strokeDasharray="5 6" />
            <text x="48" y="136" fill="#8A8D83" fontSize="12" letterSpacing="1.5">SALÓN</text>
            <text x="628" y="66" fill="#8A8D83" fontSize="12" letterSpacing="1.5">TERRAZA</text>
            {/* Barra */}
            <rect x="30" y="40" width="545" height="44" rx="8" fill="#E0D2BC" stroke="#CDBB9E" />
            <text x="48" y="67" fill="#7A6247" fontSize="12" letterSpacing="1.5">BARRA</text>
            {[150, 200, 250, 300, 350, 400, 450, 500].map((x) => <circle key={x} cx={x} cy="98" r="6" fill="#E3DACA" />)}
            {tables.map((t) => (
              <TableShape key={t.id} t={t} selected={t.id === selected} now={now} mode={seatingParty ? (fits(t) ? "target" : "dim") : null} onSelect={() => pickTable(t)} />
            ))}
          </svg>
        </div>
        </div>

        <AnimatePresence initial={false}>
          {sel && (
            <motion.aside key="panel" aria-label={`Mesa ${sel.id}`}
              initial={{ width: 0, opacity: 0 }} animate={{ width: 380, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}
              className="absolute inset-y-0 right-0 z-10 max-w-full shrink-0 overflow-hidden border-l border-[#E3DACA] bg-[#FCF9F4] md:static">
              <div className="flex h-full w-[380px] max-w-[calc(100vw-68px)] flex-col">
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

function TableShape({ t, selected, now, mode, onSelect }) {
  const s = STATUS[t.status];
  const mins = t.seatedAt ? Math.max(0, Math.round((now - t.seatedAt) / 60000)) : null;
  const w = t.shape === "rect" ? (t.seats > 6 ? 160 : 124) : 62;
  const r = t.seats > 4 ? 40 : 32;
  const sub = t.status === "available" ? `${t.seats} p` : t.status === "arrived" ? "espera" : `${mins}′`;
  return (
    <g transform={`translate(${t.x} ${t.y})`} role="button" tabIndex={0} style={{ cursor: mode === "dim" ? "default" : "pointer", opacity: mode === "dim" ? 0.35 : 1, transition: "opacity .2s" }}
      aria-label={`Mesa ${t.id}, ${s.label}`} aria-pressed={selected}
      onClick={onSelect} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect())}>
      {chairs(t).map((c, i) => (
        <rect key={i} x={c.x - 10} y={c.y - 4.5} width="20" height="9" rx="4" fill={s.fill} opacity="0.7" transform={`rotate(${c.rot} ${c.x} ${c.y})`} />
      ))}
      {t.shape === "round"
        ? <circle r={r} fill={s.fill} stroke={mode === "target" ? "#425244" : selected ? "#1B1F1B" : "transparent"} strokeDasharray={mode === "target" ? "6 4" : undefined} strokeWidth="2.5" style={{ transition: "fill .25s, stroke .2s" }} />
        : <rect x={-w / 2} y={-31} width={w} height={62} rx="9" fill={s.fill} stroke={mode === "target" ? "#425244" : selected ? "#1B1F1B" : "transparent"} strokeDasharray={mode === "target" ? "6 4" : undefined} strokeWidth="2.5" style={{ transition: "fill .25s, stroke .2s" }} />}
      <text textAnchor="middle" y="-1" fontSize="17" fontWeight="600" fill={s.text}>{t.id}</text>
      <text textAnchor="middle" y="15" fontSize="11" fill={s.text} opacity="0.8">{sub}</text>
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
      <div className="flex items-start justify-between gap-3 border-b border-[#E3DACA] px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h2 className="th-display text-[28px] leading-none text-[#1B1F1B]">Mesa {t.id}</h2>
            <span className="rounded px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: s.fill, color: s.text }}>{s.label}</span>
          </div>
          <div className="mt-1.5 truncate text-[12.5px] text-[#565A52]">
            {t.status === "available" ? `${t.seats} puestos` : `${t.party} · ${t.guests} pers.${t.waiter ? ` · atiende ${t.waiter}` : ""}`}
          </div>
        </div>
        <button onClick={close} aria-label="Cerrar panel" className="rounded p-1.5 text-[#6C7067] transition-colors hover:bg-[#E3DACA] hover:text-[#1B1F1B]"><X size={18} /></button>
      </div>

      {t.status === "available" && (
        <div className="flex flex-col gap-4 p-5">
          <p className="text-[13px] leading-relaxed text-[#565A52]">La mesa está libre. Indica cuántas personas se sientan para abrir la cuenta.</p>
          <div className="flex items-center justify-between rounded-md border border-[#E3DACA] px-4 py-3">
            <span className="text-[13px]">Comensales</span>
            <div className="flex items-center gap-4">
              <IconBtn label="Quitar comensal" onClick={() => setPax(Math.max(1, pax - 1))}><Minus size={14} /></IconBtn>
              <span className="w-5 text-center text-[16px] font-semibold text-[#1B1F1B]">{pax}</span>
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
            <div className="grid grid-cols-3 gap-px border-b border-[#E3DACA] bg-[#E3DACA]">
              {[
                ["Sentados", `${min(t.seatedAt)} min`],
                ["Primera orden", t.firstAt ? `a los ${Math.max(1, Math.round((t.firstAt - t.seatedAt) / 60000))} min` : "sin orden"],
                ["Última comanda", t.lastAt ? `hace ${min(t.lastAt)} min` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="bg-[#FCF9F4] px-4 py-3">
                  <div className="flex items-center gap-1 text-[10.5px] uppercase tracking-[0.06em] text-[#8A8D83]"><Clock size={10} />{k}</div>
                  <div className="mt-1 text-[13.5px] font-semibold text-[#1B1F1B]">{v}</div>
                </div>
              ))}
            </div>
            {t.lastAt && min(t.lastAt) >= 25 && t.status === "seated" && (
              <div className="border-b border-[#E3DACA] px-5 py-2 text-[12px] text-[#98673D]">Sin atención hace {min(t.lastAt)} min. Conviene pasar por la mesa.</div>
            )}

            {/* Cuenta */}
            <ul className="px-5 py-3">
              {t.order.length === 0 && <li className="py-6 text-center text-[13px] text-[#6C7067]">Cuenta abierta, sin productos. Agrega desde la carta.</li>}
              {t.order.map((l, i) => (
                <li key={`${l.name}-${l.sent}`} className="flex items-center gap-3 border-b border-[#EEE7DA] py-2 text-[13px] last:border-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{l.name}</span>
                    {!l.sent && <span className="text-[11px] text-[#98673D]">Por enviar a cocina</span>}
                  </span>
                  {l.sent ? <span className="w-[74px] text-center text-[#565A52]">× {l.qty}</span> : (
                    <span className="flex w-[74px] items-center justify-between">
                      <IconBtn small label={`Quitar ${l.name}`} onClick={() => step(i, -1)}><Minus size={12} /></IconBtn>
                      <span className="font-semibold">{l.qty}</span>
                      <IconBtn small label={`Añadir ${l.name}`} onClick={() => step(i, 1)}><Plus size={12} /></IconBtn>
                    </span>
                  )}
                  <span className="w-[68px] text-right text-[#1B1F1B]">{usd(l.price * l.qty)}</span>
                </li>
              ))}
            </ul>

            {/* Agregar rápido */}
            {t.status === "seated" && (
              <div className="border-t border-[#E3DACA] px-5 py-4">
                <div className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D83]">Agregar a la orden</div>
                <div className="th-scroll -mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-1">
                  {Object.keys(MENU).map((c) => (
                    <button key={c} onClick={() => setCat(c)}
                      className={`shrink-0 rounded px-2.5 py-1.5 text-[12px] font-medium transition-colors ${cat === c ? "bg-[#425244] text-[#FCF9F4]" : "text-[#565A52] hover:bg-[#E3DACA]"}`}>{c}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MENU[cat].map(([name, p]) => (
                    <button key={name} onClick={() => add(name, p)}
                      className="flex min-h-[54px] flex-col justify-between rounded-md border border-[#E3DACA] px-2.5 py-2 text-left transition-colors hover:border-[#9FB0A0] hover:bg-[#EEF1EA] active:bg-[#E3DACA]">
                      <span className="text-[12.5px] leading-tight">{name}</span>
                      <span className="text-[11.5px] text-[#6C7067]">{usd(p)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Totales */}
          <div className="border-t border-[#E3DACA] bg-[#FCF9F4] px-5 py-4">
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-[12.5px] text-[#565A52]">
              <dt>Subtotal</dt><dd className="text-right">{usd(subtotal)}</dd>
              <dt>Servicio 10 %</dt><dd className="text-right">{usd(service)}</dd>
              <dt>IVA 15 %</dt><dd className="text-right">{usd(iva)}</dd>
              <dt className="pt-1.5 text-[14px] font-semibold text-[#1B1F1B]">Total</dt><dd className="pt-1.5 text-right text-[16px] font-semibold text-[#1B1F1B]">{usd(subtotal + service + iva)}</dd>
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
  <button aria-label={label} onClick={onClick} className={`flex items-center justify-center rounded border border-[#CFD6CB] text-[#1B1F1B] transition-colors hover:bg-[#E3DACA] ${small ? "h-6 w-6" : "h-8 w-8"}`}>{children}</button>
);
const PrimaryBtn = ({ children, ...p }) => (
  <button {...p} className="flex flex-1 items-center justify-center gap-2 rounded-md bg-[#425244] px-3 py-2.5 text-[13px] font-semibold text-[#FCF9F4] transition-colors hover:bg-[#34423A] disabled:cursor-not-allowed disabled:bg-[#E3DACA] disabled:text-[#8A8D83]">{children}</button>
);
const GhostBtn = ({ children, ...p }) => (
  <button {...p} className="flex items-center justify-center gap-2 rounded-md border border-[#CFD6CB] px-3 py-2.5 text-[13px] font-medium text-[#1B1F1B] transition-colors hover:bg-[#E3DACA] disabled:cursor-not-allowed disabled:text-[#B5B2A6] disabled:hover:bg-transparent">{children}</button>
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
        <section aria-label="Indicadores en tiempo real" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#E3DACA] bg-[#E3DACA] lg:grid-cols-4">
          {kpis.map((x) => (
            <div key={x.k} className="bg-[#FCF9F4] px-5 py-4">
              <div className="text-[12px] text-[#6B6F68]">{x.k}</div>
              <div className="th-display mt-1 text-[34px] leading-none text-[#2B372D]" style={{ fontVariantNumeric: "tabular-nums lining-nums" }}>{x.v}</div>
              <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[#6B6F68]">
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
                <p className="mt-0.5 text-[12.5px] text-[#6B6F68]">Ventas por hora frente a personas en turno. Modelo con historial, clima y eventos de la zona.</p>
              </div>
              <div className="flex rounded-md border border-[#E3DACA] p-0.5" role="tablist" aria-label="Día">
                {DAYS.map((d, i) => (
                  <button key={d.d} role="tab" aria-selected={i === dayIx} onClick={() => setDayIx(i)}
                    className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${i === dayIx ? "bg-[#425244] text-[#F6F1E8]" : "text-[#5C6059] hover:bg-[#EEF1EA]"}`}>{d.d}</button>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-[#5C6059]">
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#DDD0B8]" />Ventas previstas</span>
              <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-[#98673D]" />Personal programado</span>
              <span className="flex items-center gap-1.5"><i className="h-0 w-4 border-t-2 border-dashed border-[#425244]" />Personal recomendado</span>
            </div>
            <div className="mt-2 h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#EEE7DA" />
                  <XAxis dataKey="h" tickLine={false} axisLine={{ stroke: "#D9CFBB" }} tick={{ fill: "#6B6F68", fontSize: 11 }} />
                  <YAxis yAxisId="v" width={46} tickLine={false} axisLine={false} tick={{ fill: "#6B6F68", fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                  <YAxis yAxisId="p" orientation="right" width={28} tickLine={false} axisLine={false} allowDecimals={false} domain={[0, "dataMax + 2"]} tick={{ fill: "#6B6F68", fontSize: 11 }} />
                  <Tooltip cursor={{ fill: "rgba(26,46,37,.05)" }} contentStyle={{ background: "#FCF9F4", border: "1px solid #D9CFBB", borderRadius: 6, fontSize: 12, boxShadow: "none" }}
                    formatter={(v, n) => (n === "ventas" ? [usd0(v), "Ventas previstas"] : [`${v} personas`, n === "programado" ? "Programado" : "Recomendado"])} />
                  <Bar yAxisId="v" dataKey="ventas" fill="#DDD0B8" radius={[3, 3, 0, 0]} maxBarSize={30} />
                  <Line yAxisId="p" type="stepAfter" dataKey="programado" stroke="#98673D" strokeWidth={2} dot={false} />
                  <Line yAxisId="p" type="stepAfter" dataKey="recomendado" stroke="#425244" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 grid gap-px overflow-hidden rounded-md border border-[#E3DACA] bg-[#E3DACA] sm:grid-cols-[auto_auto_1fr]">
              <Stat k="Horas programadas" v={`${prog} h`} sub={`Recomendadas ${rec} h`} />
              <Stat k="Riesgo de hora extra" v={`${under} h`} sub={`${over} h sobran en horas valle`} />
              <div className="bg-[#EEF1EA] px-4 py-3 text-[12.5px] leading-relaxed text-[#3B4039]">
                <b className="font-semibold text-[#2B372D]">Ajuste sugerido.</b>{" "}
                {under > 0
                  ? <>A las {worstOver.h} sobran {ppl(worstOver.programado - worstOver.recomendado)} y a las {worstUnder.h} {worstUnder.recomendado - worstUnder.programado === 1 ? "falta" : "faltan"} {ppl(worstUnder.recomendado - worstUnder.programado)}. Retrasar entradas cubre el pico sin horas extra, y recortar el resto del valle ahorra cerca de {usd0(Math.max(0, over - under) * 4.1 + under * 6.4)} en el día.</>
                  : <>El turno cubre toda la demanda. A las {worstOver.h} sobran {ppl(worstOver.programado - worstOver.recomendado)}; recortar esas {over} h ahorra cerca de {usd0(over * 4.1)}.</>}
              </div>
            </div>
          </Card>

          {/* P&L detalle */}
          <Card>
            <CardTitle>Ganancias y pérdidas del día</CardTitle>
            <p className="mt-0.5 text-[12.5px] text-[#6B6F68]">Se actualiza con cada cuenta cerrada y cada recepción de inventario.</p>
            <table className="mt-4 w-full text-[13px]">
              <tbody>
                {rows.map(([k, v], i) => {
                  const last = i === rows.length - 1;
                  return (
                    <tr key={k} className={last ? "border-t border-[#425244] font-semibold text-[#2B372D]" : "border-t border-[#EEE7DA] first:border-0"}>
                      <td className="py-2.5">{k}</td>
                      <td className="w-[90px] py-2.5">
                        <div className="h-1.5 rounded bg-[#EEE7DA]"><div className="h-1.5 rounded transition-[width] duration-700" style={{ width: `${Math.min(100, (Math.abs(v) / pl.ventas) * 100)}%`, background: last ? "#2B372D" : v < 0 ? "#B9A88C" : "#8FA590" }} /></div>
                      </td>
                      <td className="w-[62px] py-2.5 text-right text-[12px] text-[#6B6F68]">{pct((Math.abs(v) / pl.ventas) * 100)}</td>
                      <td className="w-[96px] py-2.5 text-right">{v < 0 ? "−" : ""}{usd0(Math.abs(v))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-4 border-t border-[#EEE7DA] pt-3 text-[12px] leading-relaxed text-[#5C6059]">
              El costo de alimentos sube 1,4 puntos frente al miércoles pasado. La causa principal es la merma de proteína en parrilla que registró la cámara de descarte.
            </p>
          </Card>
        </div>

        {/* Computer vision */}
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Visión por computadora · control de mermas</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-[#6B6F68]">Lectura de las cámaras de cocina y salón. Solo se guardan conteos y pesos estimados.</p>
            </div>
            <span className="flex items-center gap-1.5 text-[11.5px] text-[#5C6059]"><ShieldCheck size={14} strokeWidth={1.6} /> Rostros anonimizados en el dispositivo · sin grabación</span>
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1.1fr_1fr_1fr]">
            <KitchenFeed />
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[#E3DACA] bg-[#E3DACA]">
                <Stat k="Comida desperdiciada hoy" v={usd(86.4)} sub="5,3 kg · 12 % menos que el promedio" />
                <Stat k="Ocupación en tiempo real" v="47 personas" sub="41 en sala · 6 en cocina" />
              </div>
              <div>
                <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D85]">Merma por producto</div>
                <ul className="flex flex-col gap-2 text-[12.5px]">
                  {[["Bife de chorizo", 1.2, 31.2], ["Papas y guarniciones", 2.1, 22.4], ["Salmón", 0.4, 14.8], ["Pan de hamburguesa", 0.9, 9.6], ["Hojas y vegetales", 0.7, 8.4]].map(([n, kg, v]) => (
                    <li key={n} className="grid grid-cols-[1fr_52px_56px] items-center gap-2">
                      <span className="min-w-0">
                        <span className="block truncate">{n}</span>
                        <span className="mt-1 block h-1 rounded bg-[#EEE7DA]"><span className="block h-1 rounded bg-[#B5745A]" style={{ width: `${(v / 31.2) * 100}%`, opacity: 0.75 }} /></span>
                      </span>
                      <span className="text-right text-[#6B6F68]">{String(kg).replace(".", ",")} kg</span>
                      <span className="text-right">{usd(v)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div>
              <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D85]">Preparación sugerida · turno de cena</div>
              <table className="w-full text-[12.5px]">
                <tbody>
                  {[["Bife de chorizo", "18 porciones", -4], ["Picanha Angus", "9 porciones", 2], ["Tomahawk", "7 piezas", 0], ["Salmón al grill", "11 porciones", -2], ["Base de risotto", "14 porciones", 3], ["Gyozas de cangrejo", "22 unidades", 0]].map(([n, q, d]) => (
                    <tr key={n} className="border-t border-[#EEE7DA] first:border-0">
                      <td className="py-2">{n}</td>
                      <td className="py-2 text-right font-semibold text-[#2B372D]">{q}</td>
                      <td className="w-[74px] py-2 text-right text-[11.5px] text-[#6B6F68]">{d === 0 ? "igual" : `${d > 0 ? "+" : "−"}${Math.abs(d)} vs. hab.`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[12px] leading-relaxed text-[#5C6059]">Basado en 86 cubiertos previstos, 6 reservas confirmadas y lo descartado en los últimos cuatro miércoles.</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

const Card = ({ children }) => <section className="rounded-lg border border-[#E3DACA] bg-[#FCF9F4] p-5">{children}</section>;
const CardTitle = ({ children }) => <h2 className="th-display text-[22px] text-[#2B372D]">{children}</h2>;
const Stat = ({ k, v, sub }) => (
  <div className="bg-[#FCF9F4] px-4 py-3">
    <div className="text-[11.5px] text-[#6B6F68]">{k}</div>
    <div className="mt-0.5 text-[17px] font-semibold text-[#2B372D]">{v}</div>
    <div className="text-[11.5px] text-[#6B6F68]">{sub}</div>
  </div>
);

function KitchenFeed() {
  const people = [[92, 96, "P-01"], [226, 84, "P-02"], [318, 168, "P-03"]];
  return (
    <figure className="overflow-hidden rounded-md bg-[#151816]">
      <svg viewBox="0 0 440 250" className="block w-full" role="img" aria-label="Vista simulada de la cámara de cocina con personas anonimizadas y detección de descarte">
        <rect width="440" height="250" fill="#151816" />
        {[["Parrilla", 24, 26, 130, 40], ["Línea fría", 174, 26, 120, 40], ["Pase", 314, 26, 102, 40], ["Descarte", 24, 186, 96, 44]].map(([n, x, y, w, h]) => (
          <g key={n}><rect x={x} y={y} width={w} height={h} rx="4" fill="#2B372D" stroke="#3A473C" /><text x={x + 8} y={y + 16} fontSize="9.5" fill="#6F8177" letterSpacing="1">{n.toUpperCase()}</text></g>
        ))}
        {people.map(([x, y, id]) => (
          <g key={id} transform={`translate(${x} ${y})`}>
            <ellipse cx="0" cy="26" rx="17" ry="24" fill="#425244" />
            {[[-8, -16], [0, -16], [-8, -8], [0, -8]].map(([dx, dy], i) => <rect key={i} x={dx} y={dy} width="8" height="8" fill={i % 3 ? "#56605A" : "#6F8177"} />)}
            <rect x="-24" y="-22" width="48" height="76" fill="none" stroke="#8FA096" strokeDasharray="3 3" />
            <text x="-24" y="-27" fontSize="9" fill="#A9B4AD">{id} · anónimo</text>
          </g>
        ))}
        <rect x="18" y="178" width="108" height="58" fill="none" stroke="#BFA067" strokeWidth="1.5" />
        <rect x="126" y="190" width="150" height="34" rx="3" fill="#1F2620" stroke="#BFA067" />
        <text x="136" y="204" fontSize="10" fill="#D9BF8C">Descarte detectado · 19:42</text>
        <text x="136" y="217" fontSize="10" fill="#E8E4D9">Bife de chorizo · 0,3 kg · $7,80</text>
        <text x="428" y="240" fontSize="9" fill="#6F8177" textAnchor="end">CAM 02 · COCINA · SIMULACIÓN</text>
      </svg>
      <figcaption className="flex items-center gap-2 border-t border-[#3A473C] px-3 py-2 text-[11.5px] text-[#A9B4AD]"><Camera size={13} strokeWidth={1.6} /> 3 personas en línea · 1 evento de descarte en los últimos 10 min</figcaption>
    </figure>
  );
}

/* ───────────── Vista 3 · Agente de voz ───────────── */
const CALL = [
  { who: "a", t: "0:02", text: "TreeHouse Cumbayá, buenas tardes. Le atiende el asistente virtual del restaurante. ¿En qué le puedo ayudar?" },
  { who: "c", t: "0:09", text: "Hola, buenas tardes. Quiero saber si puedo reservar el restaurante para la cena de fin de año de mi empresa. Somos unas 50 personas." },
  { who: "a", t: "0:18", text: "Con gusto, sí recibimos eventos privados. ¿Para qué fecha la tiene pensada y a nombre de quién registro la solicitud?" },
  { who: "c", t: "0:27", text: "Soy Daniela Paredes, de Constructora Ilaló. Queremos el sábado 19 de diciembre, en la noche." },
  { who: "s", t: "0:31", text: "Aforo verificado · Terraza: 60 personas sentadas · libre el sáb 19 dic de 19:00 a 23:30" },
  { who: "a", t: "0:34", text: "Gracias, Daniela. La terraza está libre esa noche y recibe hasta 60 personas sentadas, así que 50 entran con comodidad. ¿A qué hora les gustaría llegar?" },
  { who: "c", t: "0:45", text: "A las siete y media. ¿Qué opciones de menú tienen para grupos?" },
  { who: "a", t: "0:51", text: "Para grupos trabajamos menús de tres tiempos. El menú Fuego trae tiradito de atún, bife de chorizo o salmón al grill, y volcán de chocolate, a 48 dólares por persona. El menú Joyas trae carpaccio de pulpo acevichado, picanha Angus o corvina de roca, y crème brûlée, a 62. Los dos incluyen un coctel de bienvenida." },
  { who: "c", t: "1:22", text: "El Fuego suena bien. Hay cuatro personas vegetarianas, ¿se puede?" },
  { who: "a", t: "1:29", text: "Sí. Para ellas preparamos el risotto de campo como plato fuerte, sin costo adicional. Lo dejo anotado: 46 menús Fuego y 4 vegetarianos." },
  { who: "c", t: "1:41", text: "Perfecto. ¿Y cómo se confirma?" },
  { who: "a", t: "1:45", text: "El total es de 3.000 dólares con servicio e IVA incluidos. La fecha se confirma con un abono del 30 %, que son 900 dólares. ¿Le envío el link de pago a este número por WhatsApp?" },
  { who: "c", t: "2:03", text: "Sí, por favor, a este mismo." },
  { who: "s", t: "2:05", text: "Link de abono enviado por WhatsApp · $900,00 · vence en 48 h" },
  { who: "s", t: "2:06", text: "Reserva EV-1219 creada en el sistema · Terraza · sáb 19 dic, 19:30 · 50 personas" },
  { who: "a", t: "2:08", text: "Listo, Daniela. Acabo de enviarlo y la terraza queda separada a su nombre por 48 horas mientras se registra el abono. El equipo de eventos le escribirá esta semana para ver música y montaje. ¿Le ayudo con algo más?" },
  { who: "c", t: "2:24", text: "No, eso es todo. Muchas gracias." },
  { who: "a", t: "2:27", text: "A usted. Los esperamos el 19." },
];
const FIELDS = [
  { k: "Intención", v: "Evento privado · cena corporativa", at: 2 },
  { k: "Personas", v: "50", at: 2 },
  { k: "Contacto", v: "Daniela Paredes · Constructora Ilaló", at: 4 },
  { k: "Fecha", v: "Sábado 19 de diciembre", at: 4 },
  { k: "Espacio y aforo", v: "Terraza · 50 de 60 puestos", at: 5 },
  { k: "Hora de llegada", v: "19:30", at: 7 },
  { k: "Menú", v: "Fuego · 46 regulares + 4 vegetarianos", at: 10 },
  { k: "Total", v: "$3.000,00 (50 × $48 + servicio e IVA)", at: 12 },
  { k: "Abono 30 %", v: "$900,00 · link enviado", at: 14 },
];
const BOOKED_AT = 15;

function VoiceView({ onBooked, onLiveReservation, goFloor }) {
  const [mode, setMode] = useState("demo");
  const [configured, setConfigured] = useState(null); // null: sin servidor · false: falta la key · true: listo
  useEffect(() => {
    fetch(`${API_BASE}/api/health`).then((r) => r.json()).then((h) => { setConfigured(Boolean(h.voiceConfigured)); if (h.voiceConfigured) setMode("live"); }).catch(() => setConfigured(null));
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-[#E3DACA] bg-[#FCF9F4] px-6 py-2">
        <div className="flex rounded-md border border-[#E3DACA] p-0.5" role="tablist" aria-label="Modo">
          {[["live", "Llamada en vivo"], ["demo", "Llamada de ejemplo"]].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
              className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${mode === id ? "bg-[#425244] text-[#F6F1E8]" : "text-[#5C6059] hover:bg-[#EEF1EA]"}`}>{label}</button>
          ))}
        </div>
        <span className="text-[12px] text-[#6B6F68]">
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3DACA] px-6 py-3">
          <div className="flex items-center gap-3 text-[12.5px] text-[#5C6059]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#425244] text-[#F6F1E8]"><PhoneCall size={14} strokeWidth={1.6} /></span>
            <span>
              <span className="block font-semibold text-[#1B1F1B]">Llamada entrante · +593 9•• ••• 471</span>
              <span>{playing ? "En curso" : step >= CALL.length ? "Finalizada" : "En pausa"} · {clock} de 2:27 · atendida por el agente de reservas</span>
            </span>
          </div>
          <button onClick={replay} className="flex items-center gap-2 rounded-md border border-[#DDD0B8] bg-[#FCF9F4] px-3 py-2 text-[12.5px] font-medium text-[#2B372D] transition-colors hover:bg-white">
            {playing ? <RotateCcw size={14} /> : <Play size={14} />} {playing ? "Reiniciar" : "Reproducir la llamada"}
          </button>
        </div>
        <div className="th-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <ol className="mx-auto flex max-w-[680px] flex-col gap-3">
            {CALL.slice(0, step).map((m, i) => (
              <motion.li key={i} initial={playing ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
                className={m.who === "s" ? "flex justify-center" : `flex ${m.who === "c" ? "justify-end" : "justify-start"}`}>
                {m.who === "s" ? (
                  <span className="flex items-center gap-2 rounded border border-[#D9CFBB] px-3 py-1.5 text-[11.5px] text-[#5C6059]"><Check size={12} className="text-[#5F8A6E]" /> {m.text}</span>
                ) : (
                  <div className={`max-w-[84%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed ${m.who === "a" ? "bg-[#425244] text-[#EDE9DF]" : "border border-[#E3DACA] bg-[#FCF9F4] text-[#1B1F1B]"}`}>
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
      <aside className="th-scroll flex w-full shrink-0 flex-col gap-5 border-t border-[#E3DACA] bg-[#FCF9F4] p-5 lg:w-[340px] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div>
          <h2 className="th-display text-[22px] text-[#2B372D]">Lo que entendió el agente</h2>
          <p className="mt-0.5 text-[12.5px] text-[#6B6F68]">Los campos se llenan mientras avanza la llamada.</p>
        </div>
        <dl className="flex flex-col">
          {FIELDS.map((f) => {
            const on = step >= f.at;
            return (
              <div key={f.k} className="grid grid-cols-[104px_1fr] gap-3 border-t border-[#EEE7DA] py-2.5 text-[12.5px] first:border-0">
                <dt className="text-[#6B6F68]">{f.k}</dt>
                <dd className={`transition-colors duration-500 ${on ? "font-medium text-[#1B1F1B]" : "text-[#B4B0A4]"}`}>{on ? f.v : "Pendiente"}</dd>
              </div>
            );
          })}
        </dl>
        <div className={`rounded-md border p-4 transition-colors duration-500 ${booked ? "border-[#425244] bg-[#425244] text-[#EDE9DF]" : "border-dashed border-[#DDD0B8] text-[#8A8D85]"}`}>
          {booked ? (
            <>
              <div className="flex items-center gap-2 text-[13px] font-semibold"><CalendarDays size={15} strokeWidth={1.6} /> Reserva {EVENT.id} en el sistema</div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#D5DCD2]">{EVENT.space} bloqueada el {EVENT.date.toLowerCase()} desde las {EVENT.time}. Cocina ya ve 46 menús Fuego y 4 vegetarianos en su plan de compras.</p>
              <div className="mt-3 rounded bg-[#34423A] px-2.5 py-2 text-[11.5px] text-[#E0D2BC]"><span className="flex items-center gap-2 break-all"><Link2 size={13} className="shrink-0" /> pagos.treehouse.demo/abono/{EVENT.id}</span><span className="mt-0.5 block pl-[21px] text-[#D5DCD2]">Abono de {usd(EVENT.deposit)} pendiente</span></div>
              <button onClick={goFloor} className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-[#FCF9F4] px-3 py-2 text-[12.5px] font-semibold text-[#2B372D] transition-colors hover:bg-white">Ver en Salón <ArrowRight size={14} /></button>
            </>
          ) : (
            <div className="text-[12.5px]">La reserva aparecerá aquí cuando el cliente acepte el abono.</div>
          )}
        </div>
      </aside>
    </div>
  );
}
