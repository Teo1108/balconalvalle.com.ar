'use server';

import { revalidateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_SESION, sesionValida } from '@/lib/admin-auth';
import { COOKIE_CHAT } from '@/lib/aviso-ellie';
import { actualizar, borrar, crear, listar, TABLAS } from '@/lib/facturacion/airtable';
import { parsearCsvBooking, planificarImportBooking, type ReservaConNumero } from '@/lib/facturacion/booking-csv';
import { CABIN_IDS, CABINS, todayAR } from '@/lib/disponibilidad';
import { leerRecibos, planRecibido, planSena, saldoDeReserva, siguienteNumero } from '@/lib/facturacion/recibos';
import { conPrecioDeNota } from '@/lib/facturacion/precio-nota';
import { cambioDeFechas, fechasValidas } from '@/lib/facturacion/cambio-fechas';
import { ejecutarSync, filaDesdeAirtable, guardarTarifas, leerReservas, leerTarifas } from '@/lib/facturacion/sync';
import { tarifasDelFormulario } from '@/lib/facturacion/tarifas';
import { candidatasUsd, cotizacionValida, pesosDeUsd } from '@/lib/facturacion/convertir-usd';
import { cotizacionDelDia, indicePorFecha, leerSerieDolarOficial, type CotizacionUsada } from '@/lib/facturacion/dolar-historico';
import { CATEGORIAS_GASTO, nombreVisible } from '@/lib/facturacion/analisis';
import { borrarGasto, editarGasto, guardarGasto } from '@/lib/facturacion/datos-analisis';
import { sePisan, validarOferta, estadoOferta, type DatosOferta } from '@/lib/ofertas';
import { borrarOferta, CABANAS_OFERTA, ETIQUETA_OFERTAS, guardarOferta, leerOfertas, nochesOcupadas } from '@/lib/ofertas-datos';
import type { FilaGasto } from '@/lib/facturacion/analisis';
import type { FilaReserva } from '@/lib/facturacion/sync';

async function exigirSesion() {
  if (!(await sesionValida(cookies().get(COOKIE_SESION)?.value))) redirect('/admin/login');
}

export async function emitirRecibo(form: FormData) {
  await exigirSesion();
  const uid = String(form.get('reservaUid') ?? '');
  const recibido = Math.round(Number(form.get('recibido')));
  const fecha = String(form.get('fecha') ?? '');
  if (!uid || !Number.isFinite(recibido) || recibido <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    redirect('/admin?tab=recibos&error=recibo');
  }

  const [reservas, recibos] = await Promise.all([leerReservas().then(conPrecioDeNota), leerRecibos()]);
  const reserva = reservas.find((r) => r.uid === uid);
  if (!reserva) redirect('/admin?tab=recibos&error=reserva');

  const numero = siguienteNumero(recibos.map((r) => r.numero));
  await crear(TABLAS.recibos, [
    {
      'Número': numero,
      Fecha: fecha,
      'Huésped': nombreVisible(reserva.huesped) || 'Huésped de Booking',
      'Cabaña': reserva.cabana,
      'Check-in': reserva.checkIn,
      'Check-out': reserva.checkOut,
      'Total (ARS)': reserva.precio,
      'Monto recibido (ARS)': recibido,
      'Reserva UID': reserva.uid,
    },
  ]);
  redirect(`/admin/recibos/${numero}`);
}

// Datos del formulario de un gasto; null si algo no es válido.
function gastoDelFormulario(form: FormData): FilaGasto | null {
  const fecha = String(form.get('fecha') ?? '');
  const concepto = String(form.get('concepto') ?? '').trim().slice(0, 200);
  const categoria = String(form.get('categoria') ?? '');
  const cabana = String(form.get('cabana') ?? '');
  const monto = Math.round(Number(form.get('monto')));
  const valido =
    /^\d{4}-\d{2}-\d{2}$/.test(fecha) &&
    concepto.length > 0 &&
    (CATEGORIAS_GASTO as readonly string[]).includes(categoria) &&
    [...CABIN_IDS, 'Ambas'].includes(cabana) &&
    Number.isFinite(monto) &&
    monto > 0;
  return valido ? { fecha, concepto, categoria, cabana: cabana as FilaGasto['cabana'], monto } : null;
}

// Vuelve a la pestaña Gastos con los mismos filtros que tenía.
function volverAGastos(form: FormData): string {
  const pedido = String(form.get('volver') ?? '');
  return pedido.startsWith('/admin?tab=gastos') ? pedido : '/admin?tab=gastos';
}

