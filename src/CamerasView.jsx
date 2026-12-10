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

const Card = ({ children }) => <section className="rounded-lg border border-[#E4E4E0] bg-[#FFFFFF] p-5">{children}</section>;
const CardTitle = ({ children }) => <h2 className="th-display text-[22px] text-[#13241A]">{children}</h2>;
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
  // Nunca baja de las personas que se ven en las fotos de las cámaras, para que el conteo coincida con la imagen.
  const inFrame = ROOM_CAMS.reduce((n, c) => n + c.people.length, 0);
  const inRoom = open ? Math.max(inFrame, Math.round(EXPECTED[hourIx] * 0.94)) + [0, 1, 2, 1, 0, 1][tick % 6] : 0;
  const kitchen = open ? KITCHEN_CAM.people.length : 0;
  const zones = useMemo(() => {
    const extra = Math.max(0, inRoom - inFrame);
    const counts = ZONES.map(([, share], i) => (open ? ROOM_CAMS[i].people.length : 0) + Math.floor(extra * share));
    counts[0] += inRoom - counts.reduce((a, b) => a + b, 0); // el resto va a la terraza
    return ZONES.map(([name, , cap], i) => ({ name, cap, n: counts[i] }));
  }, [inRoom, open]);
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
        <section aria-label="Lectura de cámaras en tiempo real" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#E4E4E0] lg:grid-cols-4">
          {kpis.map((x) => (
            <div key={x.k} className="bg-[#FFFFFF] px-5 py-4">
              <div className="text-[12px] text-[#6A6F6A]">{x.k}</div>
              <div className="th-display mt-1 text-[34px] leading-none text-[#13241A]" style={{ fontVariantNumeric: "tabular-nums lining-nums" }}>{x.v}</div>
              <div className="mt-2 text-[11.5px] text-[#6A6F6A]">{x.note}</div>
            </div>
          ))}
        </section>

        {/* Aforo */}
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Personas en el restaurante</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Las cámaras de sala cuentan quién entra, quién sale y cuántas personas hay por zona. Solo se guardan los conteos.</p>
            </div>
            <Privacy />
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1.1fr_0.8fr_1.3fr]">
            <RoomFeed zones={zones} open={open} />
            <div>
              <Label>Por zona · ahora</Label>
              <ul className="flex flex-col gap-3 text-[12.5px]">
                {zones.map((z) => (
                  <li key={z.name}>
                    <div className="flex items-baseline justify-between"><span>{z.name}</span><span className="text-[#6A6F6A]"><b className="font-semibold text-[#13241A]">{z.n}</b> de {z.cap}</span></div>
                    <div className="mt-1 h-1.5 rounded bg-[#EEEEEA]"><div className="h-1.5 rounded bg-[#8FA590] transition-[width] duration-700" style={{ width: `${Math.min(100, (z.n / z.cap) * 100)}%` }} /></div>
                  </li>
                ))}
                <li className="flex items-baseline justify-between border-t border-[#EEEEEA] pt-3"><span>Cocina</span><span className="text-[#6A6F6A]"><b className="font-semibold text-[#13241A]">{kitchen}</b> en línea</span></li>
              </ul>
              <p className="mt-3 text-[12px] leading-relaxed text-[#5C6059]">El conteo alimenta el pronóstico de demanda y avisa al anfitrión cuando una zona pasa del 90 % de su aforo.</p>
            </div>
            <div>
              <Label>Personas en sala por hora</Label>
              <div className="mb-1 flex gap-x-5 text-[11.5px] text-[#5C6059]">
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#DDD6CA]" />Previsto</span>
                <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-[#13241A]" />Contado por cámara</span>
              </div>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chart} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEEEEA" />
                    <XAxis dataKey="h" tickLine={false} axisLine={{ stroke: "#D9D9D4" }} tick={{ fill: "#6A6F6A", fontSize: 10.5 }} interval={1} />
                    <YAxis width={28} tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: "#6A6F6A", fontSize: 11 }} />
                    <Tooltip cursor={{ fill: "rgba(26,46,37,.05)" }} contentStyle={{ background: "#FFFFFF", border: "1px solid #D9D9D4", borderRadius: 6, fontSize: 12, boxShadow: "none" }}
                      formatter={(v, n) => [`${v} personas`, n === "previsto" ? "Previsto" : "Contado"]} />
                    <Bar dataKey="previsto" fill="#DDD6CA" radius={[3, 3, 0, 0]} maxBarSize={26} />
                    <Line type="monotone" dataKey="real" stroke="#13241A" strokeWidth={2} dot={{ r: 2.5, fill: "#13241A" }} connectNulls={false} />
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
              <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">La cámara sobre el punto de descarte reconoce el producto, estima el peso y lo valora al costo de receta.</p>
            </div>
            <Privacy />
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1.1fr_1fr_1fr]">
            <KitchenFeed open={open} />
            <div className="flex flex-col gap-4">
              <div>
                <Label>Por producto · hoy</Label>
                <ul className="flex flex-col gap-2 text-[12.5px]">
                  {WASTE_ITEMS.map(([n, k, v]) => (
                    <li key={n} className="grid grid-cols-[1fr_52px_56px] items-center gap-2">
                      <span className="min-w-0">
                        <span className="block truncate">{n}</span>
                        <span className="mt-1 block h-1 rounded bg-[#EEEEEA]"><span className="block h-1 rounded bg-[#B5745A]" style={{ width: `${(v / WASTE_ITEMS[0][2]) * 100}%`, opacity: 0.75 }} /></span>
                      </span>
                      <span className="text-right text-[#6A6F6A]">{kg(k)}</span>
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
                      <span className="h-1.5 rounded bg-[#EEEEEA]"><span className="block h-1.5 rounded bg-[#B9A88C]" style={{ width: `${p}%` }} /></span>
                      <span className="text-right text-[#6A6F6A]">{p} %</span>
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
                    <tr key={t} className="border-t border-[#EEEEEA] align-top first:border-0">
                      <td className="w-[44px] py-2 text-[#6A6F6A]">{t}</td>
                      <td className="py-2">{n}<span className="block text-[11.5px] text-[#6A6F6A]">{st} · {cause}</span></td>
                      <td className="w-[72px] py-2 text-right">{usd(v)}<span className="block text-[11.5px] text-[#6A6F6A]">{kg(k)}</span></td>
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
              <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Cuánto dejar listo antes de cada servicio, según reservas, personas contadas, clima y lo que se descartó.</p>
            </div>
            <div className="flex rounded-md border border-[#E4E4E0] p-0.5" role="tablist" aria-label="Servicio">
              {SERVICES.map((s) => (
                <button key={s.id} role="tab" aria-selected={s.id === serviceId} onClick={() => setServiceId(s.id)}
                  className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${s.id === serviceId ? "bg-[#13241A] text-[#F3F3F1]" : "text-[#5C6059] hover:bg-[#F1F4F1]"}`}>{s.label}</button>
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
                  <tr key={n} className="border-t border-[#EEEEEA]">
                    <td className="py-2">{n}</td>
                    <td className="py-2 text-right font-semibold text-[#13241A]">{q}</td>
                    <td className="py-2 text-right text-[#6A6F6A]">{d === 0 ? "igual" : `${d > 0 ? "+" : "−"}${Math.abs(d)}`}</td>
                    <td className="hidden py-2 pl-5 text-[#5C6059] sm:table-cell">{why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-col gap-px self-start overflow-hidden rounded-md border border-[#E4E4E0] bg-[#E4E4E0]">
              <div className="grid grid-cols-2 gap-px">
                <Stat k="Cubiertos previstos" v={service.covers} sub={`${service.reservas} reservas`} />
                <Stat k="Merma evitada" v={usd(service.ahorro)} sub="estimado del servicio" />
              </div>
              <div className="bg-[#F1F4F1] px-4 py-3 text-[12.5px] leading-relaxed text-[#3B4039]">
                <b className="font-semibold text-[#13241A]">En qué se basa.</b> {service.basis}
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

const Stat = ({ k, v, sub }) => (
  <div className="bg-[#FFFFFF] px-4 py-3">
    <div className="text-[11.5px] text-[#6A6F6A]">{k}</div>
    <div className="mt-0.5 text-[17px] font-semibold text-[#13241A]">{v}</div>
    <div className="text-[11.5px] text-[#6A6F6A]">{sub}</div>
  </div>
);

/* Cámaras con fotos reales de referencia (Pexels). Las detecciones son simuladas:
   cada persona es [x, y, ancho, alto, cabezaX, cabezaY, radio] sobre una imagen de 900 × 600. */
const IMG = (name) => `${import.meta.env.BASE_URL}cameras/${name}.jpg`;
const ROOM_CAMS = [
  { zone: "Terraza", cam: "CAM 01", src: IMG("terraza"), alt: "Terraza con comensales vista desde arriba", people: [
    [125, 132, 45, 50, 152, 143, 13], [65, 165, 45, 60, 82, 180, 13], [95, 180, 65, 70, 112, 192, 13], [135, 170, 55, 85, 152, 182, 13],
    [300, 140, 45, 75, 320, 152, 13], [325, 120, 35, 50, 340, 130, 12], [398, 170, 35, 50, 415, 183, 13], [452, 160, 42, 55, 473, 170, 13],
    [400, 197, 55, 110, 428, 212, 14], [455, 200, 50, 80, 482, 213, 14], [530, 190, 50, 80, 548, 205, 14], [465, 210, 90, 220, 518, 225, 15],
    [708, 165, 40, 60, 725, 178, 13], [648, 200, 75, 175, 706, 212, 14], [728, 205, 62, 110, 757, 220, 15], [112, 375, 105, 155, 160, 395, 20],
    [275, 378, 130, 165, 328, 398, 21], [755, 300, 145, 210, 872, 318, 22],
  ] },
  { zone: "Salón", cam: "CAM 02", src: IMG("salon"), alt: "Salón del restaurante con mesas ocupadas visto desde arriba", people: [
    [325, 312, 40, 50, 345, 322, 10], [303, 328, 35, 50, 318, 338, 10], [412, 315, 35, 45, 428, 325, 10], [395, 340, 50, 110, 422, 350, 11],
    [280, 360, 40, 55, 298, 370, 11], [298, 385, 48, 50, 312, 393, 11], [340, 403, 50, 85, 368, 413, 11], [300, 468, 65, 70, 322, 478, 13],
    [112, 455, 90, 125, 140, 468, 14], [170, 432, 45, 60, 188, 440, 12], [527, 297, 45, 95, 550, 305, 10], [612, 295, 55, 105, 637, 303, 10],
    [662, 292, 38, 95, 680, 300, 10],
  ] },
  { zone: "Barra y espera", cam: "CAM 03", src: IMG("barra"), alt: "Barra con clientes sentados y el bartender", people: [
    [5, 290, 150, 290, 115, 320, 34], [135, 292, 130, 260, 220, 330, 38], [240, 272, 190, 320, 335, 312, 42], [437, 253, 113, 155, 485, 272, 22],
    [505, 303, 210, 290, 625, 342, 42], [715, 275, 185, 320, 868, 312, 38],
  ] },
];
const KITCHEN_CAM = { src: IMG("cocina"), people: [[40, 95, 325, 465, 95, 255, 62], [395, 160, 235, 375, 528, 215, 46], [608, 128, 150, 395, 655, 178, 44], [725, 120, 172, 420, 862, 190, 40]] };

const px = (v, total) => `${(v / total) * 100}%`;

// Marco de detección por persona y desenfoque sobre la cabeza, como lo haría la cámara en el dispositivo.
function Detections({ people }) {
  return people.map(([x, y, w, h, hx, hy, r], i) => (
    <React.Fragment key={i}>
      <span aria-hidden="true" className="absolute rounded-full" style={{ left: px(hx - r, 900), top: px(hy - r, 600), width: px(r * 2, 900), height: px(r * 2, 600), backdropFilter: "blur(7px)", WebkitBackdropFilter: "blur(7px)", background: "rgba(13,23,17,.18)" }} />
      <span aria-hidden="true" className="absolute border border-dashed border-white/80" style={{ left: px(x, 900), top: px(y, 600), width: px(w, 900), height: px(h, 600) }}>
        {w >= 85 && <span className="absolute -top-[13px] left-0 whitespace-nowrap bg-[#0D1711]/70 px-1 text-[8.5px] leading-[12px] text-white">P-{String(i + 1).padStart(2, "0")} · anónimo</span>}
      </span>
    </React.Fragment>
  ));
}

const Hud = ({ children }) => (
  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-[#0D1711]/90 to-transparent px-3 pb-2 pt-8 text-[10.5px] tracking-[0.06em] text-white">{children}</div>
);
const Rec = () => <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E0553D]" />EN VIVO</span>;

const Closed = () => (
  <div className="absolute inset-0 flex items-center justify-center bg-[#0D1711]/80 text-[12.5px] text-white">Restaurante cerrado · sin detecciones</div>
);

function RoomFeed({ zones, open }) {
  const [ix, setIx] = useState(0);
  const cam = ROOM_CAMS[ix], z = zones[ix];
  const total = zones.reduce((s, x) => s + x.n, 0);
  return (
    <figure className="overflow-hidden rounded-md bg-[#0D1711]">
      <div className="flex gap-px bg-[#0D1711] p-1" role="tablist" aria-label="Cámara de sala">
        {ROOM_CAMS.map((c, i) => (
          <button key={c.cam} role="tab" aria-selected={i === ix} onClick={() => setIx(i)}
            className={`flex-1 rounded-[3px] px-2 py-1.5 text-[11.5px] font-medium transition-colors ${i === ix ? "bg-white text-[#13241A]" : "text-[#A9B4AD] hover:text-white"}`}>
            {c.zone} · {zones[i].n}
          </button>
        ))}
      </div>
      <div className="relative aspect-[3/2] overflow-hidden">
        <img src={cam.src} alt={cam.alt} className="absolute inset-0 h-full w-full object-cover" />
        {open ? <Detections people={cam.people} /> : <Closed />}
        <Hud>
          <span>{cam.cam} · {cam.zone.toUpperCase()}<span className="block text-[13px] font-semibold tracking-normal">{z.n} de {z.cap} personas en la zona</span></span>
          <Rec />
        </Hud>
      </div>
      <figcaption className="flex items-center gap-2 border-t border-[#3A473C] px-3 py-2 text-[11.5px] text-[#A9B4AD]"><Camera size={13} strokeWidth={1.6} className="shrink-0" /> {total} personas contadas en sala · foto de referencia, detección simulada</figcaption>
    </figure>
  );
}

function KitchenFeed({ open }) {
  return (
    <figure className="overflow-hidden rounded-md bg-[#0D1711]">
      <div className="relative aspect-[3/2] overflow-hidden">
        <img src={KITCHEN_CAM.src} alt="Cocina con cuatro cocineros en la línea caliente" className="absolute inset-0 h-full w-full object-cover" />
        {open ? <>
        <Detections people={KITCHEN_CAM.people} />
        <span className="absolute border-[1.5px] border-[#E0A98C]" style={{ left: px(40, 900), top: px(448, 600), width: px(120, 900), height: px(70, 600) }} aria-hidden="true" />
        <div className="absolute rounded-[3px] border border-[#E0A98C] bg-[#0D1711]/85 px-2 py-1 text-[10.5px] leading-snug text-white" style={{ left: px(170, 900), top: px(452, 600) }}>
          <span className="block text-[#E0A98C]">Descarte detectado · 19:42</span>Bife de chorizo · 0,3 kg · $7,80
        </div>
        </> : <Closed />}
        <Hud><span>CAM 04 · COCINA · PARRILLA</span><Rec /></Hud>
      </div>
      <figcaption className="flex items-center gap-2 border-t border-[#3A473C] px-3 py-2 text-[11.5px] text-[#A9B4AD]"><Camera size={13} strokeWidth={1.6} className="shrink-0" /> {open ? "4 personas en línea · 1 descarte en los últimos 10 min" : "Cocina cerrada"} · foto de referencia</figcaption>
    </figure>
  );
}
