'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_SESION, sesionValida } from '@/lib/admin-auth';
import { actualizar, crear, TABLAS } from '@/lib/facturacion/airtable';
import { todayAR } from '@/lib/disponibilidad';
import { leerRecibos, planSena, saldoDeReserva, siguienteNumero } from '@/lib/facturacion/recibos';
import { conPrecioDeNota } from '@/lib/facturacion/precio-nota';
import { leerReservas } from '@/lib/facturacion/sync';
import { CATEGORIAS_GASTO } from '@/lib/facturacion/analisis';
import { guardarGasto } from '@/lib/facturacion/datos-analisis';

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

export async function agregarGasto(form: FormData) {
  await exigirSesion();
  const fecha = String(form.get('fecha') ?? '');
  const concepto = String(form.get('concepto') ?? '').trim().slice(0, 200);
  const categoria = String(form.get('categoria') ?? '');
  const cabana = String(form.get('cabana') ?? '');
  const monto = Math.round(Number(form.get('monto')));
  const valido =
    /^\d{4}-\d{2}-\d{2}$/.test(fecha) &&
    concepto.length > 0 &&
    (CATEGORIAS_GASTO as readonly string[]).includes(categoria) &&
    ['cabana1', 'cabana2', 'Ambas'].includes(cabana) &&
    Number.isFinite(monto) &&
    monto > 0;
  if (!valido) redirect('/admin?tab=gastos&error=gasto');
  await guardarGasto({ fecha, concepto, categoria, cabana: cabana as 'cabana1' | 'cabana2' | 'Ambas', monto });
  redirect('/admin?tab=gastos');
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
// Campo vacío: personas y montos se borran (vuelve a nota/tarifa); la seña no se toca.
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
  if (!/^rec[A-Za-z0-9]{14}$/.test(id) || [personas, totalArs, totalUsd, sena].some((n) => Number.isNaN(n))) {
    redirect(`${volver}&error=modificar`);
  }

  await actualizar(TABLAS.reservas, [{ id, fields: { Personas: personas, 'Monto (ARS)': totalArs, 'Monto (USD)': totalUsd } }]);

  if (sena !== null) {
    const [reservas, recibos] = await Promise.all([leerReservas().then(conPrecioDeNota), leerRecibos()]);
    const reserva = reservas.find((r) => r.id === id);
    if (!reserva) redirect(`${volver}&error=modificar`);
    const plan = planSena(reserva.uid, sena, recibos.filter((r) => r.reservaUid === reserva.uid));
    if (plan.crear) {
      await crear(TABLAS.recibos, [
        {
          'Número': siguienteNumero(recibos.map((r) => r.numero)),
          Fecha: todayAR(),
          'Huésped': reserva.huesped || `Huésped de ${reserva.origen}`,
          'Cabaña': reserva.cabana,
          'Check-in': reserva.checkIn,
          'Check-out': reserva.checkOut,
          'Total (ARS)': reserva.precio,
          'Monto recibido (ARS)': sena,
          'Reserva UID': reserva.uid,
        },
      ]);
    } else if (plan.actualizarId) {
      await actualizar(TABLAS.recibos, [{ id: plan.actualizarId, fields: { 'Monto recibido (ARS)': plan.monto } }]);
    }
  }
  redirect(volver);
}

export async function salir() {
  cookies().delete({ name: COOKIE_SESION, path: '/admin' });
  redirect('/admin/login');
}