const ID_AIRTABLE = /^rec[A-Za-z0-9]{14}$/;

export async function agregarGasto(form: FormData) {
  await exigirSesion();
  const gasto = gastoDelFormulario(form);
  if (!gasto) redirect('/admin?tab=gastos&error=gasto');
  await guardarGasto(gasto);
  redirect('/admin?tab=gastos');
}

export async function modificarGasto(form: FormData) {
  await exigirSesion();
  const volver = volverAGastos(form);
  const id = String(form.get('id') ?? '');
  const gasto = gastoDelFormulario(form);
  if (!ID_AIRTABLE.test(id) || !gasto) redirect(`${volver}&error=gasto`);
  await editarGasto(id, gasto);
  redirect(volver);
}

export async function eliminarGasto(form: FormData) {
  await exigirSesion();
  const volver = volverAGastos(form);
  const id = String(form.get('id') ?? '');
  if (!ID_AIRTABLE.test(id)) redirect(`${volver}&error=gasto`);
  await borrarGasto(id);
  redirect(volver);
}

// Borra un recibo (tabla Recibos de Airtable) desde la pestaña Recibos.
export async function eliminarRecibo(form: FormData) {
  await exigirSesion();
  const id = String(form.get('id') ?? '');
  if (!ID_AIRTABLE.test(id)) redirect('/admin?tab=recibos&error=borrar-recibo');
  await borrar(TABLAS.recibos, [id]);
  redirect('/admin?tab=recibos');
}

// Marca una reserva como pagada (casilla "Pagada" en Reservas calendario) y
// registra el saldo (total menos la seña) como un recibo con fecha de hoy.
export async function marcarPagada(form: FormData) {
  await exigirSesion();
  const id = String(form.get('id') ?? '');
  const mes = String(form.get('mes') ?? '');
  const tab = form.get('tab') === 'resumen2' ? 'resumen2' : 'resumen';
  const volver = /^\d{4}-\d{2}$/.test(mes) ? `/admin?tab=${tab}&mes=${mes}` : `/admin?tab=${tab}`;
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) redirect(`${volver}&error=pagada`);

  const [reservas, recibos] = await Promise.all([leerReservas().then(conPrecioDeNota), leerRecibos()]);
  const reserva = reservas.find((r) => r.id === id);
  if (!reserva) redirect(`${volver}&error=pagada`);
  if (reserva.pagada) redirect(volver); // doble clic: no duplica el recibo

  const saldo = saldoDeReserva(reserva, recibos);
  if (saldo > 0) {
    await crear(TABLAS.recibos, [
      {
        'Número': siguienteNumero(recibos.map((r) => r.numero)),
        Fecha: todayAR(),
        'Huésped': nombreVisible(reserva.huesped) || `Huésped de ${reserva.origen}`,
        'Cabaña': reserva.cabana,
        'Check-in': reserva.checkIn,
        'Check-out': reserva.checkOut,
        'Total (ARS)': reserva.precio,
        'Monto recibido (ARS)': saldo,
        'Reserva UID': reserva.uid,
      },
    ]);
  }
  await actualizar(TABLAS.reservas, [{ id, fields: { Pagada: true } }]);
  redirect(volver);
}

// Marca como saldada una estadía ya terminada, sin crear recibo (para las viejas que
// se cobraron y no se registraron). Usa la misma casilla "Pagada".
export async function marcarSaldada(form: FormData) {
  await exigirSesion();
  const id = String(form.get('id') ?? '');
  const pedido = String(form.get('volver') ?? '');
  const volver = pedido.startsWith('/admin?tab=recibos') ? pedido : '/admin?tab=recibos';
  const reserva = ID_AIRTABLE.test(id) ? (await leerReservas()).find((r) => r.id === id) : undefined;
  if (!reserva || reserva.estado === 'Cancelada' || reserva.checkOut > todayAR()) redirect(`${volver}&error=pagada`);
  await actualizar(TABLAS.reservas, [{ id, fields: { Pagada: true } }]);
  redirect(volver);
}

