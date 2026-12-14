import React, { useEffect, useRef, useState } from "react";
import { Bot, Check, Lock, MousePointer2 } from "lucide-react";

/* Panel "Agentes por detrás": muestra a los agentes de IA usando una computadora
   (abren un sistema, escriben, hacen clic) y la bitácora de lo que va haciendo cada uno.
   Es una simulación guiada por un guion (run.steps); no controla ninguna computadora real.

   run = { key, agents: [ids], apps: [{ id, tab, url, title, fields: [[id, label]], button, rows: [texto], rowsNow }], steps }
   paso = { a: agente, say: texto, open | type: [campo, valor] | click: true | read: fila, mark } */

export const AGENTS = {
  chat: ["Agente de conversación", "Atiende el chat de WhatsApp"],
  vision: ["Agente de visión", "Lee las cámaras"],
  reservas: ["Agente de reservas", "Opera el sistema de reservas"],
  inventario: ["Agente de inventario", "Opera el ERP de inventario"],
  factura: ["Agente de facturación", "Opera el ERP y el portal del SRI"],
};

const EMPTY = { app: null, vals: {}, shown: {}, seen: {}, hl: null, cur: null, press: false, log: [], agent: null, done: false };

// views = { idDeApp: <nodo> }: contenido en vivo (p. ej. el video de la cámara) que se muestra dentro de esa pestaña.
export default function AgentDesk({ run, idle, onMark, focus, views, agents, fill }) {
  const [st, setSt] = useState(EMPTY);
  const screen = useRef(null), logBox = useRef(null), markRef = useRef(onMark);
  markRef.current = onMark;

  useEffect(() => {
    if (!run) { setSt(EMPTY); return undefined; }
    let dead = false;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const patch = (p) => { if (!dead) setSt((s) => ({ ...s, ...(typeof p === "function" ? p(s) : p) })); };
    const point = async (target) => {
      await wait(50);
      const root = screen.current, el = root?.querySelector(`[data-t="${target}"]`);
      if (!root || !el) return;
      const a = root.getBoundingClientRect(), b = el.getBoundingClientRect();
      patch({ cur: { x: b.left - a.left + Math.min(b.width / 2, 70), y: b.top - a.top + b.height / 2 } });
      await wait(280);
    };
    const press = async () => { patch({ press: true }); await wait(150); patch({ press: false }); };
    if (focus) screen.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    (async () => {
      setSt(EMPTY);
      for (const s of run.steps) {
        if (dead) return;
        patch((p) => ({ agent: s.a, log: [...p.log, { a: s.a, say: s.say }] }));
        if (s.open) {
          await point(`tab:${s.open}`); await press();
          patch({ app: s.open, hl: null }); await wait(200);
        } else if (s.type) {
          const [field, value] = s.type, text = String(value);
          await point(`f:${field}`); await press();
          for (let n = 1; n <= text.length && !dead; n++) {
            patch((p) => ({ vals: { ...p.vals, [`${p.app}.${field}`]: text.slice(0, n) } }));
            await wait(11);
          }
          await wait(100);
        } else if (s.click) {
          await point("btn"); await press();
          patch((p) => ({ shown: { ...p.shown, [p.app]: true } })); await wait(300);
        } else if (s.read !== undefined) {
          await point(`row:${s.read}`); patch((p) => ({ hl: s.read, seen: { ...p.seen, [p.app]: Math.max(s.read, p.seen[p.app] ?? -1) } })); await wait(300);
        } else await wait(380);
        if (s.mark !== undefined && !dead) markRef.current?.(s.mark);
      }
      patch({ agent: null, done: true });
      if (!dead) markRef.current?.("done");
    })();
    return () => { dead = true; };
  }, [run?.key]);

  useEffect(() => { if (logBox.current) logBox.current.scrollTop = logBox.current.scrollHeight; }, [st.log.length]);

  const app = run?.apps.find((a) => a.id === st.app);
  const roster = run?.agents || agents || Object.keys(AGENTS).slice(0, 3);
  const working = st.agent ? AGENTS[st.agent][0] : null;

  const screenEl = (
    <div ref={screen} className={`relative min-w-0 overflow-hidden rounded-md border border-[#13241A] bg-[#F4F4F1] ${fill ? "flex flex-col xl:min-h-0 xl:flex-1" : ""}`}>
      <div className="flex items-center justify-between gap-3 bg-[#13241A] px-3 py-1.5 text-[11px] text-white">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-white/30" /><i className="h-2 w-2 rounded-full bg-white/30" /><i className="h-2 w-2 rounded-full bg-white/30" /><span className="ml-1.5 truncate">Computadora de la oficina · sesión remota</span></span>
        <span className="flex shrink-0 items-center gap-1.5">
          {working ? <><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E0553D]" />Controla: {working}</> : st.done ? "Tarea terminada" : "Sin actividad"}
        </span>
      </div>
      {run?.apps.length > 0 && (
        <div className="flex shrink-0 gap-px overflow-x-auto bg-[#DFDFDA] pt-1.5 pl-1.5">
          {run.apps.map((a) => (
            <span key={a.id} data-t={`tab:${a.id}`} className={`whitespace-nowrap rounded-t-[4px] px-3 py-1 text-[11.5px] ${a.id === st.app ? "bg-white font-medium text-[#13241A]" : "bg-[#EDEDE9] text-[#6C7067]"}`}>{a.tab}</span>
          ))}
        </div>
      )}
      <div className={`bg-white ${fill ? "flex min-h-[250px] flex-col xl:min-h-0 xl:flex-1" : "min-h-[268px]"}`}>
        {!app && (
          <div className={`flex flex-col items-center justify-center gap-2 px-6 text-center text-[12.5px] text-[#8A8D85] ${fill ? "flex-1" : "min-h-[268px]"}`}>
            <Bot size={22} strokeWidth={1.4} />
            {!run ? idle : run.apps.length ? "El agente está por abrir el sistema…" : "Para este mensaje no hace falta la computadora: el agente responde directo en el chat."}
          </div>
        )}
        {app && (
          <>
            <div className="flex shrink-0 items-center gap-1.5 border-b border-[#EEEEEA] px-3 py-1.5 text-[11px] text-[#6C7067]"><Lock size={10} />{app.url}</div>
            {/* En modo "fill" el alto lo fija la columna: el video se ajusta a ese alto y las lecturas van al lado. */}
            <div className={`px-4 py-3 ${fill ? "th-scroll xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:[container-type:size]" : ""}`}>
              <div className="text-[13.5px] font-medium text-[#13241A]">{app.title}</div>
              <div className={views?.[app.id] && fill ? "xl:flex xl:items-start xl:gap-3" : ""}>
                {views?.[app.id] && <div className={`mt-2.5 ${fill ? "xl:w-[min(64%,calc((100cqh-56px)*1.7778))] xl:shrink-0" : ""}`}>{views[app.id]}</div>}
                <div className="min-w-0 flex-1">
                  {app.fields?.length > 0 && (
                    <div className="mt-2.5 grid gap-x-3 gap-y-2 sm:grid-cols-2">
                      {app.fields.map(([id, label]) => {
                        const v = st.vals[`${app.id}.${id}`] || "";
                        return (
                          <label key={id} className="block text-[11px] text-[#6C7067]">{label}
                            <span data-t={`f:${id}`} className="mt-0.5 flex h-[28px] items-center rounded-[3px] border border-[#D9D9D4] bg-[#FAFAF8] px-2 text-[12.5px] text-[#13241A]">{v}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                  {app.button && (
                    <span data-t="btn" className={`mt-3 inline-flex h-[30px] items-center rounded-[3px] px-3.5 text-[12px] font-medium text-white transition-colors ${st.shown[app.id] ? "bg-[#7C857E]" : "bg-[#13241A]"}`}>{app.button}</span>
                  )}
                  {(app.rowsNow || st.shown[app.id]) && (
                    <ul className={`flex flex-col gap-1 ${views?.[app.id] && fill ? "mt-2.5" : "mt-3"}`}>
                      {app.rows.map((r, i) => {
                        const pending = app.rowsNow && i > (st.seen[app.id] ?? -1); // el agente aún no llegó a esta línea
                        return (
                          <li key={i} data-t={`row:${i}`} className={`rounded-[3px] border px-2.5 py-1.5 text-[12px] leading-snug transition-colors ${st.hl === i ? "border-[#9C5F43] bg-[#FBF3EE] text-[#13241A]" : pending ? "border-dashed border-[#E4E4E0] text-[#B4B0A4]" : "border-[#EEEEEA] text-[#4F544E]"}`}>{pending ? "Leyendo…" : r}</li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      {st.cur && !st.done && (
        <span className="pointer-events-none absolute left-0 top-0 z-10 transition-transform duration-[260ms] ease-out" style={{ transform: `translate(${st.cur.x}px, ${st.cur.y}px)` }}>
          <MousePointer2 size={20} strokeWidth={1.6} fill="#9C5F43" className={`text-white drop-shadow transition-transform duration-150 ${st.press ? "scale-75" : ""}`} />
          <span className="absolute left-4 top-4 whitespace-nowrap rounded-[3px] bg-[#9C5F43] px-1.5 py-px text-[9.5px] font-medium text-white">{working ? working.replace("Agente de ", "") : "agente"}</span>
        </span>
      )}
    </div>
  );

  const logEl = (
    <div ref={logBox} aria-live="polite" className={`th-scroll overflow-y-auto rounded-md border border-[#EEEEEA] bg-[#FAFAF8] px-3 py-2 ${fill ? "h-[104px] shrink-0" : "h-[168px]"}`}>
      {st.log.length === 0 && <p className="py-1 text-[12px] text-[#8A8D85]">{idle}</p>}
      <ol className="flex flex-col gap-1.5">
        {st.log.map((l, i) => {
          const last = i === st.log.length - 1 && !st.done;
          return (
            <li key={i} className="flex items-start gap-2 text-[12px] leading-snug">
              <span className="mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                {last ? <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#9C5F43]" /> : <Check size={12} strokeWidth={2.2} className="text-[#3F7A52]" />}
              </span>
              <span><b className="font-medium text-[#13241A]">{AGENTS[l.a][0].replace("Agente de ", "").replace(/^./, (c) => c.toUpperCase())}:</b> <span className="text-[#4F544E]">{l.say}</span></span>
            </li>
          );
        })}
      </ol>
    </div>
  );

  const status = (id) => (st.agent === id ? "Trabajando" : st.log.some((l) => l.a === id) ? "Listo" : "En espera");

  // Modo "fill": todo apilado y ajustado al alto disponible, para que la escena quepa en una pantalla.
  if (fill) {
    return (
      <section className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-[#E4E4E0] bg-white p-4 xl:h-full xl:min-h-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="th-display text-[20px] leading-none text-[#13241A]" title="Cada agente de IA usa la computadora como lo haría una persona: abre el sistema, escribe y hace clic.">Agentes por detrás</h2>
          <span className="rounded-[3px] border border-[#D9D9D4] px-2 py-0.5 text-[11px] text-[#5C6059]">Simulación</span>
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {roster.map((id) => {
            const on = st.agent === id;
            return (
              <li key={id} title={AGENTS[id][1]} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] transition-colors ${on ? "border-[#13241A] bg-[#13241A] text-white" : "border-[#E4E4E0] text-[#13241A]"}`}>
                <Bot size={13} strokeWidth={1.6} />
                <span className="font-medium">{AGENTS[id][0].replace("Agente de ", "").replace(/^./, (c) => c.toUpperCase())}</span>
                <span className={`flex items-center gap-1 ${on ? "text-[#F2C9A8]" : "text-[#8A8D85]"}`}>{on && <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F2C9A8]" />}{status(id).toLowerCase()}</span>
              </li>
            );
          })}
        </ul>
        {screenEl}
        {logEl}
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-[#E4E4E0] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="th-display text-[22px] text-[#13241A]">Agentes por detrás</h2>
          <p className="mt-0.5 max-w-[640px] text-[12.5px] text-[#6A6F6A]">Cada agente de IA usa la computadora como lo haría una persona: abre el sistema, escribe y hace clic. Así trabaja también con sistemas que no tienen integración.</p>
        </div>
        <span className="rounded-[3px] border border-[#D9D9D4] px-2 py-0.5 text-[11px] text-[#5C6059]">Simulación</span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.3fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <ul className="flex flex-col gap-1.5">
            {roster.map((id) => {
              const on = st.agent === id;
              return (
                <li key={id} className={`flex items-center gap-2.5 rounded-md border px-3 py-2 transition-colors ${on ? "border-[#13241A] bg-[#F1F4F1]" : "border-[#EEEEEA]"}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${on ? "bg-[#13241A] text-white" : "bg-[#F1F4F1] text-[#13241A]"}`}><Bot size={15} strokeWidth={1.6} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-[#13241A]">{AGENTS[id][0]}</span>
                    <span className="block truncate text-[11.5px] text-[#6C7067]">{AGENTS[id][1]}</span>
                  </span>
                  <span className={`flex shrink-0 items-center gap-1.5 text-[11px] ${on ? "font-medium text-[#9C5F43]" : "text-[#8A8D85]"}`}>
                    {on && <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#9C5F43]" />}
                    {status(id)}
                  </span>
                </li>
              );
            })}
          </ul>
          {logEl}
        </div>
        {screenEl}
      </div>
    </section>
  );
}
