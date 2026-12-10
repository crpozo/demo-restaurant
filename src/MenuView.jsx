import React, { useState } from "react";
import { ArrowDownRight, ArrowUpRight, Check, ChefHat, Sparkles } from "lucide-react";

/* Vista · Menú: qué eligen y qué les gusta a los comensales, y qué proponer a partir de eso.
   Todos los datos son de demostración. */

const usd0 = (n) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

// [plato, pedidos en la semana, % de comensales que lo valoran bien, margen %, cambio de pedidos vs. semana anterior %]
const DISHES = [
  ["Bife de chorizo", 142, 94, 58, 12], ["Hamburguesa Tree House", 128, 91, 64, 4], ["Ceviche peruano", 117, 96, 71, 21],
  ["Gyozas de cangrejo", 96, 90, 68, 6], ["Risotto de camarón y pulpo", 88, 93, 62, 17], ["Salmón al grill", 74, 82, 52, -14],
  ["Tomahawk", 61, 97, 49, 9], ["Pulpo al grill", 57, 95, 44, 11], ["Risotto de campo", 52, 86, 73, 2],
  ["Carpaccio de pulpo acevichado", 43, 88, 59, -3], ["Corvina de roca", 39, 79, 47, -18], ["Langostinos al tequila", 34, 84, 41, -9],
].map(([name, orders, liked, margin, trend]) => ({ name, orders, liked, margin, trend }));

const POPULAR = 70, PROFITABLE = 58; // umbrales de la matriz: pedidos por semana y margen %
const GROUPS = [
  { id: "estrella", label: "Estrellas", hint: "Se piden mucho y dejan buen margen", action: "Mantener y destacar en la carta", test: (d) => d.orders >= POPULAR && d.margin >= PROFITABLE, color: "#8FA590" },
  { id: "caballo", label: "Populares de bajo margen", hint: "Se piden mucho, dejan poco", action: "Ajustar porción, guarnición o precio", test: (d) => d.orders >= POPULAR && d.margin < PROFITABLE, color: "#DDBB78" },
  { id: "enigma", label: "Rentables poco pedidos", hint: "Buen margen, pocos pedidos", action: "Recomendar en mesa y en el menú del chef", test: (d) => d.orders < POPULAR && d.margin >= PROFITABLE, color: "#C99672" },
  { id: "revisar", label: "Por revisar", hint: "Pocos pedidos y poco margen", action: "Reformular o retirar", test: (d) => d.orders < POPULAR && d.margin < PROFITABLE, color: "#DEDDD6" },
];

const CHEF_MENUS = [
  {
    id: "brasa", name: "Brasa y mar", price: 42, unit: "por persona", cost: 31, demand: "110 a 130 menús",
    courses: [
      ["Entrada", "Ceviche peruano con leche de tigre ahumada"],
      ["Fuerte", "Bife de chorizo con chimichurri de hierbas, o risotto de camarón y pulpo"],
      ["Postre", "Volcán de chocolate"],
      ["Maridaje", "Negroni de la casa o copa de malbec"],
    ],
    why: ["Junta tres platos estrella: el ceviche subió 21 % esta semana y el risotto 17 %.", "El 94 % de quienes piden el bife lo valoran bien.", "El costo queda en 31 %, bajo la meta de 33 %."],
  },
  {
    id: "jardin", name: "Del jardín", price: 36, unit: "por persona", cost: 29, demand: "60 a 80 menús",
    courses: [
      ["Entrada", "Carpaccio de pulpo acevichado"],
      ["Fuerte", "Risotto de campo con hongos, o ceviche tibio de corvina de roca"],
      ["Postre", "Crème brûlée"],
      ["Maridaje", "Fruitonic o gin tonic"],
    ],
    why: ["Da salida a dos platos rentables que casi no se piden: risotto de campo y carpaccio.", "La corvina cayó 18 %: se prueba en otra preparación antes de retirarla.", "Opción vegetariana completa, que hoy piden 1 de cada 9 mesas."],
  },
  {
    id: "compartir", name: "Para compartir", price: 78, unit: "por pareja", cost: 34, demand: "45 a 55 menús",
    courses: [
      ["Entrada", "Sampler Full House"],
      ["Fuerte", "Tomahawk para dos con papas rústicas"],
      ["Postre", "Trilogía de brownies"],
      ["Maridaje", "Jarra de sangría"],
    ],
    why: ["El tomahawk es el plato mejor valorado (97 %), pero su margen es bajo: en menú cerrado mejora.", "Viernes y sábado, el 41 % de las mesas son de cuatro o más personas.", "Sube el ticket promedio de la mesa cerca de 9 dólares."],
  },
];

