// Portada de /admin: el mes en curso de un vistazo.
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NOMBRE_CABANA as NOMBRE, type CabinId, type CabinMonth } from '@/lib/disponibilidad';
import { fechasEntre } from '@/lib/facturacion/indicadores';
import { libresRestantes, type ResumenMes } from '@/lib/facturacion/resumen';
import NombreHuesped from './nombre-huesped';
import EditarReserva from './editar-reserva';
import { fechaAR } from '@/lib/fecha';
import type { DatosModernos } from '@/lib/facturacion/resumen-moderno';
import { BarrasPorCabana, LineaAcumulada } from './graficos-resumen';
import GraficosModernos from './graficos-modernos';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const ddmm = fechaAR;

const tarjeta = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-valle-sand/40';
const titulo = 'text-sm font-medium text-valle-dark/70';

function Calendario({
  cabana,
  s,
  hoy,
  ocupadas,
  libres,
  enVivo,
  diasVivo,
}: {
  cabana: CabinId;
  s: ResumenMes;
  hoy: string;
  ocupadas: Set<string>;
  libres: number;
  enVivo: boolean;
  diasVivo: Set<string>;
}) {
  const dias = fechasEntre(s.desde, s.hasta);
  const vacios = (new Date(`${s.desde}T00:00:00Z`).getUTCDay() + 6) % 7;
  const noches = s.noches[cabana];
  const pagadas = new Set(s.nochesPagadas[cabana]);
  return (
    <div className={tarjeta}>
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="font-semibold text-valle-dark">{NOMBRE[cabana]}</h3>
        <span className="text-xs text-valle-dark/60">{libres} noches libres hasta fin de mes</span>
      </div>
      {!enVivo && (
        <p className="mb-2 text-xs text-valle-dark/60">No se pudo leer el calendario en vivo: se muestra lo guardado en Airtable.</p>
      )}
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {DIAS.map((d, i) => (
          <div key={i} className="pb-1 font-semibold text-valle-dark/50">{d}</div>
        ))}
        {Array.from({ length: vacios }, (_, i) => <div key={`v${i}`} />)}
        {dias.map((dia) => {
          const quien = ocupadas.has(dia) ? (noches[dia] ?? 'Ocupado') : undefined;
          const pagada = Boolean(quien) && pagadas.has(dia);
          const soloRegistro = Boolean(quien) && enVivo && !diasVivo.has(dia); // en Airtable, ya no en el calendario
          const pasado = dia < hoy;
          const color = pagada ? 'bg-emerald-500 text-white' : soloRegistro ? 'bg-sky-200 text-sky-900' : 'bg-valle-sand text-valle-dark';
          const estilo = quien
            ? `${color} font-semibold ${pasado ? 'opacity-50' : ''}`
            : pasado
              ? 'text-valle-dark/25'
              : 'text-valle-dark/80';
          const esHoy = dia === hoy ? 'ring-2 ring-valle-brown' : '';
          return (
            <div
              key={dia}
              title={quien ? `${Number(dia.slice(8))}: ${quien}${pagada ? ' (pagada)' : ''}${soloRegistro ? ' (guardada en Airtable, ya no está en el calendario)' : ''}` : `${Number(dia.slice(8))}: libre`}
              className={`flex aspect-square items-center justify-center rounded-md ${estilo} ${esHoy}`}
            >
              {Number(dia.slice(8))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PreReservas({ s }: { s: ResumenMes }) {
  return (
    <div className={tarjeta}>
      <p className={titulo}>Pre-reservas del mes</p>
      <p className="mt-2 text-sm text-valle-dark">
        <b>{s.preReservas.pendientes}</b> pendientes · <b>{s.preReservas.pagadas}</b> pagadas · <b>{s.preReservas.vencidas}</b> vencidas
      </p>
    </div>
  );
}

function Proximos({ s }: { s: ResumenMes }) {
  return (
    <div className={tarjeta}>
      <p className={titulo}>{s.esMesActual ? 'Próximos ingresos' : 'Ingresos del mes'}</p>
      <ul className="mt-3 space-y-3">
        {s.proximos.map((p) => (
          <li key={`${p.cabana}${p.checkIn}`} className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-valle-sand/50 text-sm font-bold text-valle-brown">
              {p.huesped.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-valle-dark">{p.huesped.split(' - ')[0]}</p>
              <p className="text-xs text-valle-dark/60">
                {ddmm(p.checkIn)} → {ddmm(p.checkOut)} · {NOMBRE[p.cabana]}
              </p>
            </div>
          </li>
        ))}
        {s.proximos.length === 0 && <li className="text-sm text-valle-dark/60">No hay ingresos.</li>}
      </ul>
    </div>
  );
}

function mover(mes: string, delta: number): string {
  const i = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5)) - 1 + delta;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

// Reservas con ingreso en los últimos 3 días que todavía no se marcaron como pagadas.
type Accion = (form: FormData) => Promise<void>;

function PorCobrar({ s, tab, marcarPagada, modificar }: { s: ResumenMes; tab: string; marcarPagada: Accion; modificar: Accion }) {
  const fecha = fechaAR;
  return (
    <div className={tarjeta}>
      <p className={titulo}>Por cobrar: ingresos de los últimos 3 días sin marcar como pagados ({s.porCobrar.length})</p>
      <p className="text-xs text-valle-dark/60">
        Saldo pendiente del mes: {pesos(s.totales.saldoPendiente)} · <Link href="/admin?tab=recibos" className="font-semibold text-valle-brown underline">ver en Recibos</Link>
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-valle-dark/70">
            <tr>
              <th className="py-2 pr-3">Cabaña</th>
              <th className="pr-3">Huésped</th>
              <th className="pr-3">Fechas</th>
              <th className="pr-3">Noches</th>
              <th className="pr-3">Personas</th>
              <th className="pr-3">Total</th>
              <th className="pr-3">Seña (ARS)</th>
              <th className="pr-3">Estado</th>
              <th className="pr-3">Notas del calendario</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {s.porCobrar.map((r) => (
              <tr key={r.uid} className="border-t border-valle-sand/40 align-top">
                <td className="py-2 pr-3">{NOMBRE[r.cabana]}</td>
                <td className="pr-3"><NombreHuesped titulo={r.huesped} sinNombre={r.origen} /></td>
                <td className="whitespace-nowrap pr-3">{fecha(r.checkIn)} → {fecha(r.checkOut)}</td>
                <td className="pr-3">{r.noches}</td>
                <td className="pr-3">{r.personas ?? '—'}</td>
                <td className="whitespace-nowrap pr-3">{pesos(r.precio)}{r.precioEstimado && ' (aprox.)'}{typeof r.montoUsd === 'number' && <span className="block text-xs text-valle-dark/70">+ US$ {r.montoUsd.toLocaleString('es-AR')}</span>}</td>
                <td className="pr-3">{pesos(r.recibido)}</td>
                <td className="pr-3">{r.estado}</td>
                <td className="max-w-xs whitespace-pre-line pr-3 text-xs text-valle-dark/80">{r.descripcion || '—'}</td>
                <td className="flex items-start gap-2 py-1">
                  <EditarReserva r={r} sena={r.sena} recibido={r.recibido} volver={`/admin?tab=${tab}&mes=${s.mes}`} accion={modificar} />
                  {r.id && (
                    <form action={marcarPagada}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="mes" value={s.mes} />
                      <input type="hidden" name="tab" value={tab} />
                      <button className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                        Pagada
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {s.porCobrar.length === 0 && (
              <tr>
                <td colSpan={10} className="py-4 text-center text-valle-dark/60">No hay reservas pendientes de cobro.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// `vivo`: días ocupados leídos en vivo de los calendarios (como /calendario), más
// las reservas guardadas en Airtable (ej. Booking pasadas, que Booking borra de su iCal).
// Si una cabaña no se pudo leer, se usa solo lo guardado en Airtable.
export default function ResumenMesVista({
  s,
  hoy,
  vivo,
  marcarPagada,
  modificar,
  moderno,
}: {
  s: ResumenMes;
  hoy: string;
  vivo: CabinMonth[];
  marcarPagada: Accion;
  modificar: Accion;
  moderno?: DatosModernos; // con datos: versión con gráficos modernos (pestaña resumen2)
}) {
  const tab = moderno ? 'resumen2' : 'resumen';
  const cal = Object.fromEntries(
    s.cabanas.map((c) => {
      const busy = vivo.find((v) => v.id === c)?.busyNights;
      const diasVivo = new Set(busy ?? []);
      const ocupadas = new Set(fechasEntre(s.desde, s.hasta).filter((d) => diasVivo.has(d) || d in s.noches[c]));
      return [c, { ocupadas, diasVivo, enVivo: Boolean(busy), libres: libresRestantes(s.desde, s.hasta, hoy, ocupadas, c) }];
    }),
  ) as Partial<Record<CabinId, { ocupadas: Set<string>; diasVivo: Set<string>; enVivo: boolean; libres: number }>>;
  const libresTotal = s.cabanas.reduce((t, c) => t + (cal[c]?.libres ?? 0), 0);
  const nombreMes = `${MESES[Number(s.mes.slice(5)) - 1]} ${s.mes.slice(0, 4)}`;
  const url = (m: string) => `/admin?tab=${tab}&mes=${m}`;
  const flecha = 'inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-valle-dark shadow-sm ring-1 ring-valle-sand/40 hover:bg-valle-sand/30';
  const variacion =
    s.variacion === null ? 'Sin realizado para comparar' : `Realizado: ${s.variacion >= 0 ? '+' : ''}${s.variacion}% vs. ${s.esMesActual ? 'mismos días del ' : ''}mes anterior`;
  const barras = s.porCabana.map((c) => ({ nombre: NOMBRE[c.cabana], realizado: c.realizado, aprox: c.aprox, cobrado: c.cobrado }));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link href={url(mover(s.mes, -1))} className={flecha} aria-label="Mes anterior"><ChevronLeft size={20} /></Link>
        <h2 className="min-w-[14rem] text-center text-2xl font-bold text-valle-dark">Resumen de {nombreMes}</h2>
        <Link href={url(mover(s.mes, 1))} className={flecha} aria-label="Mes siguiente"><ChevronRight size={20} /></Link>
        {!s.esMesActual && (
          <Link href={`/admin?tab=${tab}`} className="rounded-full bg-valle-brown px-4 py-2 text-sm font-semibold text-valle-cream">
            Volver al mes actual
          </Link>
        )}
      </div>

      <PorCobrar s={s} tab={tab} marcarPagada={marcarPagada} modificar={modificar} />

      {moderno ? (
        <GraficosModernos
          d={moderno}
          mes={Number(s.mes.slice(5)) - 1}
          totalMes={s.totalMes}
          realizado={s.totales.realizado}
          aprox={s.totales.aprox}
          variacion={s.variacion}
          mismosDias={s.esMesActual}
          hayGastos={s.hayGastos}
          porDia={s.porDia.map((p) => p.acumulado)}
          ocupacion={s.cabanas.map((c) => ({ nombre: NOMBRE[c], pct: s.ocupacion[c] }))}
          ganancia={s.ganancia}
          gastos={s.gastos}
          libres={libresTotal}
          proximos={<Proximos s={s} />}
        />
      ) : null}
      {moderno && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className={`${tarjeta} md:col-span-2`}>
            <p className={titulo}>Facturado por cabaña</p>
            <BarrasPorCabana datos={barras} />
            <p className="text-xs text-valle-dark/60">Las noches futuras son aproximadas: el huésped puede cancelar.</p>
          </div>
          <PreReservas s={s} />
        </div>
      )}
      {!moderno && (
      <>
      <div className="grid gap-4 md:grid-cols-3">
        <div className={tarjeta}>
          <p className={titulo}>Facturado del mes</p>
          <p className="mt-1 text-3xl font-bold text-valle-dark">{pesos(s.totalMes)}</p>
          <p className={`text-xs ${s.variacion !== null && s.variacion < 0 ? 'text-red-700' : 'text-valle-dark/60'}`}>{variacion}</p>
          <LineaAcumulada datos={s.porDia} />
          <p className="text-xs text-valle-dark/60">
            Realizado {pesos(s.totales.realizado)} · aprox. {pesos(s.totales.aprox)}
          </p>
        </div>

        <div className={tarjeta}>
          <p className={titulo}>Ocupación del mes</p>
          <div className="mt-3 space-y-4">
            {s.cabanas.map((c) => (
              <div key={c}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-valle-dark">{NOMBRE[c]}</span>
                  <span className="font-bold text-valle-dark">{s.ocupacion[c]}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-valle-cream">
                  <div className="h-2.5 rounded-full bg-valle-brown" style={{ width: `${Math.min(100, s.ocupacion[c])}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-valle-dark/60">
            Noches libres hasta fin de mes: {libresTotal}
          </p>
        </div>

        <Proximos s={s} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className={`${tarjeta} md:col-span-2`}>
          <p className={titulo}>Facturado por cabaña</p>
          <BarrasPorCabana datos={barras} />
          <p className="text-xs text-valle-dark/60">Las noches futuras son aproximadas: el huésped puede cancelar.</p>
        </div>
        <div className="grid gap-4">
          <div className={tarjeta}>
            <p className={titulo}>Gastos y ganancia</p>
            <p className="mt-2 text-sm text-valle-dark">Gastos: <b>{pesos(s.gastos)}</b></p>
            <p className="text-sm text-valle-dark">Ganancia (sobre lo realizado): <b>{s.hayGastos ? pesos(s.ganancia) : 'sin gastos cargados'}</b></p>
            <Link href="/admin?tab=gastos" className="mt-2 inline-block text-xs font-semibold text-valle-brown underline">Ver gastos</Link>
          </div>
          <PreReservas s={s} />
        </div>
      </div>
      </>
      )}

      <div className={`grid gap-4 md:grid-cols-2 ${s.cabanas.length > 2 ? 'xl:grid-cols-3' : ''}`}>
        {s.cabanas.map((c) => cal[c] && <Calendario key={c} cabana={c} s={s} hoy={hoy} {...cal[c]} />)}
      </div>
    </section>
  );
}
