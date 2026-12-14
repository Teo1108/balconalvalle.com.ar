'use client';

// Tacho para borrar un recibo en la pestaña Recibos (pide confirmación).
import { Trash2 } from 'lucide-react';
import { fechaAR } from '@/lib/fecha';

type Accion = (form: FormData) => void | Promise<void>;

export default function BorrarRecibo({
  r,
  ultimo,
  eliminar,
}: {
  r: { id: string; numero: string; fecha: string; huesped: string; recibido: number };
  ultimo?: boolean; // el de número más alto: si se borra, el próximo recibo reutiliza el número
  eliminar: Accion;
}) {
  return (
    <form
      action={eliminar}
      className="inline"
      onSubmit={(e) => {
        const texto = `¿Borrar el recibo ${r.numero} del ${fechaAR(r.fecha)} (${r.huesped}) por $${r.recibido.toLocaleString('es-AR')}? No se puede deshacer.${ultimo ? ` El próximo recibo va a volver a usar el número ${r.numero}.` : ''}`;
        if (!window.confirm(texto)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={r.id} />
      <button
        className="ml-1 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full align-middle text-valle-dark/60 hover:bg-red-100 hover:text-red-700"
        title="Borrar recibo"
        aria-label={`Borrar recibo ${r.numero}`}
      >
        <Trash2 size={15} />
      </button>
    </form>
  );
}
