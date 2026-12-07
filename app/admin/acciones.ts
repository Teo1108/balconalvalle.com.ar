'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_SESION, sesionValida } from '@/lib/admin-auth';
import { actualizar, borrar, crear, TABLAS } from '@/lib/facturacion/airtable';
import { CABIN_IDS, CABINS, todayAR } from '@/lib/disponibilidad';
import { leerRecibos, planRecibido, planSena, saldoDeReserva, siguienteNumero } from '@/lib/facturacion/recibos';
import { conPrecioDeNota } from '@/lib/facturacion/precio-nota';
import { ejecutarSync, guardarTarifas, leerReservas } from '@/lib/facturacion/sync';
import { tarifasDelFormulario } from '@/lib/facturacion/tarifas';
import { CATEGORIAS_GASTO } from '@/lib/facturacion/analisis';
import { borrarGasto, editarGasto, guardarGasto } from '@/lib/facturacion/datos-analisis';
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
      'Huésped': reserva.huesped || 'Huésped de Booking',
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
        'Huésped': reserva.huesped || `Huésped de ${reserva.origen}`,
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

// Modificar una reserva desde /admin: personas, total (Monto ARS / USD) y seña.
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

  await actualizar(TABLAS.reservas, [{ id, fields: { Personas: personas, 'Monto (ARS)': totalArs, 'Monto (USD)': totalUsd } }]);

  const reciboNuevo = (reserva: FilaReserva, monto: number, numero: string) => ({
    'Número': numero,
    Fecha: todayAR(),
    'Huésped': reserva.huesped || `Huésped de ${reserva.origen}`,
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
  await guardarTarifas(tarifas);
  redirect('/admin?tab=precios&ok=1');
}

export async function salir() {
  cookies().delete({ name: COOKIE_SESION, path: '/admin' });
  redirect('/admin/login');
}
