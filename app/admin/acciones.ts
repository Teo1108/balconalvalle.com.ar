'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_SESION, sesionValida } from '@/lib/admin-auth';
import { crear, TABLAS } from '@/lib/facturacion/airtable';
import { leerRecibos, siguienteNumero } from '@/lib/facturacion/recibos';
import { leerReservas } from '@/lib/facturacion/sync';

async function exigirSesion() {
  if (!(await sesionValida(cookies().get(COOKIE_SESION)?.value))) redirect('/admin/login');
}

export async function emitirRecibo(form: FormData) {
  await exigirSesion();
  const uid = String(form.get('reservaUid') ?? '');
  const recibido = Math.round(Number(form.get('recibido')));
  const fecha = String(form.get('fecha') ?? '');
  if (!uid || !Number.isFinite(recibido) || recibido <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    redirect('/admin?error=recibo');
  }

  const [reservas, recibos] = await Promise.all([leerReservas(), leerRecibos()]);
  const reserva = reservas.find((r) => r.uid === uid);
  if (!reserva) redirect('/admin?error=reserva');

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

export async function salir() {
  cookies().delete({ name: COOKIE_SESION, path: '/admin' });
  redirect('/admin/login');
}
