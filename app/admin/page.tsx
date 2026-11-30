import Link from 'next/link';
import GraficoFacturacion from '@/components/admin/grafico-facturacion';
import GraficoComparacion from '@/components/admin/grafico-comparacion';
import GraficoOcupacion from '@/components/admin/grafico-ocupacion';
import { comparacionAnual, estadiaPromedio, huecos, nochesLibres, ocupacionPorMes } from '@/lib/facturacion/indicadores';
import type { CabinId } from '@/lib/disponibilidad';
import { todayAR } from '@/lib/disponibilidad';
import { leerPreReservas, leerRecibos, reservasParaRecibo } from '@/lib/facturacion/recibos';
import { armarReporte, type Agrupacion } from '@/lib/facturacion/reporte';
import { leerReservas, leerTarifas } from '@/lib/facturacion/sync';
import { emitirRecibo, salir } from './acciones';

export const dynamic = 'force-dynamic';

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const NOMBRE_CABANA: Record<CabinId, string> = { cabana1: 'Cabaña 1', cabana2: 'Cabaña 2' };

function rangoPorDefecto(hoy: string): { desde: string; hasta: string } {
  const [y, m] = hoy.split('-').map(Number);
  const desde = new Date(Date.UTC(y, m - 4, 1)).toISOString().slice(0, 10);
  const hasta = new Date(Date.UTC(y, m + 3, 0)).toISOString().slice(0, 10);
  return { desde, hasta };
}

type Params = { agrupacion?: string; desde?: string; hasta?: string; cabana?: string; error?: string };