// Modificar una reserva desde /admin: fechas (recalcula las noches), personas, total (Monto ARS / USD) y seña.
// Campo vacío: personas y montos se borran (vuelve a nota/tarifa); seña y recibido no se tocan.
export async function modificarReserva(form: FormData) {
  await exigirSesion();
  const id = String(form.get('id') ?? '');
  const pedido = String(form.get('volver') ?? '');
  const volver = pedido.startsWith('/admin?') ? pedido : '/admin?tab=resumen';
  const numero = (k: string, decimales = 0): number | null => {
    const v = String(form.get(k) ?? '').trim().replace(',', '.');
    if (v === '') return null;
    const n = Math.round(Number(v) * 10 ** decimales) / 10 ** decimales;
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };
  const personas = numero('personas');
  const totalArs = numero('totalArs');
  const totalUsd = numero('totalUsd', 2);
  const sena = numero('sena');
  const recibido = numero('recibido');
  if (!/^rec[A-Za-z0-9]{14}$/.test(id) || [personas, totalArs, totalUsd, sena, recibido].some((n) => Number.isNaN(n))) {
    redirect(`${volver}&error=modificar`);
  }

  const checkIn = String(form.get('checkIn') ?? '');
  const checkOut = String(form.get('checkOut') ?? '');
  if (!fechasValidas(checkIn, checkOut)) redirect(`${volver}&error=fechas`);
  const actual = (await leerReservas()).find((r) => r.id === id);
  if (!actual) redirect(`${volver}&error=modificar`);
  const cambiaron = checkIn !== actual.checkIn || checkOut !== actual.checkOut;
  const fechas = cambiaron ? cambioDeFechas(actual, checkIn, checkOut, todayAR(), await leerTarifas()) : null;

  const notas = form.get('notas');
  await actualizar(TABLAS.reservas, [{
    id,
    fields: {
      Personas: personas,
      'Monto (ARS)': totalArs,
      'Monto (USD)': totalUsd,
      ...(fechas
        ? {
            'Check-in': fechas.checkIn,
            'Check-out': fechas.checkOut,
            Noches: fechas.noches,
            'Precio aprox (ARS)': fechas.precio,
            Estado: fechas.estado,
            'Fechas a mano': true, // para que la sincronización no las pise
          }
        : {}),
      ...(notas !== null ? { 'Descripción': String(notas).trim() } : {}),
    },
  }]);

  const reciboNuevo = (reserva: FilaReserva, monto: number, numero: string) => ({
    'Número': numero,
    Fecha: todayAR(),
    'Huésped': nombreVisible(reserva.huesped) || `Huésped de ${reserva.origen}`,
    'Cabaña': reserva.cabana,
    'Check-in': reserva.checkIn,
    'Check-out': reserva.checkOut,
    'Total (ARS)': reserva.precio,
    'Monto recibido (ARS)': monto,
    'Reserva UID': reserva.uid,
  });
  const reserva = sena !== null || recibido !== null ? (await leerReservas().then(conPrecioDeNota)).find((r) => r.id === id) : undefined;
  if ((sena !== null || recibido !== null) && !reserva) redirect(`${volver}&error=modificar`);

  if (sena !== null && reserva) {
    const recibos = await leerRecibos();
    const plan = planSena(reserva.uid, sena, recibos.filter((r) => r.reservaUid === reserva.uid));
    if (plan.crear) {
      await crear(TABLAS.recibos, [reciboNuevo(reserva, sena, siguienteNumero(recibos.map((r) => r.numero)))]);
    } else if (plan.actualizarId) {
      await actualizar(TABLAS.recibos, [{ id: plan.actualizarId, fields: { 'Monto recibido (ARS)': plan.monto } }]);
    }
  }

  // Recibido total: se aplica después de la seña, sobre los recibos ya corregidos.
  if (recibido !== null && reserva) {
    const recibos = await leerRecibos();
    const plan = planRecibido(recibido, recibos.filter((r) => r.reservaUid === reserva.uid));
    if (plan.crear) await crear(TABLAS.recibos, [reciboNuevo(reserva, plan.crear, siguienteNumero(recibos.map((r) => r.numero)))]);
    if (plan.actualizar.length) {
      await actualizar(TABLAS.recibos, plan.actualizar.map((a) => ({ id: a.id, fields: { 'Monto recibido (ARS)': a.monto } })));
    }
    if (plan.borrar.length) await borrar(TABLAS.recibos, plan.borrar);
  }
  redirect(volver);
}

// Botón "Actualizar reservas": lo mismo que corre GitHub todos los días a las 6.
// Solo en la web publicada: en localhost puede haber calendarios de prueba
// (.env.local) que copiarían reservas falsas a Airtable.
export async function sincronizarAhora(form: FormData) {
  await exigirSesion();
  const pedido = String(form.get('volver') ?? '');
  const base = pedido.startsWith('/admin?') ? pedido : '/admin?tab=resumen';
  if (process.env.VERCEL_ENV !== 'production') redirect(`${base}&sync=local`);
  let resultado: string;
  try {
    const r = await ejecutarSync();
    // Las cabañas espejo siempre figuran como "fallidas" a propósito: no es un error.
    const espejos = CABINS.filter((c) => c.espejo).map((c) => c.id);
    const fallidas = r.cabanasFallidas.filter((c) => !espejos.includes(c));
    resultado = ['ok', r.creadas, r.actualizadas, r.canceladas, fallidas.join('.')].join('-');
  } catch (err) {
    console.error('[sincronizar-ahora]', err);
    resultado = 'error';
  }
  redirect(`${base}&sync=${resultado}`);
}

