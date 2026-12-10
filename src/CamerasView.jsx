import React, { useEffect, useMemo, useState } from "react";
import { Camera, ShieldCheck } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/* Vista · Cámaras: aforo en vivo, desperdicio de comida y pronóstico de preparación por servicio.
   Todos los datos son de demostración. */

const usd = (n) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(n);
const kg = (n) => `${String(n).replace(".", ",")} kg`;

const CAPACITY = 110;
const HOURS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1];
const EXPECTED = [22, 48, 56, 38, 20, 14, 18, 36, 64, 78, 70, 52, 30, 14]; // personas previstas en sala por hora
const ZONES = [["Terraza", 0.44, 60], ["Salón", 0.44, 46], ["Barra y espera", 0.12, 14]];

const WASTE_ITEMS = [["Bife de chorizo", 1.2, 31.2], ["Papas y guarniciones", 2.1, 22.4], ["Salmón", 0.4, 14.8], ["Pan de hamburguesa", 0.9, 9.6], ["Hojas y vegetales", 0.7, 8.4]];
const WASTE_CAUSES = [["Sobreproducción", 46], ["Devuelto en el plato", 31], ["Error de cocción", 15], ["Producto vencido", 8]];
const WASTE_LOG = [
  ["19:42", "Bife de chorizo", 0.3, 7.8, "Parrilla", "Error de cocción"],
  ["19:15", "Papas y guarniciones", 0.6, 6.4, "Pase", "Devuelto en el plato"],
  ["15:50", "Pan de hamburguesa", 0.9, 9.6, "Línea fría", "Sobreproducción"],
  ["15:35", "Salmón", 0.4, 14.8, "Línea fría", "Sobreproducción"],
  ["14:10", "Hojas y vegetales", 0.7, 8.4, "Línea fría", "Producto vencido"],
];

const SERVICES = [
  {
    id: "almuerzo", label: "Hoy · almuerzo", covers: 62, reservas: 3, ahorro: 38,
    basis: "62 cubiertos previstos, 3 reservas y el patrón de los últimos cuatro miércoles al mediodía.",
    items: [
      ["Hamburguesa Tree House", "16 porciones", 2, "Más pedidos al mediodía entre semana"],
      ["Risotto de campo", "9 porciones", 0, "Demanda estable"],
      ["Salmón al grill", "8 porciones", -3, "Sobró en los últimos tres almuerzos"],
      ["Ceviche peruano", "12 porciones", 1, "Día soleado: suben los platos fríos"],
      ["Bife de chorizo", "10 porciones", -2, "Menos parrilla al almuerzo"],
      ["Papas y guarniciones", "34 porciones", -6, "Fue la mayor merma de la semana"],
    ],
  },
  {
    id: "cena", label: "Hoy · cena", covers: 86, reservas: 6, ahorro: 54,
    basis: "86 cubiertos previstos, 6 reservas confirmadas y lo descartado en los últimos cuatro miércoles.",
    items: [
      ["Bife de chorizo", "18 porciones", -4, "Se descartaron 1,2 kg en promedio"],
      ["Picanha Angus", "9 porciones", 2, "Mesa de 8 con historial de parrilla"],
      ["Tomahawk", "7 piezas", 0, "Demanda estable"],
      ["Salmón al grill", "11 porciones", -2, "Sobró en los últimos tres servicios"],
      ["Base de risotto", "14 porciones", 3, "Dos reservas con vegetarianos"],
      ["Gyozas de cangrejo", "22 unidades", 0, "Demanda estable"],
    ],
  },
  {
    id: "manana", label: "Mañana · cena", covers: 104, reservas: 9, ahorro: 61,
    basis: "104 cubiertos previstos, 9 reservas, pronóstico sin lluvia y partido de la Liga a las 19:00.",
    items: [
      ["Bife de chorizo", "24 porciones", 2, "Jueves con más reservas de grupo"],
      ["Picanha Angus", "12 porciones", 3, "Grupo de 12 con menú de parrilla"],
      ["Tomahawk", "9 piezas", 2, "Tendencia al alza los jueves"],
      ["Salmón al grill", "13 porciones", -1, "Ajuste por merma reciente"],
      ["Sampler Full House", "15 porciones", 4, "Noche de partido: más para compartir"],
      ["Gyozas de cangrejo", "26 unidades", 4, "Noche de partido: más entradas"],
    ],
  },
];

