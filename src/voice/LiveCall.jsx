import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, Mic, PhoneCall, PhoneOff } from "lucide-react";
import { MAX_PARTY, assignTable } from "./agentConfig.js";
import { useVoiceAgent } from "./useVoiceAgent.js";

const FIELD_LABELS = [
  ["personas", "Personas"], ["fecha", "Fecha"], ["hora", "Hora"], ["zona", "Zona"], ["nombre", "Nombre"],
  ["ocasion", "Ocasión"], ["notas", "Notas"],
];

// Llamada real con el micrófono. Las herramientas del agente se resuelven aquí, contra los datos de la demo.
export default function LiveCall({ configured, onReservation, goFloor }) {
  const [draft, setDraft] = useState({});
  const [booking, setBooking] = useState(null);
  const endRef = useRef(null);

  const onToolCall = (name, args) => {
    setDraft((d) => ({ ...d, ...args }));
    const personas = Number(args.personas) || 0;
    if (name === "consultar_disponibilidad" || name === "crear_reserva") {
      if (personas > MAX_PARTY) {
        agent.note(`${personas} personas superan el máximo por mesa (${MAX_PARTY}) · pasa al equipo de eventos`);
        return { disponible: false, motivo: `Las mesas son para máximo ${MAX_PARTY} personas. El equipo de eventos le escribirá por WhatsApp.` };
      }
      const lugar = assignTable(args.zona || "Terraza", personas || 2);
      if (!lugar) return { disponible: false, motivo: "No hay una mesa de ese tamaño." };
      setDraft((d) => ({ ...d, zona: lugar.zona }));
      if (name === "consultar_disponibilidad") {
        agent.note(`Disponibilidad verificada · ${lugar.zona} · ${args.fecha}, ${args.hora} · Mesa ${lugar.mesa} libre para ${personas}`);
        return { disponible: true, zona: lugar.zona, mesa: lugar.mesa, fecha: args.fecha, hora: args.hora };
      }
      const reserva = {
        id: `RS-${String(Math.floor(1000 + Math.random() * 9000))}`,
        date: args.fecha, time: args.hora, name: args.nombre, pax: personas, space: lugar.zona, table: lugar.mesa,
        note: [args.ocasion, args.notas].filter(Boolean).join(" · "), live: true,
      };
      setBooking(reserva);
      onReservation(reserva);
      agent.note(`Reserva ${reserva.id} creada · Mesa ${reserva.table} · ${reserva.space} · ${reserva.date}, ${reserva.time} · ${personas} personas`);
      agent.note("Confirmación enviada por WhatsApp (simulado)");
      return { reserva_id: reserva.id, mesa: reserva.table, zona: reserva.space, confirmacion_whatsapp: "enviada", siguiente_paso: "Despídete confirmando la reserva y termina con: que tenga un lindo día." };
    }
    return { error: `Herramienta desconocida: ${name}` };
  };

  const agent = useVoiceAgent({ onToolCall });
  const { status, error, messages, partial, agentSpeaking } = agent;
  const live = status === "live", connecting = status === "connecting";

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [messages.length, partial]);

  const begin = () => { setDraft({}); setBooking(null); agent.start(); };
  const statusLine = connecting ? "Conectando…" : live ? (agentSpeaking ? "El agente está hablando" : "Escuchando") : status === "error" ? "Sin conexión" : "Lista para iniciar";

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <section className="flex min-h-[440px] min-w-0 flex-1 flex-col lg:min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E0] px-6 py-3">
          <div className="flex items-center gap-3 text-[12.5px] text-[#5C6059]">
            <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[#F3F3F1] transition-colors ${live ? "bg-[#13241A]" : "bg-[#8A8D83]"}`}><Mic size={14} strokeWidth={1.6} /></span>
            <span>
              <span className="block font-semibold text-[#13241A]">Llamada en vivo desde este navegador</span>
              <span aria-live="polite">{statusLine} · voz y transcripción de AssemblyAI</span>
            </span>
          </div>
          {live || connecting ? (
            <button onClick={agent.stop} className="flex items-center gap-2 rounded-md border border-[#C99672] bg-[#FFFFFF] px-3 py-2 text-[12.5px] font-medium text-[#7A4A28] transition-colors hover:bg-[#F1F4F1]">
              <PhoneOff size={14} /> Colgar
            </button>
          ) : (
            <button onClick={begin} disabled={!configured} className="flex items-center gap-2 rounded-[3px] bg-[#13241A] px-3 py-2 text-[12.5px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#20372A] disabled:cursor-not-allowed disabled:bg-[#E4E4E0] disabled:text-[#8A8D83]">
              <PhoneCall size={14} /> {messages.length ? "Llamar de nuevo" : "Iniciar llamada"}
            </button>
          )}
        </div>

        {(error || !configured) && (
          <div role="alert" className="border-b border-[#E4E4E0] bg-[#F7EEE4] px-6 py-2.5 text-[12.5px] leading-relaxed text-[#7A4A28]">
            {error || "El servidor no tiene la key de AssemblyAI. Copia .env.example como .env, pega ASSEMBLYAI_API_KEY y reinicia con npm run dev."}
          </div>
        )}

        <div className="th-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <ol className="mx-auto flex max-w-[680px] flex-col gap-3">
            {!messages.length && !partial && (
              <li className="rounded-lg border border-dashed border-[#D9D9D4] px-5 py-6 text-[13px] leading-relaxed text-[#5C6059]">
                <b className="font-semibold text-[#13241A]">Para probar:</b> inicia la llamada, permite el micrófono y pide una mesa. Por ejemplo: "Quiero una mesa para dos este sábado a las ocho, en la terraza". El agente verifica la disponibilidad, toma tu nombre, crea la reserva y se despide. Usa audífonos para que no se escuche a sí mismo.
              </li>
            )}
            {messages.map((m, i) => (
              <li key={i} className={m.who === "s" ? "flex justify-center" : `flex ${m.who === "c" ? "justify-end" : "justify-start"}`}>
                {m.who === "s" ? (
                  <span className="flex items-center gap-2 rounded border border-[#D9D9D4] px-3 py-1.5 text-[11.5px] text-[#5C6059]"><Check size={12} className="shrink-0 text-[#5F8A6E]" /> {m.text}</span>
                ) : (
                  <div className={`max-w-[84%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed ${m.who === "a" ? "bg-[#13241A] text-[#F3F3F1]" : "border border-[#E4E4E0] bg-[#FFFFFF] text-[#13241A]"}`}>
                    <div className={`mb-1 text-[11px] ${m.who === "a" ? "text-[#C9D2C7]" : "text-[#8A8D85]"}`}>{m.who === "a" ? "Agente TreeHouse" : "Tú"}</div>
                    {m.text}
                  </div>
                )}
              </li>
            ))}
            {partial && (
              <li className="flex justify-end"><div className="max-w-[84%] rounded-lg border border-dashed border-[#D9D9D4] px-4 py-3 text-[13.5px] leading-relaxed text-[#6A6F6A]">{partial}</div></li>
            )}
            <li ref={endRef} aria-hidden="true" />
          </ol>
        </div>
      </section>

      <aside className="th-scroll flex w-full shrink-0 flex-col gap-5 border-t border-[#E4E4E0] bg-[#FFFFFF] p-5 lg:w-[340px] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div>
          <h2 className="th-display text-[22px] text-[#13241A]">Lo que entendió el agente</h2>
          <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Se llena con los datos que el agente envía a las herramientas del sistema.</p>
        </div>
        <dl className="flex flex-col">
          {FIELD_LABELS.map(([k, label]) => {
            const v = draft[k];
            const on = v !== undefined && v !== null && v !== "";
            if (!on && (k === "ocasion" || k === "notas")) return null;
            return (
              <div key={k} className="grid grid-cols-[104px_1fr] gap-3 border-t border-[#EEEEEA] py-2.5 text-[12.5px] first:border-0">
                <dt className="text-[#6A6F6A]">{label}</dt>
                <dd className={on ? "font-medium text-[#13241A]" : "text-[#B4B0A4]"}>{on ? String(v) : "Pendiente"}</dd>
              </div>
            );
          })}
          {booking && (
            <div className="grid grid-cols-[104px_1fr] gap-3 border-t border-[#EEEEEA] py-2.5 text-[12.5px]"><dt className="text-[#6A6F6A]">Mesa</dt><dd className="font-medium text-[#13241A]">{booking.table}</dd></div>
          )}
        </dl>
        <div className={`rounded-md border p-4 transition-colors duration-500 ${booking ? "border-[#13241A] bg-[#13241A] text-[#F3F3F1]" : "border-dashed border-[#DDD6CA] text-[#8A8D85]"}`}>
          {booking ? (
            <>
              <div className="flex items-center gap-2 text-[13px] font-semibold"><CalendarDays size={15} strokeWidth={1.6} /> Reserva {booking.id} confirmada</div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#D5DCD2]">Mesa {booking.table} · {booking.space}, {booking.date} a las {booking.time}, para {booking.pax} personas, a nombre de {booking.name}.</p>
              <div className="mt-3 flex items-center gap-2 rounded bg-[#20372A] px-2.5 py-2 text-[11.5px] text-[#E6DFD3]"><Check size={13} className="shrink-0" /> Confirmación enviada por WhatsApp (simulado)</div>
              <button onClick={goFloor} className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-[#FFFFFF] px-3 py-2 text-[12.5px] font-semibold text-[#13241A] transition-colors hover:bg-[#F1F4F1]">Ver en Salón <ArrowRight size={14} /></button>
            </>
          ) : (
            <div className="text-[12.5px]">La reserva aparecerá aquí y en el Salón cuando el agente la cree.</div>
          )}
        </div>
      </aside>
    </div>
  );
}
