'use client';

// Lápiz (editar) y tacho (eliminar) de cada gasto en /admin.
import { Pencil, Trash2 } from 'lucide-react';
import type { FilaGasto } from '@/lib/facturacion/analisis';
import { fechaAR } from '@/lib/fecha';

type Accion = (form: FormData) => Promise<void>;
const campo = 'mt-0.5 block w-full rounded-lg border border-valle-sand/60 bg-white px-2 py-1 text-sm';
const icono = 'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-valle-dark/70 hover:bg-valle-sand/40 hover:text-valle-dark';
const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;

export default function AccionesGasto({
  g,
  categorias,
  volver,
  modificar,
  eliminar,
}: {
  g: FilaGasto;
  categorias: readonly string[];
  volver: string;
  modificar: Accion;
  eliminar: Accion;
}) {
  if (!g.id) return null;
  return (
    <div className="flex items-center justify-end gap-1">
      <details className="relative">
        <summary className={`${icono} list-none`} title="Editar gasto" aria-label="Editar gasto">
          <Pencil size={16} />
        </summary>
        <form action={modificar} className="absolute right-0 z-10 mt-2 w-64 space-y-2 rounded-xl bg-valle-cream p-3 text-xs text-valle-dark shadow-lg ring-1 ring-valle-sand/60">
          <input type="hidden" name="id" value={g.id} />
          <input type="hidden" name="volver" value={volver} />
          <label className="block">
            Fecha
            <input type="date" name="fecha" required defaultValue={g.fecha} className={campo} />
          </label>
          <label className="block">
            Concepto
            <input name="concepto" required defaultValue={g.concepto} className={campo} />
          </label>
          <label className="block">
            Categoría
            <select name="categoria" defaultValue={g.categoria} className={campo}>
              {categorias.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block">
            Cabaña
            <select name="cabana" defaultValue={g.cabana} className={campo}>
              <option value="Ambas">Todas</option>
              <option value="cabana1">Cabaña 1</option>
              <option value="cabana2">Cabaña 2</option>
              <option value="cabana3">Cabaña 3</option>
            </select>
          </label>
          <label className="block">
            Monto
            <input name="monto" type="text" inputMode="numeric" pattern="[1-9][0-9]*" title="Solo números, sin puntos ni comas. Ej: 30000" autoComplete="off" required defaultValue={g.monto} className={campo} />
          </label>
          <button className="w-full rounded-full bg-valle-brown py-1.5 font-semibold text-valle-cream">Guardar</button>
        </form>
      </details>

      <form
        action={eliminar}
        onSubmit={(e) => {
          if (!window.confirm(`¿Eliminar el gasto "${g.concepto}" del ${fechaAR(g.fecha)} por ${pesos(g.monto)}?`)) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={g.id} />
        <input type="hidden" name="volver" value={volver} />
        <button className={`${icono} hover:!bg-red-100 hover:!text-red-700`} title="Eliminar gasto" aria-label="Eliminar gasto">
          <Trash2 size={16} />
        </button>
      </form>
    </div>
  );
}
