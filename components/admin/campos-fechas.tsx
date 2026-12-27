'use client';

// Check-in y check-out del formulario "Modificar", con las noches recalculadas en el momento.
import { useState } from 'react';
import { noches } from '@/lib/facturacion/tarifas';

export default function CamposFechas({ checkIn, checkOut, className }: { checkIn: string; checkOut: string; className: string }) {
  const [desde, setDesde] = useState(checkIn);
  const [hasta, setHasta] = useState(checkOut);
  const n = desde && hasta ? noches(desde, hasta) : NaN;
  const cambio = desde !== checkIn || hasta !== checkOut;
  return (
    <div>
      <label className="block">
        Check-in
        <input name="checkIn" type="date" required value={desde} onChange={(e) => setDesde(e.target.value)} className={className} />
      </label>
      <label className="mt-2 block">
        Check-out
        <input name="checkOut" type="date" required value={hasta} onChange={(e) => setHasta(e.target.value)} className={className} />
      </label>
      <p className={`mt-1 font-semibold ${n > 0 ? '' : 'text-red-700'}`} aria-live="polite">
        {n > 0 ? `${n} ${n === 1 ? 'noche' : 'noches'}` : 'El check-out tiene que ser posterior al check-in.'}
      </p>
      {cambio && (
        <p className="text-[11px] text-valle-dark/60">
          Si hay un Total cargado abajo, no cambia solo: revisalo. Esto no mueve la reserva en Google ni en Booking.
        </p>
      )}
    </div>
  );
}