const NEW_DISHES = [
  { name: "Tiradito de pulpo al carbón", type: "Entrada", demand: 45, margin: 63, why: "El pulpo al grill gusta al 95 %, pero deja 44 % de margen. En porción de entrada rinde más y usa el mismo producto." },
  { name: "Hamburguesa de picanha Angus", type: "Fuerte", demand: 60, margin: 61, why: "La hamburguesa es el segundo plato más pedido y la picanha deja recorte que hoy no se aprovecha." },
  { name: "Ceviche de corvina de roca", type: "Entrada", demand: 50, margin: 66, why: "El ceviche crece 21 % y la corvina cae 18 %. Mismo pescado, en la preparación que más eligen." },
  { name: "Carajillo frozen", type: "Bebida", demand: 70, margin: 74, why: "Cuatro de cada diez mesas piden café después de cenar, y el carajillo es el más pedido de la noche." },
];

const Card = ({ children }) => <section className="rounded-lg border border-[#E4E4E0] bg-white p-5">{children}</section>;
const CardTitle = ({ children }) => <h2 className="th-display text-[22px] text-[#13241A]">{children}</h2>;
const Label = ({ children }) => <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A8D85]">{children}</div>;

function nextWeek() {
  const d = new Date();
  d.setDate(d.getDate() + ((10 - d.getDay()) % 7 || 7)); // próximo miércoles: el restaurante abre de miércoles a domingo
  const end = new Date(d); end.setDate(d.getDate() + 4);
  const f = (x) => x.toLocaleDateString("es-EC", { day: "numeric", month: "long" });
  return d.getMonth() === end.getMonth() ? `${d.getDate()} al ${f(end)}` : `${f(d)} al ${f(end)}`;
}