export default async function AdminPage({ searchParams }: { searchParams: Params }) {
  const hoy = todayAR();
  const def = rangoPorDefecto(hoy);
  const agrupacion: Agrupacion = (['dia', 'semana', 'mes'] as const).find((a) => a === searchParams.agrupacion) ?? 'mes';
  const desde = FECHA.test(searchParams.desde ?? '') ? searchParams.desde! : def.desde;
  const hasta = FECHA.test(searchParams.hasta ?? '') ? searchParams.hasta! : def.hasta;
  const cabana = (['cabana1', 'cabana2'] as const).find((c) => c === searchParams.cabana);

  const [reservas, preReservas, recibos, tarifas] = await Promise.all([
    leerReservas(),
    leerPreReservas(),
    leerRecibos(),
    leerTarifas(),
  ]);
  const { barras, totales } = armarReporte({ reservas, preReservas, recibos, tarifas, desde, hasta, agrupacion, hoy, cabana });

  const proximas = reservasParaRecibo(reservas, recibos, hoy).filter((r) => !cabana || r.cabana === cabana);
  const recibidoPorReserva = (uid: string) => recibos.filter((r) => r.reservaUid === uid).reduce((s, r) => s + r.recibido, 0);

  const cabanasVistas: CabinId[] = cabana ? [cabana] : ['cabana1', 'cabana2'];
  const ocupacion = ocupacionPorMes({ reservas, desde, hasta, cabana, agrupacion });
  const nombreAgrupacion = agrupacion === 'dia' ? 'día' : agrupacion;
  const estadia = estadiaPromedio(reservas, desde, hasta, cabana);
  const libres = nochesLibres(reservas, hoy);
  const listaHuecos = huecos(reservas, hoy).filter((h) => !cabana || h.cabana === cabana);
  const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;

  // Año a comparar: el del "hasta" del filtro.
  const anio = Number(hasta.slice(0, 4));
  const comparacion = comparacionAnual(reservas, anio, cabana);
  const sumaComp = (k: 'nochesActual' | 'nochesAnterior' | 'facturadoActual' | 'facturadoAnterior') =>
    comparacion.reduce((s, m) => s + m[k], 0);
  const NOMBRE_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Facturación</h1>
        <form action={salir}>
          <button className="text-sm text-valle-dark/70 underline">Salir</button>
        </form>
      </header>

      {searchParams.error && (
        <p className="rounded-lg bg-red-100 px-4 py-2 text-red-800">No se pudo emitir el recibo: revisá el monto y la fecha.</p>
      )}

      <form className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow">
        <label className="text-sm">
          Ver por
          <select name="agrupacion" defaultValue={agrupacion} className="mt-1 block rounded-lg border px-2 py-1">
            <option value="dia">Día</option>
            <option value="semana">Semana</option>
            <option value="mes">Mes</option>
          </select>
        </label>
        <label className="text-sm">
          Cabaña
          <select name="cabana" defaultValue={cabana ?? ''} className="mt-1 block rounded-lg border px-2 py-1">
            <option value="">Todas</option>
            <option value="cabana1">Cabaña 1</option>
            <option value="cabana2">Cabaña 2</option>
          </select>
        </label>
        <label className="text-sm">
          Desde
          <input type="date" name="desde" defaultValue={desde} className="mt-1 block rounded-lg border px-2 py-1" />
        </label>
        <label className="text-sm">
          Hasta
          <input type="date" name="hasta" defaultValue={hasta} className="mt-1 block rounded-lg border px-2 py-1" />
        </label>
        <button className="rounded-full bg-valle-brown px-5 py-2 font-semibold text-valle-cream">Ver</button>
      </form>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ['Realizado', totales.realizado],
          ['Pre-reservas y futuras (aprox.)', totales.aprox],
          ['Cobrado', totales.cobrado],
          ['Saldo pendiente (todas las fechas)', totales.saldoPendiente],
        ].map(([titulo, valor]) => (
          <div key={titulo} className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">{titulo}</p>
            <p className="text-2xl font-bold">{pesos(valor as number)}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow">
        <GraficoFacturacion barras={barras} />
        <p className="mt-2 text-xs text-valle-dark/60">
          Montos calculados con la tabla Tarifas. Pre-reservas y noches futuras son aproximados: el huésped puede cancelar.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Indicadores</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Ocupación del período</p>
            <p className="text-2xl font-bold">{ocupacion.total}%</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Estadía promedio</p>
            <p className="text-2xl font-bold">{estadia} noches</p>
          </div>
          {cabanasVistas.map((c) => (
            <div key={c} className="rounded-2xl bg-white p-4 shadow">
              <p className="text-sm text-valle-dark/70">Noches libres próximos 30 días · {NOMBRE_CABANA[c]}</p>
              <p className="text-2xl font-bold">{libres[c].length}</p>
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="mb-2 font-semibold">Ocupación por {nombreAgrupacion} (solo los días filtrados)</p>
          <GraficoOcupacion meses={ocupacion.meses} cabanas={cabanasVistas} />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-valle-dark/70">
                <tr>
                  <th className="py-2 pr-3">{agrupacion === 'semana' ? 'Semana del' : agrupacion === 'dia' ? 'Día' : 'Mes'}</th>
                  {cabanasVistas.map((c) => (
                    <th key={c} className="pr-3">{NOMBRE_CABANA[c]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ocupacion.meses.map((m) => (
                  <tr key={m.mes} className="border-t">
                    <td className="py-1 pr-3">
                      {agrupacion === 'mes' ? `${m.mes.slice(5, 7)}/${m.mes.slice(0, 4)}` : ddmm(m.mes)}
                    </td>
                    {cabanasVistas.map((c) => (
                      <td key={c} className="pr-3">{m[c]}%</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="mb-2 font-semibold">Huecos sueltos (1 o 2 noches entre reservas, próximos 90 días)</p>
          {listaHuecos.length === 0 ? (
            <p className="text-sm text-valle-dark/60">No hay huecos sueltos.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {listaHuecos.map((h) => (
                <li key={`${h.cabana}-${h.desde}`}>
                  {NOMBRE_CABANA[h.cabana]} · {ddmm(h.desde)} → {ddmm(h.hasta)} · {h.noches} {h.noches === 1 ? 'noche' : 'noches'}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">
          {anio} vs {anio - 1}
        </h2>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="mb-2 font-semibold">Facturado por mes (precio de lista, aprox.)</p>
          <GraficoComparacion meses={comparacion} anio={anio} />
        </div>
        <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow">
          <table className="w-full text-sm">
            <thead className="text-left text-valle-dark/70">
              <tr>
                <th className="py-2 pr-3">Mes</th>
                <th className="pr-3">Noches {anio - 1}</th>
                <th className="pr-3">Noches {anio}</th>
                <th className="pr-3">Facturado {anio - 1}</th>
                <th>Facturado {anio}</th>
              </tr>
            </thead>
            <tbody>
              {comparacion.map((m, i) => (
                <tr key={m.mes} className="border-t">
                  <td className="py-1 pr-3">{NOMBRE_MES[i]}</td>
                  <td className="pr-3">{m.nochesAnterior}</td>
                  <td className="pr-3">{m.nochesActual}</td>
                  <td className="pr-3">{pesos(m.facturadoAnterior)}</td>
                  <td>{pesos(m.facturadoActual)}</td>
                </tr>
              ))}
              <tr className="border-t font-bold">
                <td className="py-1 pr-3">Total</td>
                <td className="pr-3">{sumaComp('nochesAnterior')}</td>
                <td className="pr-3">{sumaComp('nochesActual')}</td>
                <td className="pr-3">{pesos(sumaComp('facturadoAnterior'))}</td>
                <td>{pesos(sumaComp('facturadoActual'))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow">
        <h2 className="mb-4 text-xl font-bold">Reservas para cobrar</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-valle-dark/70">
              <tr>
                <th className="py-2 pr-3">Cabaña</th>
                <th className="pr-3">Huésped</th>
                <th className="pr-3">Fechas</th>
                <th className="pr-3">Total (aprox.)</th>
                <th className="pr-3">Recibido</th>
                <th>Emitir recibo</th>
              </tr>
            </thead>
            <tbody>
              {proximas.map((r) => (
                <tr key={r.uid} className="border-t align-top">
                  <td className="py-2 pr-3">{NOMBRE_CABANA[r.cabana]}</td>
                  <td className="pr-3">{r.huesped || <span className="text-valle-dark/50">Booking</span>}</td>
                  <td className="pr-3 whitespace-nowrap">{r.checkIn} → {r.checkOut} ({r.noches} n.)</td>
                  <td className="pr-3">{pesos(r.precio)}</td>
                  <td className="pr-3">{pesos(recibidoPorReserva(r.uid))}</td>
                  <td>
                    <form action={emitirRecibo} className="flex flex-wrap gap-2">
                      <input type="hidden" name="reservaUid" value={r.uid} />
                      <input name="recibido" type="number" min="1" required placeholder="Monto" className="w-28 rounded-lg border px-2 py-1" />
                      <input name="fecha" type="date" required defaultValue={hoy} className="rounded-lg border px-2 py-1" />
                      <button className="rounded-full bg-valle-dark px-3 py-1 text-valle-cream">Emitir</button>
                    </form>
                  </td>
                </tr>
              ))}
              {proximas.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-valle-dark/60">No hay reservas para cobrar.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {recibos.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow">
          <h2 className="mb-4 text-xl font-bold">Recibos emitidos</h2>
          <ul className="space-y-1 text-sm">
            {[...recibos].sort((a, b) => b.numero.localeCompare(a.numero)).map((r) => (
              <li key={r.numero}>
                <Link href={`/admin/recibos/${r.numero}`} className="underline">{r.numero}</Link> · {r.fecha} · {r.huesped} · {pesos(r.recibido)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