const Card = ({ children }) => <section className="rounded-lg border border-[#E3DACA] bg-[#FCF9F4] p-5">{children}</section>;
const CardTitle = ({ children }) => <h2 className="th-display text-[22px] text-[#2B372D]">{children}</h2>;
const Label = ({ children }) => <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D85]">{children}</div>;
const Privacy = () => (
  <span className="flex items-center gap-1.5 text-[11.5px] text-[#5C6059]"><ShieldCheck size={14} strokeWidth={1.6} /> Rostros anonimizados en el dispositivo · sin grabación</span>
);

export default function CamerasView({ now }) {
  // Conteo "en vivo": oscila levemente alrededor de lo previsto para la hora actual.
  const hourIx = HOURS.indexOf(now.getHours());
  const open = hourIx >= 0;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 4000);
    return () => clearInterval(t);
  }, []);
  const inRoom = open ? Math.max(4, Math.round(EXPECTED[hourIx] * 0.94) + [0, 1, 2, 1, 0, -1][tick % 6]) : 0;
  const kitchen = open ? 6 : 0;
  const zones = useMemo(() => {
    const counts = ZONES.map(([, share]) => Math.floor(inRoom * share));
    counts[0] += inRoom - counts.reduce((a, b) => a + b, 0); // el resto va a la terraza
    return ZONES.map(([name, , cap], i) => ({ name, cap, n: counts[i] }));
  }, [inRoom]);
  const chart = useMemo(() => HOURS.map((h, i) => ({
    h: `${String(h).padStart(2, "0")}h`,
    previsto: EXPECTED[i],
    real: !open || i > hourIx ? null : i === hourIx ? inRoom : Math.round(EXPECTED[i] * (0.9 + ((i * 7) % 5) * 0.04)),
  })), [open, hourIx, inRoom]);
  const peakIx = EXPECTED.indexOf(Math.max(...EXPECTED));

  const [serviceId, setServiceId] = useState("cena");
  const service = SERVICES.find((s) => s.id === serviceId);
  const wasteKg = WASTE_ITEMS.reduce((s, [, k]) => s + k, 0), wasteUsd = WASTE_ITEMS.reduce((s, [, , v]) => s + v, 0);

  const kpis = [
    { k: "Personas en el restaurante", v: open ? inRoom + kitchen : "—", note: open ? `${inRoom} en sala · ${kitchen} en cocina` : "Restaurante cerrado" },
    { k: "Ocupación de sala", v: open ? `${Math.round((inRoom / CAPACITY) * 100)} %` : "—", note: `Aforo de ${CAPACITY} personas sentadas` },
    { k: "Desperdicio de hoy", v: usd(wasteUsd), note: `${kg(wasteKg.toFixed(1))} · 12 % menos que el promedio` },
    { k: "Pico previsto", v: `${String(HOURS[peakIx]).padStart(2, "0")}:00`, note: `${EXPECTED[peakIx]} personas en sala` },
  ];

  return (
    <div className="th-scroll h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-5 p-5">
        <section aria-label="Lectura de cámaras en tiempo real" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#E3DACA] bg-[#E3DACA] lg:grid-cols-4">
          {kpis.map((x) => (
            <div key={x.k} className="bg-[#FCF9F4] px-5 py-4">
              <div className="text-[12px] text-[#6B6F68]">{x.k}</div>
              <div className="th-display mt-1 text-[34px] leading-none text-[#2B372D]" style={{ fontVariantNumeric: "tabular-nums lining-nums" }}>{x.v}</div>
              <div className="mt-2 text-[11.5px] text-[#6B6F68]">{x.note}</div>
            </div>
          ))}
        </section>

        {/* Aforo */}
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Personas en el restaurante</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-[#6B6F68]">Las cámaras de sala cuentan quién entra, quién sale y cuántas personas hay por zona. Solo se guardan los conteos.</p>
            </div>
            <Privacy />
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1.1fr_0.8fr_1.3fr]">
            <RoomFeed zones={zones} />
            <div>
              <Label>Por zona · ahora</Label>
              <ul className="flex flex-col gap-3 text-[12.5px]">
                {zones.map((z) => (
                  <li key={z.name}>
                    <div className="flex items-baseline justify-between"><span>{z.name}</span><span className="text-[#6B6F68]"><b className="font-semibold text-[#2B372D]">{z.n}</b> de {z.cap}</span></div>
                    <div className="mt-1 h-1.5 rounded bg-[#EEE7DA]"><div className="h-1.5 rounded bg-[#8FA590] transition-[width] duration-700" style={{ width: `${Math.min(100, (z.n / z.cap) * 100)}%` }} /></div>
                  </li>
                ))}
                <li className="flex items-baseline justify-between border-t border-[#EEE7DA] pt-3"><span>Cocina</span><span className="text-[#6B6F68]"><b className="font-semibold text-[#2B372D]">{kitchen}</b> en línea</span></li>
              </ul>
              <p className="mt-3 text-[12px] leading-relaxed text-[#5C6059]">El conteo alimenta el pronóstico de demanda y avisa al anfitrión cuando una zona pasa del 90 % de su aforo.</p>
            </div>
            <div>
              <Label>Personas en sala por hora</Label>
              <div className="mb-1 flex gap-x-5 text-[11.5px] text-[#5C6059]">
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#DDD0B8]" />Previsto</span>
                <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-[#425244]" />Contado por cámara</span>
              </div>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chart} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEE7DA" />
                    <XAxis dataKey="h" tickLine={false} axisLine={{ stroke: "#D9CFBB" }} tick={{ fill: "#6B6F68", fontSize: 10.5 }} interval={1} />
                    <YAxis width={28} tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: "#6B6F68", fontSize: 11 }} />
                    <Tooltip cursor={{ fill: "rgba(26,46,37,.05)" }} contentStyle={{ background: "#FCF9F4", border: "1px solid #D9CFBB", borderRadius: 6, fontSize: 12, boxShadow: "none" }}
                      formatter={(v, n) => [`${v} personas`, n === "previsto" ? "Previsto" : "Contado"]} />
                    <Bar dataKey="previsto" fill="#DDD0B8" radius={[3, 3, 0, 0]} maxBarSize={26} />
                    <Line type="monotone" dataKey="real" stroke="#425244" strokeWidth={2} dot={{ r: 2.5, fill: "#425244" }} connectNulls={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </Card>

        {/* Desperdicio */}
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Desperdicio de comida</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-[#6B6F68]">La cámara sobre el punto de descarte reconoce el producto, estima el peso y lo valora al costo de receta.</p>
            </div>
            <Privacy />
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1.1fr_1fr_1fr]">
            <KitchenFeed />
            <div className="flex flex-col gap-4">
              <div>
                <Label>Por producto · hoy</Label>
                <ul className="flex flex-col gap-2 text-[12.5px]">
                  {WASTE_ITEMS.map(([n, k, v]) => (
                    <li key={n} className="grid grid-cols-[1fr_52px_56px] items-center gap-2">
                      <span className="min-w-0">
                        <span className="block truncate">{n}</span>
                        <span className="mt-1 block h-1 rounded bg-[#EEE7DA]"><span className="block h-1 rounded bg-[#B5745A]" style={{ width: `${(v / WASTE_ITEMS[0][2]) * 100}%`, opacity: 0.75 }} /></span>
                      </span>
                      <span className="text-right text-[#6B6F68]">{kg(k)}</span>
                      <span className="text-right">{usd(v)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <Label>Por causa</Label>
                <ul className="flex flex-col gap-1.5 text-[12.5px]">
                  {WASTE_CAUSES.map(([n, p]) => (
                    <li key={n} className="grid grid-cols-[1fr_90px_38px] items-center gap-2">
                      <span>{n}</span>
                      <span className="h-1.5 rounded bg-[#EEE7DA]"><span className="block h-1.5 rounded bg-[#B9A88C]" style={{ width: `${p}%` }} /></span>
                      <span className="text-right text-[#6B6F68]">{p} %</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div>
              <Label>Últimos descartes detectados</Label>
              <table className="w-full text-[12.5px]">
                <tbody>
                  {WASTE_LOG.map(([t, n, k, v, st, cause]) => (
                    <tr key={t} className="border-t border-[#EEE7DA] align-top first:border-0">
                      <td className="w-[44px] py-2 text-[#6B6F68]">{t}</td>
                      <td className="py-2">{n}<span className="block text-[11.5px] text-[#6B6F68]">{st} · {cause}</span></td>
                      <td className="w-[72px] py-2 text-right">{usd(v)}<span className="block text-[11.5px] text-[#6B6F68]">{kg(k)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>

        {/* Pronóstico de preparación */}
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Pronóstico de preparación por servicio</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-[#6B6F68]">Cuánto dejar listo antes de cada servicio, según reservas, personas contadas, clima y lo que se descartó.</p>
            </div>
            <div className="flex rounded-md border border-[#E3DACA] p-0.5" role="tablist" aria-label="Servicio">
              {SERVICES.map((s) => (
                <button key={s.id} role="tab" aria-selected={s.id === serviceId} onClick={() => setServiceId(s.id)}
                  className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${s.id === serviceId ? "bg-[#425244] text-[#F6F1E8]" : "text-[#5C6059] hover:bg-[#EEF1EA]"}`}>{s.label}</button>
              ))}
            </div>
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1.7fr_1fr]">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D85]">
                  <th className="pb-2 font-medium">Producto</th>
                  <th className="pb-2 text-right font-medium">Preparar</th>
                  <th className="w-[110px] pb-2 text-right font-medium">Vs. habitual</th>
                  <th className="hidden pb-2 pl-5 font-medium sm:table-cell">Por qué</th>
                </tr>
              </thead>
              <tbody>
                {service.items.map(([n, q, d, why]) => (
                  <tr key={n} className="border-t border-[#EEE7DA]">
                    <td className="py-2">{n}</td>
                    <td className="py-2 text-right font-semibold text-[#2B372D]">{q}</td>
                    <td className="py-2 text-right text-[#6B6F68]">{d === 0 ? "igual" : `${d > 0 ? "+" : "−"}${Math.abs(d)}`}</td>
                    <td className="hidden py-2 pl-5 text-[#5C6059] sm:table-cell">{why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-col gap-px self-start overflow-hidden rounded-md border border-[#E3DACA] bg-[#E3DACA]">
              <div className="grid grid-cols-2 gap-px">
                <Stat k="Cubiertos previstos" v={service.covers} sub={`${service.reservas} reservas`} />
                <Stat k="Merma evitada" v={usd(service.ahorro)} sub="estimado del servicio" />
              </div>
              <div className="bg-[#EEF1EA] px-4 py-3 text-[12.5px] leading-relaxed text-[#3B4039]">
                <b className="font-semibold text-[#2B372D]">En qué se basa.</b> {service.basis}
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

const Stat = ({ k, v, sub }) => (
  <div className="bg-[#FCF9F4] px-4 py-3">
    <div className="text-[11.5px] text-[#6B6F68]">{k}</div>
    <div className="mt-0.5 text-[17px] font-semibold text-[#2B372D]">{v}</div>
    <div className="text-[11.5px] text-[#6B6F68]">{sub}</div>
  </div>
);

// Posiciones fijas dentro de cada zona de la vista cenital; se muestran tantas como personas contadas.
const SPOTS = Array.from({ length: 40 }, (_, i) => [14 + ((i * 37) % 100), 30 + ((i * 53) % 118)]);

function RoomFeed({ zones }) {
  const boxes = [[14, 128], [156, 128], [298, 128]];
  const total = zones.reduce((s, z) => s + z.n, 0);
  return (
    <figure className="overflow-hidden rounded-md bg-[#151816]">
      <svg viewBox="0 0 440 250" className="block w-full" role="img" aria-label="Vista cenital simulada de la sala con el conteo de personas por zona">
        <rect width="440" height="250" fill="#151816" />
        {zones.map((z, i) => {
          const [x, w] = boxes[i];
          return (
            <g key={z.name} transform={`translate(${x} 22)`}>
              <rect width={w} height="180" rx="4" fill="#1F2620" stroke="#3A473C" />
              <text x="8" y="16" fontSize="9.5" fill="#6F8177" letterSpacing="1">{z.name.toUpperCase()}</text>
              {SPOTS.slice(0, Math.min(z.n, SPOTS.length)).map(([px, py], j) => (
                <g key={j}><circle cx={px} cy={py} r="5" fill="#425244" /><circle cx={px} cy={py} r="8" fill="none" stroke="#8FA096" strokeWidth="0.75" strokeDasharray="2 2" /></g>
              ))}
              <rect x={w - 34} y="154" width="28" height="18" rx="3" fill="#151816" stroke="#BFA067" />
              <text x={w - 20} y="167" fontSize="10.5" fill="#E8E4D9" textAnchor="middle">{z.n}</text>
            </g>
          );
        })}
        <text x="428" y="240" fontSize="9" fill="#6F8177" textAnchor="end">CAM 01 · SALA · SIMULACIÓN</text>
      </svg>
      <figcaption className="flex items-center gap-2 border-t border-[#3A473C] px-3 py-2 text-[11.5px] text-[#A9B4AD]"><Camera size={13} strokeWidth={1.6} /> {total} personas contadas en sala · actualizado hace unos segundos</figcaption>
    </figure>
  );
}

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
      <figcaption className="flex items-center gap-2 border-t border-[#3A473C] px-3 py-2 text-[11.5px] text-[#A9B4AD]"><Camera size={13} strokeWidth={1.6} /> 3 personas en línea · 1 descarte en los últimos 10 min</figcaption>
    </figure>
  );
}
