import Link from 'next/link';
import { fechaAR } from '@/lib/fecha';
import AdminNavbar from '@/components/admin/admin-navbar';
import CalendarioAdmin from '@/components/admin/calendario-admin';
import GraficoFacturacion from '@/components/admin/grafico-facturacion';
import GraficoComparacion from '@/components/admin/grafico-comparacion';
import GraficoOcupacion from '@/components/admin/grafico-ocupacion';
import ResumenMesVista from '@/components/admin/resumen-mes';
import { resumenDelMes } from '@/lib/facturacion/resumen';
import { datosModernos } from '@/lib/facturacion/resumen-moderno';
import { comparacionAnual, estadiaPromedio, fechasEntre, huecos, nochesLibres, ocupacionPorMes } from '@/lib/facturacion/indicadores';
import type { CabinId } from '@/lib/disponibilidad';
import { CABIN_IDS, cabanasAbiertas, getMonthAvailability, NOMBRE_CABANA, todayAR } from '@/lib/disponibilidad';
import { leerPreReservas, leerRecibos, reservasParaRecibo } from '@/lib/facturacion/recibos';
import { armarReporte, type Agrupacion } from '@/lib/facturacion/reporte';
import { conPrecioDeNota } from '@/lib/facturacion/precio-nota';
import { leerReservas, leerTarifas } from '@/lib/facturacion/sync';
import {
  anticipacionPorTemporada,
  CATEGORIAS_GASTO,
  ganancia,
  huespedesQueVuelven,
  nombreVisible,
  origenes,
  resumenPreReservas,
} from '@/lib/facturacion/analisis';
import { leerGastos, leerRegistroPreReservas } from '@/lib/facturacion/datos-analisis';
import EditarReserva from '@/components/admin/editar-reserva';
import AccionesGasto from '@/components/admin/acciones-gasto';
import PreciosForm from '@/components/admin/precios-form';
import RelampagoForm from '@/components/admin/relampago-form';
import { CABANAS_OFERTA, ofertasConEstado } from '@/lib/ofertas-datos';
import ImportarBooking from '@/components/admin/importar-booking';
import ConvertirUsd from '@/components/admin/convertir-usd';
import BorrarRecibo from '@/components/admin/borrar-recibo';
import FormConfirmar from '@/components/admin/form-confirmar';
import NombreHuesped from '@/components/admin/nombre-huesped';
import { dolarDeHoy } from '@/lib/facturacion/dolar-historico';
import { sinDespegar } from '@/lib/facturacion/eventos';
import { candidatasUsd, conUsdEstimado } from '@/lib/facturacion/convertir-usd';
import { convertirUsdAPesos, dolarHistorico, eliminarRecibo, importarCsvBooking, agregarGasto, eliminarGasto, eliminarOferta, emitirRecibo, publicarOferta, guardarPrecios, modificarGasto, marcarPagada, marcarSaldada, modificarReserva, salir, sincronizarAhora } from './acciones';

const PESTANAS = [
  ['resumen', 'Resumen'],
  ['resumen2', 'Resumen moderno'],
  ['facturacion', 'Facturación'],
  ['calendario', 'Calendario'],
  ['ocupacion', 'Ocupación'],
  ['origen', 'Origen'],
  ['huespedes', 'Huéspedes'],
  ['gastos', 'Gastos'],
  ['recibos', 'Recibos'],
  ['precios', 'Precios por temporada'],
  ['booking', 'Importar Booking'],
  ['convertir', 'Pasar USD a pesos'],
  ['relampago', 'Días relámpago'],
] as const;
type Pestana = (typeof PESTANAS)[number][0];

// Filtros que usa cada pestaña. Las que no están no muestran la barra de filtros,
// y los links del menú solo llevan los filtros que la pestaña de destino usa.
type Filtro = 'agrupacion' | 'desde' | 'hasta' | 'cabana';
const FILTROS: Partial<Record<Pestana, readonly Filtro[]>> = {
  facturacion: ['agrupacion', 'desde', 'hasta', 'cabana'],
  ocupacion: ['agrupacion', 'desde', 'hasta', 'cabana'],
  origen: ['desde', 'hasta', 'cabana'],
  gastos: ['desde', 'hasta', 'cabana'],
  recibos: ['desde', 'hasta', 'cabana'],
  huespedes: ['cabana'],
};