export default function MenuView() {
  const [menuId, setMenuId] = useState("brasa");
  const [approved, setApproved] = useState(null);
  const [testing, setTesting] = useState([]);
  const menu = CHEF_MENUS.find((m) => m.id === menuId);
  const top = DISHES[0], best = DISHES.reduce((a, d) => (d.liked > a.liked ? d : a));
  const total = DISHES.reduce((s, d) => s + d.orders, 0);
  const margin = DISHES.reduce((s, d) => s + d.margin * d.orders, 0) / total;
  const kpis = [
    { k: "Platos fuertes y entradas vendidos", v: total, note: "Esta semana · 8 % más que la anterior" },
    { k: "El más pedido", v: top.name, note: `${top.orders} pedidos · ${top.liked} % lo valora bien`, small: true },
    { k: "El que más gusta", v: best.name, note: `${best.liked} % lo valora bien · ${best.orders} pedidos`, small: true },
    { k: "Margen promedio de la carta", v: `${margin.toFixed(1).replace(".", ",")} %`, note: "Meta 60,0 %" },
  ];

  return (
    <div className="th-scroll h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-5 p-5">
        <section aria-label="Resumen de la carta" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#E4E4E0] lg:grid-cols-4">
          {kpis.map((x) => (
            <div key={x.k} className="bg-white px-5 py-4">
              <div className="text-[12px] text-[#6A6F6A]">{x.k}</div>
              <div className={`th-display mt-1 text-[#13241A] ${x.small ? "text-[24px] leading-[34px]" : "text-[34px] leading-none"}`}>{x.v}</div>
              <div className="mt-2 text-[11.5px] text-[#6A6F6A]">{x.note}</div>
            </div>
          ))}
        </section>

        {/* Menú del chef */}
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Menú del chef de la semana</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Tres propuestas para la semana del {nextWeek()}, armadas con lo que más se pidió y mejor se valoró.</p>
            </div>
            <div className="flex rounded-md border border-[#E4E4E0] p-0.5" role="tablist" aria-label="Propuesta">
              {CHEF_MENUS.map((m) => (
                <button key={m.id} role="tab" aria-selected={m.id === menuId} onClick={() => setMenuId(m.id)}
                  className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${m.id === menuId ? "bg-[#13241A] text-white" : "text-[#5C6059] hover:bg-[#F1F4F1]"}`}>
                  {approved === m.id && <Check size={12} />}{m.name}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <div className="rounded-md bg-[#13241A] p-6 text-white">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-[#E0A98C]"><ChefHat size={14} strokeWidth={1.6} /> Propuesta del chef</div>
              <h3 className="th-display mt-2 text-[30px] leading-tight">{menu.name}</h3>
              <dl className="mt-4 flex flex-col">
                {menu.courses.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[84px_1fr] gap-3 border-t border-white/15 py-2.5 text-[13px]">
                    <dt className="text-[#A9B4AD]">{k}</dt><dd className="leading-snug">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div><span className="th-display text-[30px] leading-none">{usd0(menu.price)}</span> <span className="text-[12px] text-[#A9B4AD]">{menu.unit}</span></div>
                <button onClick={() => setApproved(approved === menu.id ? null : menu.id)} aria-pressed={approved === menu.id}
                  className={`flex items-center gap-2 rounded-[3px] px-4 py-2.5 text-[13px] font-medium transition-colors ${approved === menu.id ? "bg-[#8FA590] text-[#13241A]" : "bg-white text-[#13241A] hover:bg-[#F1F4F1]"}`}>
                  <Check size={14} /> {approved === menu.id ? "Aprobado para la semana" : "Aprobar para la semana"}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[#E4E4E0] bg-[#E4E4E0]">
                <div className="bg-white px-4 py-3"><div className="text-[11.5px] text-[#6A6F6A]">Costo de alimentos</div><div className="mt-0.5 text-[17px] font-semibold text-[#13241A]">{menu.cost} %</div><div className="text-[11.5px] text-[#6A6F6A]">meta máx. 33 %</div></div>
                <div className="bg-white px-4 py-3"><div className="text-[11.5px] text-[#6A6F6A]">Demanda estimada</div><div className="mt-0.5 text-[17px] font-semibold text-[#13241A]">{menu.demand}</div><div className="text-[11.5px] text-[#6A6F6A]">en la semana</div></div>
              </div>
              <div>
                <Label>Por qué este menú</Label>
                <ul className="flex flex-col gap-2 text-[12.5px] leading-relaxed text-[#3B4039]">
                  {menu.why.map((w) => <li key={w} className="flex gap-2"><Sparkles size={13} strokeWidth={1.6} className="mt-1 shrink-0 text-[#9C5F43]" />{w}</li>)}
                </ul>
              </div>
              <p className="mt-auto border-t border-[#EEEEEA] pt-3 text-[12px] leading-relaxed text-[#5C6059]">
                {approved ? `"${CHEF_MENUS.find((m) => m.id === approved).name}" queda programado: cocina lo ve en el pronóstico de preparación y el agente de voz puede ofrecerlo.` : "Al aprobar una propuesta, cocina la recibe en el pronóstico de preparación y el agente de voz puede ofrecerla."}
              </p>
            </div>
          </div>
        </Card>

        <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
          {/* Ranking */}
          <Card>
            <CardTitle>Lo que eligen y lo que les gusta</CardTitle>
            <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Pedidos de la semana por plato, cuántos comensales lo valoran bien y el margen que deja.</p>
            <table className="mt-4 w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.08em] text-[#8A8D85]">
                  <th className="pb-2 font-medium">Plato</th>
                  <th className="pb-2 text-right font-medium">Pedidos</th>
                  <th className="hidden w-[64px] pb-2 text-right font-medium sm:table-cell">Cambio</th>
                  <th className="w-[62px] pb-2 text-right font-medium">Gusta</th>
                  <th className="w-[62px] pb-2 text-right font-medium">Margen</th>
                </tr>
              </thead>
              <tbody>
                {DISHES.map((d) => (
                  <tr key={d.name} className="border-t border-[#EEEEEA]">
                    <td className="py-2">
                      <span className="block">{d.name}</span>
                      <span className="mt-1 block h-1 rounded bg-[#EEEEEA]"><span className="block h-1 rounded bg-[#8FA590]" style={{ width: `${(d.orders / DISHES[0].orders) * 100}%` }} /></span>
                    </td>
                    <td className="py-2 pl-3 text-right font-semibold text-[#13241A]">{d.orders}</td>
                    <td className={`hidden py-2 text-right sm:table-cell ${d.trend < 0 ? "text-[#9C5F43]" : "text-[#4F7A5E]"}`}>
                      <span className="inline-flex items-center gap-0.5">{d.trend < 0 ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />}{Math.abs(d.trend)} %</span>
                    </td>
                    <td className="py-2 text-right">{d.liked} %</td>
                    <td className={`py-2 text-right ${d.margin < PROFITABLE ? "text-[#9C5F43]" : ""}`}>{d.margin} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div className="flex flex-col gap-5">
            {/* Matriz */}
            <Card>
              <CardTitle>Qué hacer con cada plato</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Según cuánto se pide (desde {POPULAR} por semana) y cuánto deja (desde {PROFITABLE} % de margen).</p>
              <div className="mt-4 grid gap-px overflow-hidden rounded-md border border-[#E4E4E0] bg-[#E4E4E0] sm:grid-cols-2">
                {GROUPS.map((g) => (
                  <div key={g.id} className="bg-white p-3.5">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[#13241A]"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: g.color }} />{g.label}</div>
                    <div className="text-[11.5px] text-[#6A6F6A]">{g.hint}</div>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {DISHES.filter(g.test).map((d) => <li key={d.name} className="rounded-[3px] border border-[#E4E4E0] px-1.5 py-0.5 text-[11.5px]">{d.name}</li>)}
                    </ul>
                    <div className="mt-2 text-[11.5px] font-medium text-[#9C5F43]">{g.action}</div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>

        {/* Platos nuevos */}
        <Card>
          <CardTitle>Platos nuevos para probar</CardTitle>
          <p className="mt-0.5 text-[12.5px] text-[#6A6F6A]">Ideas que salen de cruzar lo que se pide, lo que gusta y lo que hoy deja poco margen o se desperdicia.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {NEW_DISHES.map((n) => {
              const on = testing.includes(n.name);
              return (
                <article key={n.name} className="flex flex-col rounded-md border border-[#E4E4E0] p-4">
                  <div className="text-[11px] uppercase tracking-[0.08em] text-[#9C5F43]">{n.type}</div>
                  <h3 className="th-display mt-1 text-[19px] leading-snug text-[#13241A]">{n.name}</h3>
                  <p className="mt-2 flex-1 text-[12.5px] leading-relaxed text-[#3B4039]">{n.why}</p>
                  <div className="mt-3 flex justify-between border-t border-[#EEEEEA] pt-2.5 text-[11.5px] text-[#6A6F6A]">
                    <span><b className="font-semibold text-[#13241A]">{n.demand}</b> pedidos/sem. est.</span><span><b className="font-semibold text-[#13241A]">{n.margin} %</b> margen</span>
                  </div>
                  <button onClick={() => setTesting((t) => (on ? t.filter((x) => x !== n.name) : [...t, n.name]))} aria-pressed={on}
                    className={`mt-3 flex items-center justify-center gap-2 rounded-[3px] px-3 py-2 text-[12.5px] font-medium transition-colors ${on ? "bg-[#13241A] text-white" : "border border-[#D3D9D3] text-[#13241A] hover:bg-[#F1F4F1]"}`}>
                    {on ? <><Check size={13} /> En prueba esta semana</> : "Probar como especial"}
                  </button>
                </article>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
