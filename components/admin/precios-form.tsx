import { CABINS } from '@/lib/disponibilidad';
import { TEMPORADAS, type Tarifa } from '@/lib/facturacion/tarifas';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const COLOR: Record<string, string> = { Alta: 'bg-red-50', Media: 'bg-amber-50', Baja: 'bg-green-50' };

// Precio por noche de las 3 temporadas y a cuál pertenece cada mes.
// Lo leen Ellie (/api/precio), BookSlot (n8n) y los totales del panel.
export default function PreciosForm({
  tarifas,
  guardar,
  ok,
}: {
  tarifas: Tarifa[];
  guardar: (form: FormData) => Promise<void>;
  ok: boolean;
}) {
  const de = (t: string) => tarifas.find((x) => x.temporada === t);
  const temporadaDe = (mes: number) => tarifas.find((t) => t.meses.includes(mes))?.temporada ?? '';
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">Precios por temporada</h2>
      <p className="text-sm text-valle-dark/70">
        Cada noche se cobra con el precio de la temporada de su mes. Una cabaña con el casillero vacío usa el precio general. Al guardar, Ellie y las pre-reservas usan estos precios al instante.
      </p>
      {ok && <p className="rounded-lg bg-green-100 px-4 py-2 text-green-800">Precios guardados.</p>}
      <form action={guardar} className="space-y-6 rounded-2xl bg-white p-4 shadow">
        <div className="grid gap-4 sm:grid-cols-3">
          {TEMPORADAS.map((t) => (
            <div key={t} className={`rounded-xl p-3 text-sm ${COLOR[t]}`}>
              <label>
              <span className="font-semibold">{t}</span> · precio general por noche
              <span className="mt-1 flex items-center gap-1">
                $
                <input
                  name={`precio-${t}`}
                  type="text"
                  inputMode="numeric"
                  pattern="[1-9][0-9]*"
                  title="Solo números, sin puntos ni comas. Ej: 79900"
                  required
                  defaultValue={de(t)?.precioNoche ?? ''}
                  className="block w-full rounded-lg border px-2 py-1"
                />
              </span>
              </label>
              {CABINS.map((c) => (
                <label key={c.id} className="mt-2 flex items-center gap-2">
                  <span className="w-20 shrink-0">{c.name}</span>$
                  <input
                    name={`precio-${t}-${c.id}`}
                    type="text"
                    inputMode="numeric"
                    pattern="[1-9][0-9]*"
                    title="Solo números, sin puntos ni comas. Vacío = precio general"
                    placeholder="igual al general"
                    defaultValue={de(t)?.porCabana?.[c.id] ?? ''}
                    className="block w-full min-w-0 rounded-lg border px-2 py-1"
                  />
                </label>
              ))}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {MESES.map((nombre, i) => (
            <label key={nombre} className="text-sm">
              {nombre}
              <select
                name={`mes-${i + 1}`}
                required
                defaultValue={temporadaDe(i + 1)}
                className="mt-1 block w-full rounded-lg border px-2 py-1"
              >
                {!temporadaDe(i + 1) && <option value="">Elegir…</option>}
                {TEMPORADAS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button type="submit" className="rounded-lg bg-valle-dark px-4 py-2 font-semibold text-white">
          Guardar precios
        </button>
      </form>
    </section>
  );
}