export const dynamic = 'force-dynamic';

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const dolares = (n: number) => `US$ ${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Por defecto: todos los días del mes en curso.
function rangoPorDefecto(hoy: string): { desde: string; hasta: string } {
  const [y, m] = hoy.split('-').map(Number);
  const desde = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const hasta = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { desde, hasta };
}

type Params = { tab?: string; mes?: string; agrupacion?: string; desde?: string; hasta?: string; cabana?: string; error?: string; sync?: string; ok?: string };

// Resultado del botón "Actualizar reservas" (?sync=ok-creadas-actualizadas-canceladas-fallidas).
function AvisoSync({ codigo }: { codigo: string }) {
  if (codigo === 'local') {
    return (
      <p className="rounded-lg bg-amber-100 px-4 py-2 text-amber-900">
        En localhost no se actualizan las reservas (podría copiar calendarios de prueba a Airtable). Usalo en la web publicada.
      </p>
    );
  }
  const [estado, creadas, actualizadas, canceladas, fallidas] = codigo.split('-');
  if (estado !== 'ok') {
    return <p className="rounded-lg bg-red-100 px-4 py-2 text-red-800">No se pudieron actualizar las reservas. Probá de nuevo en un rato.</p>;
  }
  const nombres = (fallidas ?? '').split('.').filter(Boolean).map((c) => NOMBRE_CABANA[c as CabinId] ?? c);
  return (
    <p className={`rounded-lg px-4 py-2 ${nombres.length ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>
      Reservas actualizadas: {creadas} nuevas, {actualizadas} modificadas, {canceladas} canceladas.
      {nombres.length > 0 && ` No se pudo leer el calendario de ${nombres.join(' y ')}: sus reservas no se tocaron.`}
    </p>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Params }) {
  const hoy = todayAR();
  const def = rangoPorDefecto(hoy);
  const agrupacion: Agrupacion = (['dia', 'semana', 'mes'] as const).find((a) => a === searchParams.agrupacion) ?? 'dia';
  const desde = FECHA.test(searchParams.desde ?? '') ? searchParams.desde! : def.desde;
  const hasta = FECHA.test(searchParams.hasta ?? '') ? searchParams.hasta! : def.hasta;
  const cabana = CABIN_IDS.find((c) => c === searchParams.cabana);
  const tab: Pestana = PESTANAS.find(([t]) => t === searchParams.tab)?.[0] ?? 'resumen';
  const mesParam = searchParams.mes?.match(/^(\d{4})-(\d{2})$/);
  const mesCalendario =
    mesParam && +mesParam[2] >= 1 && +mesParam[2] <= 12
      ? { year: +mesParam[1], month: +mesParam[2] }
      : { year: +hoy.slice(0, 4), month: +hoy.slice(5, 7) };

  const [reservasBase, preReservas, recibos, tarifas, registroPreReservas, gastos, dolar] = await Promise.all([
    leerReservas().then(conPrecioDeNota),
    leerPreReservas(),
    leerRecibos(),
    leerTarifas(),
    leerRegistroPreReservas(),
    leerGastos(),
    dolarDeHoy(hoy),
  ]);
  // Las futuras en dólares se muestran en pesos con el dólar de hoy (aprox.).
  const reservas = conUsdEstimado(reservasBase, hoy, dolar);
  const { barras, totales } = armarReporte({ reservas, preReservas, recibos, tarifas, desde, hasta, agrupacion, hoy, cabana });

  const paraCobrar = reservasParaRecibo(reservas, recibos, hoy).filter((r) => !cabana || r.cabana === cabana);
  const proximas = paraCobrar.filter((r) => r.checkIn <= hasta && r.checkOut > desde);
  const fueraDelPeriodo = paraCobrar.length - proximas.length;
  const recibosDelPeriodo = recibos
    .filter((r) => r.fecha >= desde && r.fecha <= hasta && (!cabana || r.cabana === cabana))
    .sort((a, b) => b.numero.localeCompare(a.numero));
  const ultimoRecibo = recibos.reduce((m, r) => (r.numero > m ? r.numero : m), '');
  // Nombre del huésped de un recibo: el de la reserva (fuente de verdad); si no tiene, el copiado en el recibo.
  const nombreDelRecibo = (r: (typeof recibos)[number]) =>
    nombreVisible(reservas.find((x) => x.uid === r.reservaUid)?.huesped ?? '') || nombreVisible(r.huesped) || r.huesped;
  // Enlace a Recibos con todas las fechas (mantiene la cabaña elegida).
  const urlRecibosTodos = `/admin?tab=recibos&desde=2020-01-01&hasta=2035-12-31${cabana ? `&cabana=${cabana}` : ''}`;
  // Reservas que tienen al menos una noche dentro del rango filtrado.
  const reservasDelPeriodo = reservas
    .filter((r) => r.estado !== 'Cancelada' && (!cabana || r.cabana === cabana) && r.checkIn <= hasta && r.checkOut > desde)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const recibidoPorReserva = (uid: string) => recibos.filter((r) => r.reservaUid === uid).reduce((s, r) => s + r.recibido, 0);
  // Seña: el primer recibo de la reserva (los siguientes son saldos).
  const senaDe = (uid: string) =>
    recibos.filter((r) => r.reservaUid === uid).sort((a, b) => a.numero.localeCompare(b.numero))[0]?.recibido ?? 0;

  // Sin filtro: las cabañas que existen en el período (la Cabaña 3 desde enero 2027).
  const cabanasVistas: CabinId[] = cabana ? [cabana] : cabanasAbiertas(desde, hasta);
  const ocupacion = ocupacionPorMes({ reservas, desde, hasta, cabana, agrupacion });
  const nombreAgrupacion = agrupacion === 'dia' ? 'día' : agrupacion;
  const estadia = estadiaPromedio(reservas, desde, hasta, cabana);
  // Próximos 30 días, con los calendarios en vivo (igual que Calendario y Resumen).
  const hasta30 = new Date(Date.parse(hoy) + 29 * 864e5).toISOString().slice(0, 10);
  const vivo30: Partial<Record<CabinId, string[]>> = {};
  if (tab === 'ocupacion') {
    const meses = Array.from(new Set(fechasEntre(hoy, hasta30).map((d) => d.slice(0, 7))));
    for (const m of await Promise.all(meses.map((x) => getMonthAvailability(+x.slice(0, 4), +x.slice(5), { admin: true })))) {
      for (const c of m) vivo30[c.id] = [...(vivo30[c.id] ?? []), ...(c.busyNights ?? [])];
    }
  }
  const libres = nochesLibres(reservas, hoy, 30, vivo30);
  const listaHuecos = huecos(reservas, hoy).filter((h) => !cabana || h.cabana === cabana);
  const ddmm = fechaAR;
  const faltaDespegar = sinDespegar(cabanasVistas);

  // Año a comparar: el del "hasta" del filtro.
  const anio = Number(hasta.slice(0, 4));
  const comparacion = comparacionAnual(reservas, anio, cabana);
  const sumaComp = (k: 'nochesActual' | 'nochesAnterior' | 'facturadoActual' | 'facturadoAnterior' | 'facturadoUsdActual' | 'facturadoUsdAnterior') =>
    comparacion.reduce((s, m) => s + m[k], 0);
  // Pesos y, si hay, los dólares debajo (sin convertir).
  const pesosYUsd = (ars: number, usd: number) => (
    <>
      {pesos(ars)}
      {usd > 0 && <span className="block text-xs font-semibold text-sky-800">+ {dolares(usd)}</span>}
    </>
  );
  const NOMBRE_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  // Origen, anticipación, huéspedes, pre-reservas y gastos.
  const canales = origenes(reservas, desde, hasta, cabana);
  const anticipacion = anticipacionPorTemporada(reservas, tarifas, desde, hasta, cabana);
  const vuelven = huespedesQueVuelven(reservas, cabana);
  const registroPre = registroPreReservas.filter((p) => (!cabana || p.cabana === cabana) && p.checkIn >= desde && p.checkIn <= hasta);
  const pre = resumenPreReservas(registroPre);
  const gastosPeriodo = gastos
    .filter((g) => g.fecha >= desde && g.fecha <= hasta && (!cabana || g.cabana === cabana || g.cabana === 'Ambas'))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const resultado = ganancia({ gastos, facturado: totales.realizado, cobrado: totales.cobrado, desde, hasta, cabana });

  const hayGastos = Object.keys(resultado.porCategoria).length > 0;

  // Resumen: números desde Airtable; días ocupados en vivo, igual que /calendario.
  const datosResumen = { hoy, tarifas, reservas, preReservas, recibos, registroPreReservas, gastos };
  const resumen = tab === 'resumen' || tab === 'resumen2' ? resumenDelMes(datosResumen, searchParams.mes) : null;
  const moderno = resumen && tab === 'resumen2' ? datosModernos(datosResumen, resumen) : undefined;
  const vivo = resumen ? await getMonthAvailability(+resumen.mes.slice(0, 4), +resumen.mes.slice(5), { admin: true }) : [];

  const urlTab = (t: Pestana) => {
    // Solo lo que el usuario eligió con "Ver": si no, cada pestaña arranca en el mes en curso.
    const elegido = (FILTROS[t] ?? []).flatMap((k) => (searchParams[k] ? [[k, searchParams[k]!]] : []));
    const q = new URLSearchParams([['tab', t], ...elegido]);
    return `/admin?${q.toString()}`;
  };

  // La página que se está viendo, sin avisos, para volver a ella tras una acción.
  const urlActual = `/admin?${new URLSearchParams(
    Object.entries(searchParams).filter(([k, v]) => k !== 'error' && k !== 'sync' && k !== 'ok' && typeof v === 'string') as [string, string][],
  ).toString() || 'tab=resumen'}`;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <AdminNavbar
        pestanas={PESTANAS.map(([t, nombre]) => ({ id: t, label: nombre, href: urlTab(t) }))}
        activa={tab}
        salir={salir}
        sincronizar={sincronizarAhora}
        volver={urlActual}
      />

      {searchParams.sync && <AvisoSync codigo={searchParams.sync} />}

      {searchParams.error && (
        <p className="rounded-lg bg-red-100 px-4 py-2 text-red-800">
          {searchParams.error === 'gasto'
            ? 'No se pudo guardar el gasto: revisá los datos.'
            : searchParams.error === 'precios'
              ? 'No se guardaron los precios: cada precio tiene que ser mayor a 0 y cada mes tiene que tener temporada.'
            : searchParams.error === 'precios-columna'
            ? 'No se guardó nada: faltan en Airtable las columnas de precio por cabaña (tabla Tarifas).'
            : searchParams.error === 'precios-guardar'
            ? 'No se pudieron guardar los precios. Probá de nuevo.'
            : searchParams.error === 'pagada'
              ? 'No se pudo marcar la reserva como pagada.'
              : searchParams.error === 'borrar-recibo'
                ? 'No se pudo borrar el recibo.'
              : searchParams.error === 'fechas'
                ? 'No se modificó la reserva: el check-out tiene que ser posterior al check-in.'
              : searchParams.error === 'modificar'
                ? 'No se pudo modificar la reserva: revisá que los números sean válidos.'
              : 'No se pudo emitir el recibo: revisá el monto y la fecha.'}
        </p>
      )}

      {resumen && <ResumenMesVista s={resumen} hoy={hoy} vivo={vivo} marcarPagada={marcarPagada} modificar={modificarReserva} moderno={moderno} />}

      {tab === 'calendario' && (
        <CalendarioAdmin
          mes={mesCalendario}
          hoy={hoy}
          reservas={reservas}
          urlMes={(m) => `/admin?tab=calendario&mes=${m}`}
        />
      )}

      {tab === 'facturacion' && <h2 className="text-2xl font-bold">Facturación</h2>}
      {tab === 'recibos' && <h2 className="text-2xl font-bold">Recibos</h2>}

      {FILTROS[tab] && (
      <form key={`${tab}-${agrupacion}-${desde}-${hasta}-${cabana ?? ''}`} className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow">
        <input type="hidden" name="tab" value={tab} />
        {FILTROS[tab]!.includes('agrupacion') && (
        <label className="text-sm">
          Ver por
          <select name="agrupacion" defaultValue={agrupacion} className="mt-1 block rounded-lg border px-2 py-1">
            <option value="dia">Día</option>
            <option value="semana">Semana</option>
            <option value="mes">Mes</option>
          </select>
        </label>
        )}
        <label className="text-sm">
          Cabaña
          <select name="cabana" defaultValue={cabana ?? ''} className="mt-1 block rounded-lg border px-2 py-1">
            <option value="">Todas</option>
            {CABIN_IDS.filter((c) => c === cabana || cabanasAbiertas(desde, hasta).includes(c)).map((c) => (
              <option key={c} value={c}>{NOMBRE_CABANA[c]}</option>
            ))}
          </select>
        </label>
        {FILTROS[tab]!.includes('desde') && (
        <>
        <label className="text-sm">
          Desde
          <input type="date" name="desde" defaultValue={desde} className="mt-1 block rounded-lg border px-2 py-1" />
        </label>
        <label className="text-sm">
          Hasta
          <input type="date" name="hasta" defaultValue={hasta} className="mt-1 block rounded-lg border px-2 py-1" />
        </label>
        </>
        )}
        <button className="rounded-full bg-valle-brown px-5 py-2 font-semibold text-valle-cream">Ver</button>
      </form>
      )}

      {tab === 'facturacion' && (
      <>
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {([
          ['Realizado', totales.realizado],
          ['Pre-reservas y futuras (aprox.)', totales.aprox],
          ['Cobrado', totales.cobrado],
          ['Saldo pendiente (del período)', totales.saldoPendiente],
        ] as const).map(([titulo, valor]) => (
          <div key={titulo} className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">{titulo}</p>
            <p className="text-2xl font-bold">{pesos(valor)}</p>
          </div>
        ))}
      </section>

      {/* Lo mismo en dólares: reservas con monto real en USD y sin pesos (sin convertir). */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {([
          ['Realizado (US$)', totales.realizadoUsd],
          ['Futuras (US$)', totales.aproxUsd],
          ['Cobrado (US$)', totales.cobradoUsd],
          ['Saldo pendiente US$ (del período)', totales.saldoPendienteUsd],
        ] as const).map(([titulo, valor]) => (
          <div key={titulo} className="rounded-2xl bg-sky-50 p-4 shadow">
            <p className="text-sm text-sky-900/70">{titulo}</p>
            <p className="text-2xl font-bold text-sky-900">{dolares(valor)}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow">
        <GraficoFacturacion barras={barras} />
        <p className="mt-2 text-xs text-valle-dark/60">
          Pesos: tabla Tarifas (o el monto cargado a mano). Dólares: lo que cobró Booking, sin convertir. Pre-reservas y noches futuras pueden cancelarse.
        </p>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow">
        <h2 className="mb-4 text-xl font-bold">Reservas del período ({reservasDelPeriodo.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-valle-dark/70">
              <tr>
                <th className="py-2 pr-3">Cabaña</th>
                <th className="pr-3">Huésped</th>
                <th className="pr-3">Fechas</th>
                <th className="pr-3">Noches</th>
                <th className="pr-3">Personas</th>
                <th className="pr-3">Total</th>
                <th className="pr-3">Recibido</th>
                <th className="pr-3">Estado</th>
                <th className="pr-3">Notas del calendario</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {reservasDelPeriodo.map((r) => (
                <tr key={r.uid} className="border-t align-top">
                  <td className="py-2 pr-3">{NOMBRE_CABANA[r.cabana]}</td>
                  <td className="pr-3"><NombreHuesped titulo={r.huesped} sinNombre={r.origen} /></td>
                  <td className="whitespace-nowrap pr-3">{ddmm(r.checkIn)} → {ddmm(r.checkOut)}</td>
                  <td className="pr-3">{r.noches}</td>
                  <td className="pr-3">{r.personas ?? '—'}</td>
                  <td className="whitespace-nowrap pr-3">{pesos(r.precio)}{r.precioEstimado && ' (aprox.)'}{typeof r.montoUsd === 'number' && <span className="block text-xs text-valle-dark/70">+ US$ {r.montoUsd.toLocaleString('es-AR')}</span>}</td>
                  <td className="pr-3">{pesos(recibidoPorReserva(r.uid))}</td>
                  <td className="pr-3">{r.estado}</td>
                  <td className="max-w-xs whitespace-pre-line pr-3 text-xs text-valle-dark/80">{r.descripcion || '—'}</td>
                  <td className="py-1">
                    <EditarReserva r={r} sena={senaDe(r.uid)} recibido={recibidoPorReserva(r.uid)} volver={urlTab('facturacion')} accion={modificarReserva} />
                  </td>
                </tr>
              ))}
              {reservasDelPeriodo.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-valle-dark/60">No hay reservas en este período.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      </>
      )}

      {tab === 'ocupacion' && (
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Ocupación</h2>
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
              <p className="text-sm text-valle-dark/70">Noches libres del {ddmm(hoy)} al {ddmm(hasta30)} (30 días) · {NOMBRE_CABANA[c]}</p>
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
                      {fechaAR(m.mes)}
                    </td>
                    {cabanasVistas.map((c) => (
                      <td key={c} className="pr-3">{m[c] === null ? '—' : `${m[c]}%`}</td>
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
      )}

      {tab === 'facturacion' && (
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">
          {anio} vs {anio - 1}
        </h2>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="mb-2 font-semibold">Facturado por mes (pesos: precio de lista aprox.; dólares: lo cobrado por Booking)</p>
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
                  <td className="pr-3">{pesosYUsd(m.facturadoAnterior, m.facturadoUsdAnterior)}</td>
                  <td>{pesosYUsd(m.facturadoActual, m.facturadoUsdActual)}</td>
                </tr>
              ))}
              <tr className="border-t font-bold">
                <td className="py-1 pr-3">Total</td>
                <td className="pr-3">{sumaComp('nochesAnterior')}</td>
                <td className="pr-3">{sumaComp('nochesActual')}</td>
                <td className="pr-3">{pesosYUsd(sumaComp('facturadoAnterior'), sumaComp('facturadoUsdAnterior'))}</td>
                <td>{pesosYUsd(sumaComp('facturadoActual'), sumaComp('facturadoUsdActual'))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      )}

      {tab === 'origen' && (
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Origen de las reservas</h2>
        <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow">
          <table className="w-full text-sm">
            <thead className="text-left text-valle-dark/70">
              <tr>
                <th className="py-2 pr-3">Canal</th>
                <th className="pr-3">Reservas</th>
                <th className="pr-3">Noches</th>
                <th className="pr-3">Facturado (aprox.)</th>
                <th>% del facturado</th>
              </tr>
            </thead>
            <tbody>
              {canales.map((c) => {
                const total = canales.reduce((s, x) => s + x.facturado, 0);
                return (
                  <tr key={c.canal} className="border-t">
                    <td className="py-1 pr-3 font-medium">{c.canal}</td>
                    <td className="pr-3">{c.reservas}</td>
                    <td className="pr-3">{c.noches}</td>
                    <td className="pr-3">{pesos(c.facturado)}</td>
                    <td>{total ? Math.round((c.facturado / total) * 1000) / 10 : 0}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-valle-dark/60">
            Ellie = eventos de Google que empiezan con &quot;Reserva cabania&quot;. Las estadías que cruzan el período cuentan solo las noches de adentro.
            Despegar se cuenta cuando está configurado su calendario
            {faltaDespegar.length > 0 ? ` (falta configurar: ${faltaDespegar.map((c) => NOMBRE_CABANA[c]).join(', ')})` : ''}; si la reserva también
            está en Booking o Google, se cuenta ahí.
          </p>
        </div>

        <h3 className="text-xl font-bold">Anticipación por temporada</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {anticipacion.map((a) => (
            <div key={a.temporada} className="rounded-2xl bg-white p-4 shadow">
              <p className="text-sm text-valle-dark/70">Temporada {a.temporada.toLowerCase()} · {a.reservas} reservas</p>
              <p className="text-2xl font-bold">{a.reservas ? `${a.diasPromedio} días antes` : '—'}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-valle-dark/60">Solo reservas con fecha de creación (Google). Booking no la informa.</p>

        <h3 className="text-xl font-bold">Pre-reservas</h3>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Pagaron la seña</p>
            <p className="text-2xl font-bold">{pre.pagadas}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Vencieron sin pagar</p>
            <p className="text-2xl font-bold">{pre.vencidas}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Valor de las vencidas</p>
            <p className="text-2xl font-bold">{pesos(pre.valorVencidas)}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Tasa de pago de seña</p>
            <p className="text-2xl font-bold">{pre.pagadas + pre.vencidas ? `${pre.tasaPago}%` : '—'}</p>
          </div>
        </div>
        <p className="text-xs text-valle-dark/60">Se registran desde el 30/11/2026, una vez por día. Pendientes ahora: {pre.pendientes}.</p>
      </section>
      )}

      {tab === 'huespedes' && (
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Huéspedes que vuelven</h2>
        <div className="rounded-2xl bg-white p-4 shadow">
          {vuelven.length === 0 ? (
            <p className="text-sm text-valle-dark/60">Todavía no hay huéspedes con más de una estadía.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-valle-dark/70">
                <tr>
                  <th className="py-2 pr-3">Huésped</th>
                  <th className="pr-3">Estadías</th>
                  <th>Última</th>
                </tr>
              </thead>
              <tbody>
                {vuelven.map((h) => (
                  <tr key={h.nombre} className="border-t">
                    <td className="py-1 pr-3 capitalize">{h.nombre}</td>
                    <td className="pr-3">{h.estadias}</td>
                    <td>{h.ultima}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-xs text-valle-dark/60">
            Se reconoce por el nombre del evento de Google (aproximado). Las reservas de Booking no traen nombre.
          </p>
        </div>
      </section>
      )}

      {tab === 'booking' && <ImportarBooking importar={importarCsvBooking} />}

      {tab === 'convertir' && (
        <ConvertirUsd
          filas={candidatasUsd(reservas, hoy).map((r) => ({ id: r.id!, cabana: NOMBRE_CABANA[r.cabana], huesped: r.huesped, origen: r.origen, checkIn: r.checkIn, checkOut: r.checkOut, noches: r.noches, usd: r.montoUsd! }))}
          convertir={convertirUsdAPesos}
          historico={dolarHistorico}
        />
      )}

      {tab === 'relampago' && (
        <RelampagoForm
          cabanas={CABANAS_OFERTA}
          tarifas={tarifas}
          hoy={hoy}
          ofertas={await ofertasConEstado(hoy)}
          guardar={publicarOferta}
          eliminar={eliminarOferta}
        />
      )}

      {tab === 'precios' && <PreciosForm tarifas={tarifas} guardar={guardarPrecios} ok={searchParams.ok === '1'} />}

      {tab === 'gastos' && (
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Gastos y ganancia</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Gastos del período</p>
            <p className="text-2xl font-bold">{pesos(resultado.gastos)}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Ganancia sobre realizado (aprox.)</p>
            <p className="text-2xl font-bold">{hayGastos ? pesos(resultado.gananciaFacturado) : 'Sin gastos cargados'}</p>
            {!hayGastos && <p className="text-xs text-valle-dark/60">Realizado: {pesos(totales.realizado)}</p>}
          </div>
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Ganancia sobre cobrado</p>
            <p className="text-2xl font-bold">{hayGastos ? pesos(resultado.gananciaCobrado) : 'Sin gastos cargados'}</p>
            {!hayGastos && <p className="text-xs text-valle-dark/60">Cobrado: {pesos(totales.cobrado)}</p>}
          </div>
          <div className="rounded-2xl bg-white p-4 shadow">
            <p className="text-sm text-valle-dark/70">Por categoría</p>
            <ul className="text-sm">
              {Object.entries(resultado.porCategoria).map(([cat, monto]) => (
                <li key={cat}>{cat}: {pesos(Math.round(monto))}</li>
              ))}
              {Object.keys(resultado.porCategoria).length === 0 && <li className="text-valle-dark/60">Sin gastos</li>}
            </ul>
          </div>
        </div>

        <form action={agregarGasto} className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow">
          <label className="text-sm">
            Fecha
            <input type="date" name="fecha" required defaultValue={hoy} className="mt-1 block rounded-lg border px-2 py-1" />
          </label>
          <label className="text-sm">
            Concepto
            <input name="concepto" required placeholder="Ej: limpieza semanal" className="mt-1 block rounded-lg border px-2 py-1" />
          </label>
          <label className="text-sm">
            Categoría
            <select name="categoria" className="mt-1 block rounded-lg border px-2 py-1">
              {CATEGORIAS_GASTO.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Cabaña
            <select name="cabana" className="mt-1 block rounded-lg border px-2 py-1">
              <option value="Ambas">Todas</option>
              {CABIN_IDS.map((c) => (
                <option key={c} value={c}>{NOMBRE_CABANA[c]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Monto
            <input name="monto" type="text" inputMode="numeric" pattern="[1-9][0-9]*" title="Solo números, sin puntos ni comas. Ej: 30000" autoComplete="off" required className="mt-1 block w-32 rounded-lg border px-2 py-1" />
          </label>
          <button className="rounded-full bg-valle-brown px-5 py-2 font-semibold text-valle-cream">Agregar gasto</button>
        </form>

        <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow">
          <table className="w-full text-sm">
            <thead className="text-left text-valle-dark/70">
              <tr>
                <th className="py-2 pr-3">Fecha</th>
                <th className="pr-3">Concepto</th>
                <th className="pr-3">Categoría</th>
                <th className="pr-3">Cabaña</th>
                <th className="pr-3">Monto</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {gastosPeriodo.map((g) => (
                <tr key={g.id} className="border-t">
                  <td className="py-1 pr-3">{fechaAR(g.fecha)}</td>
                  <td className="pr-3">{g.concepto}</td>
                  <td className="pr-3">{g.categoria}</td>
                  <td className="pr-3">{g.cabana === 'Ambas' ? 'Todas' : NOMBRE_CABANA[g.cabana]}</td>
                  <td className="pr-3">{pesos(g.monto)}</td>
                  <td>
                    <AccionesGasto
                      g={g}
                      categorias={CATEGORIAS_GASTO}
                      volver={urlTab('gastos')}
                      modificar={modificarGasto}
                      eliminar={eliminarGasto}
                    />
                  </td>
                </tr>
              ))}
              {gastosPeriodo.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-valle-dark/60">No hay gastos en este período.</td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-valle-dark/60">Con filtro de cabaña, los gastos de &quot;Todas&quot; se reparten entre las cabañas abiertas en la fecha del gasto.</p>
        </div>
      </section>
      )}

      {tab === 'recibos' && (
      <>
      <section className="rounded-2xl bg-white p-4 shadow">
        <h3 className="text-xl font-bold">Reservas para cobrar ({proximas.length})</h3>
          <p className="mb-4 text-sm text-valle-dark/70">
            Estadías del {ddmm(desde)} al {ddmm(hasta)}, sin las pagadas.
            {fueraDelPeriodo > 0 && (
              <>
                {' '}Hay {fueraDelPeriodo} más fuera del período: <Link href={urlRecibosTodos} className="font-semibold text-valle-brown underline">ver todas</Link>.
              </>
            )}
          </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-valle-dark/70">
              <tr>
                <th className="py-2 pr-3">Cabaña</th>
                <th className="pr-3">Huésped</th>
                <th className="pr-3">Fechas</th>
                <th className="pr-3">Total (aprox.)</th>
                <th className="pr-3">Recibido</th>
                <th className="pr-3">Notas del calendario</th>
                <th>Seña</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {proximas.map((r) => (
                <tr key={r.uid} className="border-t align-top">
                  <td className="py-2 pr-3">{NOMBRE_CABANA[r.cabana]}</td>
                  <td className="pr-3"><NombreHuesped titulo={r.huesped} sinNombre={r.origen} /></td>
                  <td className="pr-3 whitespace-nowrap">{fechaAR(r.checkIn)} → {fechaAR(r.checkOut)} ({r.noches} n.)</td>
                  <td className="whitespace-nowrap pr-3">{pesos(r.precio)}{r.precioEstimado && ' (aprox.)'}{typeof r.montoUsd === 'number' && <span className="block text-xs text-valle-dark/70">+ US$ {r.montoUsd.toLocaleString('es-AR')}</span>}</td>
                  <td className="pr-3">{pesos(recibidoPorReserva(r.uid))}</td>
                  <td className="max-w-xs whitespace-pre-line pr-3 text-xs text-valle-dark/80">{r.descripcion || '—'}</td>
                  <td>
                    <FormConfirmar accion={emitirRecibo} hoy={hoy} soloFechaFutura mensaje="La fecha del recibo es futura. ¿Emitirlo igual?" className="flex flex-wrap gap-2">
                      <input type="hidden" name="reservaUid" value={r.uid} />
                      <input name="recibido" type="text" inputMode="numeric" pattern="[1-9][0-9]*" title="Solo números, sin puntos ni comas. Ej: 30000" autoComplete="off" required placeholder="Monto" className="w-28 rounded-lg border px-2 py-1" />
                      <input name="fecha" type="date" required defaultValue={hoy} className="rounded-lg border px-2 py-1" />
                      <button className="rounded-full bg-valle-dark px-3 py-1 text-valle-cream">Seña</button>
                    </FormConfirmar>
                    {r.id && r.checkOut <= hoy && (
                      <FormConfirmar
                        accion={marcarSaldada}
                        mensaje={`¿Marcar como saldada la estadía de ${nombreVisible(r.huesped) || r.origen} (${ddmm(r.checkIn)})? No crea un recibo: lo que falta cuenta como cobrado el día del check-in.`}
                        className="mt-2"
                      >
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="volver" value={urlTab('recibos')} />
                        <button className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700">Saldada</button>
                      </FormConfirmar>
                    )}
                  </td>
                  <td className="py-1">
                    <EditarReserva r={r} sena={senaDe(r.uid)} recibido={recibidoPorReserva(r.uid)} volver={urlTab('recibos')} accion={modificarReserva} />
                  </td>
                </tr>
              ))}
              {proximas.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-valle-dark/60">No hay reservas para cobrar.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {recibos.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow">
          <h3 className="text-xl font-bold">Recibos (señas y saldos)</h3>
          <p className="mb-4 text-sm text-valle-dark/70">
            {recibosDelPeriodo.length} de {recibos.length}, con fecha del {ddmm(desde)} al {ddmm(hasta)}.{' '}
            {recibosDelPeriodo.length < recibos.length && <Link href={urlRecibosTodos} className="font-semibold text-valle-brown underline">Ver todos</Link>}
          </p>
          <ul className="space-y-1 text-sm">
            {recibosDelPeriodo.map((r) => (
              <li key={r.numero}>
                <Link href={`/admin/recibos/${r.numero}`} className="underline">{r.numero}</Link> · {fechaAR(r.fecha)}{r.fecha > hoy && <span className="ml-1 rounded bg-amber-100 px-1.5 text-xs text-amber-900">fecha futura</span>} · {nombreDelRecibo(r)} · {pesos(r.recibido)}
                {r.id && <BorrarRecibo r={{ id: r.id, numero: r.numero, fecha: r.fecha, huesped: r.huesped, recibido: r.recibido }} ultimo={r.numero === ultimoRecibo} eliminar={eliminarRecibo} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      </>
      )}
    </main>
  );
}
