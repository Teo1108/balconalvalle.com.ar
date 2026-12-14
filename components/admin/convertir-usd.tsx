'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { fechaAR } from '@/lib/fecha';
import { cotizacionValida, pesosDeUsd } from '@/lib/facturacion/convertir-usd';
import type { CotizacionUsada } from '@/lib/facturacion/dolar-historico';

export type FilaUsd = { id: string; cabana: string; huesped: string; origen: string; checkIn: string; checkOut: string; noches: number; usd: number };
type Accion = (items: Array<{ id: string; cotizacion: number }>) => Promise<{ error: string } | { actualizadas: number }>;
type Historico = (fechas: string[]) => Promise<{ error: string } | { cotizaciones: Record<string, CotizacionUsada | null> }>;

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const dolares = (n: number) => `US$ ${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
// "1180", "1.180" (miles), "1180,5" o "1180.5".
const aNumero = (v: string) => {
  const t = v.trim();
  if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
};

// Herramientas → pasar a pesos las reservas cobradas en dólares con la cotización que cargue el admin.
export default function ConvertirUsd({ filas, convertir, historico }: { filas: FilaUsd[]; convertir: Accion; historico: Historico }) {
  const router = useRouter();
  const [general, setGeneral] = useState('');
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, empezar] = useTransition();
  const [buscando, empezarBusqueda] = useTransition();
  // Dólar histórico por fecha de check-in (null = no se usa, se toma el valor manual).
  const [historicas, setHistoricas] = useState<Record<string, CotizacionUsada | null> | null>(null);

  const cot = aNumero(general);
  // Cotización de cada fila: la histórica de su check-in; si no hay, el valor manual.
  const usada = (f: FilaUsd): CotizacionUsada | null => {
    const h = historicas?.[f.checkIn];
    if (h && cotizacionValida(h.valor)) return h;
    return cotizacionValida(cot) ? { fecha: '', valor: cot } : null;
  };

  const usarHistorico = () =>
    empezarBusqueda(async () => {
      const r = await historico(filas.map((f) => f.checkIn));
      if ('error' in r) {
        setHistoricas(null);
        setMensaje({ ok: false, texto: r.error });
        return;
      }
      setHistoricas(r.cotizaciones);
      const sin = filas.filter((f) => !r.cotizaciones[f.checkIn]).length;
      setMensaje(
        sin
          ? { ok: false, texto: `Dólar histórico cargado. ${sin} reserva(s) sin cotización para su fecha: usan el valor manual.` }
          : { ok: true, texto: 'Dólar histórico cargado: cada reserva usa la venta del oficial del día de su check-in.' },
      );
    });
  const elegir = (id: string, si: boolean) =>
    setElegidas((s) => {
      const n = new Set(s);
      if (si) n.add(id);
      else n.delete(id);
      return n;
    });
  const todas = filas.length > 0 && elegidas.size === filas.length;

  const resumen = useMemo(() => {
    let usd = 0;
    let ars = 0;
    for (const f of filas) {
      if (!elegidas.has(f.id)) continue;
      usd += f.usd;
      const u = usada(f);
      if (u) ars += pesosDeUsd(f.usd, u.valor);
    }
    return { usd, ars };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, elegidas, cot, historicas]);

  const aplicar = () => {
    const marcadas = filas.filter((f) => elegidas.has(f.id));
    if (marcadas.some((f) => !usada(f))) return setMensaje({ ok: false, texto: 'Cargá un valor del dólar válido (o tocá Dólar histórico API).' });
    if (!confirm(`¿Guardar Monto (ARS) en ${elegidas.size} reservas por ${pesos(resumen.ars)} en total?`)) return;
    const items = marcadas.map((f) => ({ id: f.id, cotizacion: usada(f)!.valor }));
    empezar(async () => {
      const r = await convertir(items);
      if ('error' in r) setMensaje({ ok: false, texto: r.error });
      else {
        setMensaje({ ok: true, texto: `Listo: ${r.actualizadas} reservas pasadas a pesos.` });
        setElegidas(new Set());
        router.refresh();
      }
    });
  };

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">Pasar USD a pesos</h2>
      <p className="text-sm text-valle-dark/70">
        Reservas con Monto (USD) cargado, Monto (ARS) vacío o en 0, y check-in anterior a hoy. Cargá el valor del dólar (o tocá &quot;Dólar histórico API&quot;: venta del oficial del día del check-in, o del día hábil anterior), marcá las reservas y tocá
        Aplicar: se guarda Monto (ARS) = Monto (USD) × valor del dólar, que pasa a ser el Total en pesos de Facturación. Monto (USD) no se toca.
      </p>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow">
        <label className="text-sm">
          {historicas ? 'Valor manual (solo filas sin dato de la API)' : 'Valor del dólar'}
          <input
            inputMode="decimal"
            value={general}
            onChange={(e) => setGeneral(e.target.value)}
            placeholder="ej. 1180"
            className="mt-1 block w-40 rounded-lg border px-2 py-1"
          />
        </label>
        <div className="text-sm">
          <b>{elegidas.size}</b> elegidas · {dolares(Math.round(resumen.usd * 100) / 100)} → <b>{pesos(resumen.ars)}</b>
          <span className="block text-xs text-valle-dark/60">
            {historicas ? 'Usando dólar histórico de la API (por fecha de check-in)' : 'Usando el valor manual'}
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {historicas ? (
            <button onClick={() => { setHistoricas(null); setMensaje(null); }} className="text-sm underline">
              Volver al valor manual
            </button>
          ) : (
            <button
              onClick={usarHistorico}
              disabled={buscando || filas.length === 0}
              className="rounded-lg border border-valle-dark px-4 py-2 text-sm font-semibold text-valle-dark disabled:opacity-50"
            >
              {buscando ? 'Buscando…' : 'Dólar histórico API'}
            </button>
          )}
          <button
            onClick={aplicar}
            disabled={pendiente || elegidas.size === 0}
            className="rounded-lg bg-valle-dark px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pendiente ? 'Guardando…' : `Aplicar ${elegidas.size || ''}`}
          </button>
        </div>
      </div>

      {mensaje && <p className={`rounded-lg px-4 py-2 ${mensaje.ok ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{mensaje.texto}</p>}

      <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow">
        {filas.length === 0 ? (
          <p className="py-6 text-center text-valle-dark/60">No hay reservas en dólares sin pesos.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-valle-dark/70">
              <tr className="border-b">
                <th className="py-2 pr-2">
                  <input type="checkbox" checked={todas} onChange={(e) => setElegidas(e.target.checked ? new Set(filas.map((f) => f.id)) : new Set())} aria-label="Elegir todas" />
                </th>
                <th className="pr-3">Cabaña</th>
                <th className="pr-3">Check-in</th>
                <th className="pr-3">Check-out</th>
                <th className="pr-3">Noches</th>
                <th className="pr-3">Huésped</th>
                <th className="pr-3">Origen</th>
                <th className="pr-3 text-right">Monto (USD)</th>
                <th className="pr-3 text-right">Dólar usado</th>
                <th className="text-right">Monto (ARS) a guardar</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const u = usada(f);
                return (
                  <tr key={f.id} className={`border-b last:border-0 ${elegidas.has(f.id) ? 'bg-amber-50' : ''}`}>
                    <td className="py-1 pr-2">
                      <input type="checkbox" checked={elegidas.has(f.id)} onChange={(e) => elegir(f.id, e.target.checked)} aria-label={`Elegir ${f.huesped}`} />
                    </td>
                    <td className="pr-3">{f.cabana}</td>
                    <td className="whitespace-nowrap pr-3">{fechaAR(f.checkIn)}</td>
                    <td className="whitespace-nowrap pr-3">{fechaAR(f.checkOut)}</td>
                    <td className="pr-3">{f.noches}</td>
                    <td className="pr-3">{f.huesped || '(sin nombre)'}</td>
                    <td className="pr-3">{f.origen}</td>
                    <td className="whitespace-nowrap pr-3 text-right">{dolares(f.usd)}</td>
                    <td className="whitespace-nowrap pr-3 text-right">
                      {u ? (
                        <>
                          {pesos(u.valor)}
                          {u.fecha && <span className="block text-xs text-valle-dark/60">oficial venta {fechaAR(u.fecha)}</span>}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">{u ? pesos(pesosDeUsd(f.usd, u.valor)) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
