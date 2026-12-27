// Botón "Modificar" de una reserva: fechas, personas, total (Monto ARS / USD), seña, recibido y notas.
import { Pencil } from 'lucide-react';
import type { FilaReserva } from '@/lib/facturacion/sync';
import CamposFechas from './campos-fechas';

const campo = 'mt-0.5 block w-full rounded-lg border border-valle-sand/60 bg-white px-2 py-1 text-sm';

export default function EditarReserva({
  r,
  sena,
  recibido,
  volver,
  accion,
}: {
  r: FilaReserva;
  sena: number;
  recibido: number;
  volver: string;
  accion: (form: FormData) => Promise<void>;
}) {
  if (!r.id) return null;
  return (
    <details className="relative">
      <summary
        className="inline-flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-full text-valle-dark/70 hover:bg-valle-sand/40 hover:text-valle-dark"
        title="Modificar reserva"
        aria-label="Modificar reserva"
      >
        <Pencil size={16} />
      </summary>
      <form action={accion} className="mt-2 w-60 space-y-2 rounded-xl bg-valle-cream p-3 text-xs text-valle-dark shadow-lg ring-1 ring-valle-sand/60">
        <input type="hidden" name="id" value={r.id} />
        <input type="hidden" name="volver" value={volver} />
        <CamposFechas key={`${r.checkIn}-${r.checkOut}`} checkIn={r.checkIn} checkOut={r.checkOut} className={campo} />
        <label className="block">
          Personas
          <input name="personas" type="text" inputMode="numeric" pattern="[0-9]+" title="Solo números, sin puntos ni comas. Ej: 30000" autoComplete="off" defaultValue={r.personas ?? ''} className={campo} />
        </label>
        <label className="block">
          Total (ARS)
          <input name="totalArs" type="text" inputMode="numeric" pattern="[0-9]+" title="Solo números, sin puntos ni comas. Ej: 30000" autoComplete="off" defaultValue={r.montoArs ?? ''} placeholder={String(r.precio)} className={campo} />
          <span className="text-[11px] text-valle-dark/60">Vacío: usa el precio de la nota o la tarifa.</span>
        </label>
        <label className="block">
          Total (USD)
          <input name="totalUsd" type="text" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" title="Ej: 296.80 (sin punto de miles)" autoComplete="off" defaultValue={r.montoUsd ?? ''} className={campo} />
        </label>
        <label className="block">
          Seña (ARS)
          <input name="sena" type="text" inputMode="numeric" pattern="[0-9]+" title="Solo números, sin puntos ni comas. Ej: 30000" autoComplete="off" defaultValue={sena || ''} className={campo} />
        </label>
        <label className="block">
          Recibido total (ARS)
          <input name="recibido" type="text" inputMode="numeric" pattern="[0-9]+" title="Solo números, sin puntos ni comas. Ej: 30000" autoComplete="off" defaultValue={recibido || ''} className={campo} />
          <span className="text-[11px] text-valle-dark/60">Todo lo cobrado, seña incluida. Si sube, se crea un recibo por la diferencia.</span>
        </label>
        <label className="block">
          Notas del calendario
          <textarea name="notas" rows={3} defaultValue={r.descripcion ?? ''} className={campo} />
          <span className="text-[11px] text-valle-dark/60">Si el evento ya tiene nota en Google, agregá texto sin borrar el que está (o cambialo en Google).</span>
        </label>
        <button className="w-full rounded-full bg-valle-brown py-1.5 font-semibold text-valle-cream">Guardar</button>
      </form>
    </details>
  );
}
