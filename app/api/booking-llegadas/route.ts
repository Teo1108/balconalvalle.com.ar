// Recibe el texto del resumen diario de llegadas de Booking (lo manda el
// script de Google de scripts/booking-gmail.gs) y completa "Huésped" en las
// reservas de Booking. Misma clave que la sincronización diaria.
import { timingSafeEqual } from 'node:crypto';
import { actualizar, TABLAS } from '@/lib/facturacion/airtable';
import { cabanaDelMail, parsearLlegadas, planificarHuespedesBooking } from '@/lib/facturacion/booking-mail';
import { leerReservas } from '@/lib/facturacion/sync';

export const dynamic = 'force-dynamic';

function secretoValido(recibido: string | null): boolean {
  const esperado = process.env.SYNC_SECRET;
  if (!esperado || !recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!secretoValido(req.headers.get('x-sync-secret'))) {
    return Response.json({ error: 'No autorizado' }, { status: 401 });
  }
  let texto = '';
  try {
    texto = String(((await req.json()) as { texto?: unknown }).texto ?? '').slice(0, 200_000);
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 });
  }
  try {
    const llegadas = parsearLlegadas(texto);
    const plan = planificarHuespedesBooking(await leerReservas(), llegadas, cabanaDelMail(texto));
    await actualizar(TABLAS.reservas, plan.actualizar.map((a) => ({ id: a.id, fields: { 'Huésped': a.huesped } })));
    const resumen = { leidas: llegadas.length, completadas: plan.actualizar.length, ambiguas: plan.ambiguas, sinReserva: plan.sinReserva };
    console.log('[booking-llegadas]', resumen);
    return Response.json(resumen);
  } catch (err) {
    console.error('[booking-llegadas] error:', err);
    return Response.json({ error: 'Falló la carga' }, { status: 500 });
  }
}