// Precio por noche de cada temporada y a qué temporada pertenece cada mes.
export async function guardarPrecios(form: FormData) {
  await exigirSesion();
  const tarifas = tarifasDelFormulario(form);
  if (!tarifas) redirect('/admin?tab=precios&error=precios');
  try {
    await guardarTarifas(tarifas);
  } catch (err) {
    console.error('[precios]', err);
    const faltaColumna = err instanceof Error && err.message.includes('UNKNOWN_FIELD_NAME');
    redirect(`/admin?tab=precios&error=${faltaColumna ? 'precios-columna' : 'precios-guardar'}`);
  }
  revalidateTag(ETIQUETA_OFERTAS); // el precio tachado sale de Tarifas
  redirect('/admin?tab=precios&ok=1');
}

// --- Días relámpago ---

export async function publicarOferta(datos: Record<keyof DatosOferta, string>): Promise<{ error: string } | { ok: true }> {
  await exigirSesion();
  const hoy = todayAR();
  const r = validarOferta(datos ?? {}, hoy, CABANAS_OFERTA.map((c) => c.id));
  if ('error' in r) return r;
  try {
    const [existentes, ocupadas] = await Promise.all([leerOfertas(), nochesOcupadas(r.oferta)]);
    if (existentes.some((o) => sePisan(o, r.oferta))) return { error: 'Ya hay una oferta de esa cabaña que incluye alguna de esas noches.' };
    const estado = estadoOferta(r.oferta, hoy, ocupadas);
    if (estado === 'sin-calendario') return { error: 'No pude leer el calendario para ver si esas noches están libres. Probá de nuevo en un rato.' };
    if (estado === 'ocupada') return { error: 'Alguna de esas noches ya está ocupada en el calendario.' };
    await guardarOferta(r.oferta);
  } catch (err) {
    console.error('[ofertas]', err);
    return { error: 'No se pudo guardar la oferta. Probá de nuevo.' };
  }
  revalidateTag(ETIQUETA_OFERTAS);
  return { ok: true };
}

export async function eliminarOferta(id: string): Promise<{ error: string } | { ok: true }> {
  await exigirSesion();
  if (typeof id !== 'string' || !ID_AIRTABLE.test(id)) return { error: 'No se pudo borrar la oferta.' };
  try {
    await borrarOferta(id);
  } catch (err) {
    console.error('[ofertas]', err);
    return { error: 'No se pudo borrar la oferta. Probá de nuevo.' };
  }
  revalidateTag(ETIQUETA_OFERTAS);
  return { ok: true };
}

export async function salir() {
  cookies().delete({ name: COOKIE_SESION, path: '/admin' });
  cookies().delete({ name: COOKIE_CHAT, path: '/api/chat' });
  redirect('/admin/login');
}

// --- Importar CSV de Booking ---

export type TipoFilaBooking = 'Actualizar' | 'Crear' | 'Revisar' | 'Sin cambios';
export type FilaSimBooking = {
  tipo: TipoFilaBooking;
  numero: string;
  cabana: string;
  huesped: string;
  checkIn: string;
  checkOut: string;
  personas: number;
  montoUsd: number;
  comisionUsd: number;
  ivaUsd: number; // incluido en el total (cabaña 2)
  netoUsd: number; // total menos comisión: lo que queda
  estado: string; // OK / Cancelada según el CSV
  cambios: string[]; // campos de Airtable que se escriben
  motivo?: string; // solo en Revisar
};

export type ResultadoImportBooking =
  | { error: string }
  | { filas: FilaSimBooking[]; aplicado: boolean };

async function planDeCsvBooking(textos: string[]) {
  const csv = textos.flatMap((t) => parsearCsvBooking(t));
  const registros = await listar<Record<string, unknown>>(TABLAS.reservas);
  const existentes: ReservaConNumero[] = registros.map((r) => {
    const f = r.fields;
    return {
      ...filaDesdeAirtable(r),
      ...(f['Nro Booking'] ? { nroBooking: String(f['Nro Booking']) } : {}),
      ...(typeof f['Comisión (USD)'] === 'number' ? { comisionUsd: f['Comisión (USD)'] } : {}),
    };
  });
  return { csv, plan: planificarImportBooking(existentes, csv, todayAR()) };
}

