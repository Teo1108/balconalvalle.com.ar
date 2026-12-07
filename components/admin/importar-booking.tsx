'use client';

import { useMemo, useState, useTransition } from 'react';
import type { FilaSimBooking, ResultadoImportBooking } from '@/app/admin/acciones';

type Accion = (textos: string[], aplicar: boolean) => Promise<ResultadoImportBooking>;
type Clave = keyof Omit<FilaSimBooking, 'cambios'>;

// Columna de la tabla y campo de Airtable que la representa (para resaltar lo que cambia).
const COLUMNAS: Array<{ clave: Clave; titulo: string; campo?: string; numero?: boolean }> = [
  { clave: 'tipo', titulo: 'Acción' },
  { clave: 'numero', titulo: 'Nro Booking', campo: 'Nro Booking' },
  { clave: 'cabana', titulo: 'Cabaña', campo: 'Cabaña' },
  { clave: 'huesped', titulo: 'Huésped', campo: 'Huésped' },
  { clave: 'checkIn', titulo: 'Check-in', campo: 'Check-in' },
  { clave: 'checkOut', titulo: 'Check-out', campo: 'Check-out' },
  { clave: 'personas', titulo: 'Personas', campo: 'Personas', numero: true },
  { clave: 'montoUsd', titulo: 'Monto USD', campo: 'Monto (USD)', numero: true },
  { clave: 'comisionUsd', titulo: 'Comisión USD', campo: 'Comisión (USD)', numero: true },
  { clave: 'estado', titulo: 'Estado CSV', campo: 'Estado' },
  { clave: 'motivo', titulo: 'Motivo' },
];

const COLOR_TIPO: Record<string, string> = {
  Actualizar: 'bg-amber-100 text-amber-900',
  Crear: 'bg-green-100 text-green-800',
  Revisar: 'bg-red-100 text-red-800',
  'Sin cambios': 'bg-gray-100 text-gray-600',
};

// Sube los CSV mensuales de Booking: primero simula, después "Aplicar" guarda.
export default function ImportarBooking({ importar }: { importar: Accion }) {
  const [textos, setTextos] = useState<string[]>([]);
  const [nombres, setNombres] = useState<string[]>([]);
  const [resultado, setResultado] = useState<ResultadoImportBooking | null>(null);
  const [orden, setOrden] = useState<{ clave: Clave; asc: boolean }>({ clave: 'checkIn', asc: true });
  const [pendiente, empezar] = useTransition();

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(e.target.files ?? []);
    e.target.value = ''; // permite volver a elegir el mismo archivo
    setResultado(null);
    setNombres(archivos.map((a) => a.name));
    const leidos = await Promise.all(archivos.map((a) => a.text()));
    setTextos(leidos);
    if (leidos.length) empezar(async () => setResultado(await importar(leidos, false)));
  }

  const aplicar = () => {
    if (!confirm('¿Guardar estos cambios en Airtable (Reservas calendario)?')) return;
    empezar(async () => setResultado(await importar(textos, true)));
  };

  const ok = resultado && !('error' in resultado) ? resultado : null;
  const cuenta = (t: string) => ok?.filas.filter((f) => f.tipo === t).length ?? 0;
  const aEscribir = cuenta('Actualizar') + cuenta('Crear');

  const filas = useMemo(() => {
    if (!ok) return [];
    const { clave, asc } = orden;
    return [...ok.filas].sort((a, b) => {
      const x = a[clave] ?? '';
      const y = b[clave] ?? '';
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
      return asc ? c : -c;
    });
  }, [ok, orden]);

  const ordenarPor = (clave: Clave) => setOrden((o) => ({ clave, asc: o.clave === clave ? !o.asc : true }));

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">Importar CSV de Booking</h2>
      <p className="text-sm text-valle-dark/70">
        Subí el &quot;reservation statements overview&quot; mensual de Booking. Primero se muestra una simulación; nada se guarda hasta tocar Aplicar.
        Completa huésped, personas, monto y comisión en USD, número de reserva y canceladas.
      </p>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow">
        <input type="file" accept=".csv,text/csv" multiple onChange={elegir} disabled={pendiente} className="text-sm" />
        {pendiente && <span className="text-sm text-valle-dark/60">Procesando…</span>}
        {ok && !ok.aplicado && aEscribir > 0 && (
          <button onClick={aplicar} disabled={pendiente} className="rounded-lg bg-valle-dark px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            Aplicar {aEscribir} cambios
          </button>
        )}
      </div>

      {resultado && 'error' in resultado && <p className="rounded-lg bg-red-100 px-4 py-2 text-red-800">{resultado.error}</p>}

      {ok && (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow">
          <p className={`rounded-lg px-4 py-2 ${ok.aplicado ? 'bg-green-100 text-green-800' : 'bg-amber-50 text-amber-900'}`}>
            {ok.aplicado ? 'Guardado en Airtable. ' : 'Simulación (no se guardó nada). '}
            {nombres.join(', ')}: {ok.filas.length} reservas · actualizar {cuenta('Actualizar')} · crear {cuenta('Crear')} · sin cambios{' '}
            {cuenta('Sin cambios')} · a revisar {cuenta('Revisar')}
          </p>
          <p className="text-xs text-valle-dark/60">Clic en una columna para ordenar. En amarillo, el dato que se escribe en Airtable.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  {COLUMNAS.map((c) => (
                    <th key={c.clave} className={`cursor-pointer select-none whitespace-nowrap px-2 py-1 ${c.numero ? 'text-right' : ''}`} onClick={() => ordenarPor(c.clave)}>
                      {c.titulo}
                      {orden.clave === c.clave ? (orden.asc ? ' ▲' : ' ▼') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.numero} className="border-b last:border-0">
                    {COLUMNAS.map((c) => {
                      const v = f[c.clave];
                      const cambia = c.campo && f.tipo === 'Actualizar' && f.cambios.includes(c.campo);
                      return (
                        <td key={c.clave} className={`whitespace-nowrap px-2 py-1 ${c.numero ? 'text-right' : ''} ${cambia ? 'bg-amber-100' : ''}`}>
                          {c.clave === 'tipo' ? (
                            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${COLOR_TIPO[f.tipo]}`}>{f.tipo}</span>
                          ) : c.clave === 'motivo' ? (
                            <span className="whitespace-normal text-red-800">{v ?? ''}</span>
                          ) : (
                            String(v ?? '')
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
