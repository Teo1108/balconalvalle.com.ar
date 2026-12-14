import Link from 'next/link';
import { fechaAR } from '@/lib/fecha';
import { notFound } from 'next/navigation';
import { leerRecibos, PIE_RECIBO } from '@/lib/facturacion/recibos';
import { nombreVisible } from '@/lib/facturacion/analisis';
import { leerReservas } from '@/lib/facturacion/sync';
import BotonImprimir from './boton-imprimir';

export const dynamic = 'force-dynamic';

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const NOMBRE_CABANA: Record<string, string> = { cabana1: 'Cabaña 1', cabana2: 'Cabaña 2', cabana3: 'Cabaña 3' };

export default async function ReciboPage({ params }: { params: { numero: string } }) {
  const recibos = await leerRecibos();
  const recibo = recibos.find((r) => r.numero === params.numero);
  if (!recibo) notFound();
  const reserva = (await leerReservas()).find((r) => r.uid === recibo.reservaUid);

  // Saldo: total menos todo lo recibido para esa reserva hasta este recibo.
  const recibidoHastaAca = recibos
    .filter((r) => r.reservaUid === recibo.reservaUid && r.numero <= recibo.numero)
    .reduce((s, r) => s + r.recibido, 0);
  const saldo = Math.max(0, recibo.total - recibidoHastaAca);

  // El nombre sale de la reserva (fuente de verdad); si no tiene, el copiado en el recibo.
  const huesped = nombreVisible(reserva?.huesped ?? '') || nombreVisible(recibo.huesped) || recibo.huesped;

  const filas: Array<[string, string]> = [
    ['Huésped', huesped],
    ['Cabaña', NOMBRE_CABANA[recibo.cabana] ?? recibo.cabana],
    ['Check-in', recibo.checkIn],
    ['Check-out', recibo.checkOut],
    ['Total de la estadía', pesos(recibo.total)],
    ['Monto recibido', pesos(recibo.recibido)],
    ['Saldo', pesos(saldo)],
  ];

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <div className="mb-4 flex justify-between print:hidden">
        <Link href="/admin" className="underline">← Volver</Link>
        <BotonImprimir />
      </div>
      <article className="rounded-2xl bg-white p-8 shadow print:shadow-none">
        <h1 className="text-2xl font-bold">Balcón al Valle Grande</h1>
        <p className="text-sm text-valle-dark/70">Valle Grande, San Rafael, Mendoza</p>
        <div className="my-6 flex justify-between border-y py-3">
          <span className="font-semibold">Recibo {recibo.numero}</span>
          <span>{fechaAR(recibo.fecha)}</span>
        </div>
        <dl className="space-y-2">
          {filas.map(([k, v]) => (
            <div key={k} className="flex justify-between">
              <dt className="text-valle-dark/70">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 border-t pt-4 text-center text-sm text-valle-dark/70">{PIE_RECIBO}</p>
      </article>
    </main>
  );
}