// Simula (aplicar=false) o guarda en Reservas calendario. Al aplicar recalcula
// el plan en el servidor con los datos de ese momento.
export async function importarCsvBooking(textos: string[], aplicar: boolean): Promise<ResultadoImportBooking> {
  await exigirSesion();
  if (!Array.isArray(textos) || !textos.length || textos.some((t) => typeof t !== 'string' || t.length > 2_000_000)) {
    return { error: 'Elegí uno o más CSV de Booking.' };
  }
  try {
    const { csv, plan } = await planDeCsvBooking(textos);
    if (aplicar) {
      if (plan.actualizar.length) await actualizar(TABLAS.reservas, plan.actualizar.map((a) => ({ id: a.id, fields: a.fields })));
      if (plan.crear.length) await crear(TABLAS.reservas, plan.crear.map((c) => c.fields));
    }
    const tipoDe = new Map<string, { tipo: TipoFilaBooking; cambios: string[]; motivo?: string }>();
    for (const a of plan.actualizar) tipoDe.set(a.numero, { tipo: 'Actualizar', cambios: Object.keys(a.fields) });
    for (const c of plan.crear) tipoDe.set(c.numero, { tipo: 'Crear', cambios: Object.keys(c.fields) });
    for (const q of plan.consultar) tipoDe.set(q.numero, { tipo: 'Revisar', cambios: [], motivo: q.motivo });
    const unicas = Array.from(new Map(csv.map((f) => [f.numero, f])).values());
    const filas: FilaSimBooking[] = unicas.map((f) => ({
      ...(tipoDe.get(f.numero) ?? { tipo: 'Sin cambios' as const, cambios: [] }),
      numero: f.numero,
      cabana: f.cabana,
      huesped: f.huesped,
      checkIn: f.checkIn,
      checkOut: f.checkOut,
      personas: f.personas,
      montoUsd: f.montoUsd,
      comisionUsd: f.comisionUsd,
      ivaUsd: f.ivaUsd,
      netoUsd: Math.round((f.montoUsd - f.comisionUsd) * 100) / 100,
      estado: f.cancelada ? 'Cancelada' : 'OK',
    }));
    return { filas, aplicado: aplicar };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

// --- Herramientas: pasar dólares a pesos ---

// Dólar oficial (venta) del día de cada check-in, o del día hábil anterior.
export async function dolarHistorico(
  fechas: string[],
): Promise<{ error: string } | { cotizaciones: Record<string, CotizacionUsada | null> }> {
  await exigirSesion();
  const validas = Array.from(new Set((Array.isArray(fechas) ? fechas : []).map(String))).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f));
  if (!validas.length || validas.length > 500) return { error: 'No hay fechas para buscar.' };
  try {
    const indice = indicePorFecha(await leerSerieDolarOficial());
    return { cotizaciones: Object.fromEntries(validas.map((f) => [f, cotizacionDelDia(indice, f)])) };
  } catch (e) {
    return { error: `No se pudo traer el dólar histórico (${e instanceof Error ? e.message : String(e)}). Cargá el valor a mano.` };
  }
}

// Guarda Monto (ARS) = Monto (USD) × cotización en las reservas elegidas. Vuelve a
// leer Airtable y solo toca las que siguen sin pesos (no pisa pesos ya cargados).
export async function convertirUsdAPesos(
  items: Array<{ id: string; cotizacion: number }>,
): Promise<{ error: string } | { actualizadas: number }> {
  await exigirSesion();
  if (!Array.isArray(items) || !items.length || items.length > 500) return { error: 'Elegí al menos una reserva.' };
  if (items.some((i) => !ID_AIRTABLE.test(String(i?.id)) || !cotizacionValida(Number(i?.cotizacion)))) {
    return { error: 'Hay una cotización vacía o inválida.' };
  }
  try {
    const candidatas = new Map(candidatasUsd(await leerReservas(), todayAR()).map((r) => [r.id!, r]));
    const cambios = items
      .filter((i) => candidatas.has(i.id))
      .map((i) => ({ id: i.id, fields: { 'Monto (ARS)': pesosDeUsd(candidatas.get(i.id)!.montoUsd!, Number(i.cotizacion)) } }));
    if (cambios.length) await actualizar(TABLAS.reservas, cambios);
    return { actualizadas: cambios.length };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}
