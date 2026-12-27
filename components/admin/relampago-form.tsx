'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import OfertaRelampago from '@/components/sections/oferta-relampago';
import { precioEstadia, type Tarifa } from '@/lib/facturacion/tarifas';
import type { CabinId } from '@/lib/disponibilidad';
import { fechaAR } from '@/lib/fecha';
import { MAX_DESCUENTO, validarOferta, type DatosOferta, type EstadoOferta, type Oferta } from '@/lib/ofertas';

type Resultado = { error: string } | { ok: true };
type Fila = DatosOferta & { id: string; estado: EstadoOferta };

const ESTADO: Record<EstadoOferta, { texto: string; color: string }> = {
  visible: { texto: 'Se ve en la web', color: 'bg-emerald-100 text-emerald-900' },
  ocupada: { texto: 'No se ve: noches ocupadas', color: 'bg-amber-100 text-amber-900' },
  pasada: { texto: 'No se ve: ya pasó', color: 'bg-gray-100 text-gray-700' },
  'sin-calendario': { texto: 'No se ve: no pude leer el calendario', color: 'bg-red-100 text-red-800' },
};

// Herramientas → Días relámpago: carga, vista previa y lista de ofertas.
export default function RelampagoForm({
  cabanas,
  tarifas,
  hoy,
  ofertas,
  guardar,
  eliminar,
}: {
  cabanas: Array<{ id: string; nombre: string }>;
  tarifas: Tarifa[];
  hoy: string;
  ofertas: Fila[];
  guardar: (datos: Record<keyof DatosOferta, string>) => Promise<Resultado>;
  eliminar: (id: string) => Promise<Resultado>;
}) {
  const router = useRouter();
  const [datos, setDatos] = useState({ cabana: cabanas[0]?.id ?? '', desde: '', hasta: '', descuento: '15', codigo: 'DESCUENTOBALCON' });
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, empezar] = useTransition();
  const nombreDe = (id: string) => cabanas.find((c) => c.id === id)?.nombre ?? id;

  const revision = validarOferta(datos, hoy, cabanas.map((c) => c.id));
  let previa: Oferta | null = null;
  if ('oferta' in revision) {
    try {
      const { total } = precioEstadia(datos.desde, datos.hasta, tarifas, datos.cabana as CabinId);
      previa = { ...revision.oferta, cabana: nombreDe(datos.cabana), precioNormal: total };
    } catch {
      previa = null; // algún mes sin tarifa
    }
  }

  const cambiar = (campo: keyof typeof datos) => (e: { target: { value: string } }) => {
    setMensaje(null);
    setDatos((d) => ({ ...d, [campo]: e.target.value }));
  };

  const ejecutar = (accion: () => Promise<Resultado>, listo: string, alTerminar?: () => void) =>
    empezar(async () => {
      try {
        const r = await accion();
        if ('error' in r) return setMensaje({ ok: false, texto: r.error });
        setMensaje({ ok: true, texto: listo });
        alTerminar?.();
        router.refresh();
      } catch {
        setMensaje({ ok: false, texto: 'No se pudo completar. Probá de nuevo.' });
      }
    });

  const campo = 'mt-1 block w-full rounded-lg border px-2 py-1';
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">Días relámpago</h2>
      <p className="text-sm text-valle-dark/70">
        Noches sin vender con descuento. Aparecen en la portada, en la tarjeta de su cabaña, y se ocultan solas cuando esas noches se
        ocupan o pasa la fecha de llegada.
      </p>
      {mensaje && (
        <p role="status" className={`rounded-lg px-4 py-2 ${mensaje.ok ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {mensaje.texto}
        </p>
      )}

      <div className="grid gap-6 rounded-2xl bg-white p-4 shadow md:grid-cols-2">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            ejecutar(() => guardar(datos), 'Oferta guardada: ya sale en la web.', () => setDatos((d) => ({ ...d, desde: '', hasta: '' })));
          }}
        >
          <label className="block text-sm">
            Cabaña
            <select name="cabana" value={datos.cabana} onChange={cambiar('cabana')} className={campo}>
              {cabanas.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">
              Llegada
              <input name="desde" type="date" required min={hoy} value={datos.desde} onChange={cambiar('desde')} className={campo} />
            </label>
            <label className="text-sm">
              Salida
              <input name="hasta" type="date" required min={datos.desde || hoy} value={datos.hasta} onChange={cambiar('hasta')} className={campo} />
            </label>
            <label className="text-sm">
              Descuento (%)
              <input name="descuento" type="number" required min={1} max={MAX_DESCUENTO} step={1} value={datos.descuento} onChange={cambiar('descuento')} className={campo} />
            </label>
            <label className="text-sm">
              Código
              <input name="codigo" type="text" required maxLength={20} autoComplete="off" value={datos.codigo} onChange={cambiar('codigo')} className={`${campo} uppercase`} />
            </label>
          </div>
          <button disabled={pendiente} className="rounded-lg bg-valle-dark px-4 py-2 font-semibold text-white disabled:opacity-60">
            {pendiente ? 'Un momento…' : 'Publicar oferta'}
          </button>
        </form>

        <div>
          <p className="mb-2 text-sm font-semibold">Así se va a ver{previa && ` en la ${previa.cabana}`}</p>
          {previa ? (
            <OfertaRelampago oferta={previa} />
          ) : (
            <p className="rounded-xl border-2 border-dashed p-6 text-center text-sm text-valle-dark/60">
              {datos.desde && datos.hasta && 'error' in revision ? revision.error : 'Elegí las fechas para ver el precio.'}
            </p>
          )}
          <p className="text-xs text-valle-dark/60">El precio tachado es el de tus tarifas por temporada.</p>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow">
        <h3 className="mb-3 text-xl font-bold">Ofertas cargadas</h3>
        {ofertas.length === 0 && <p className="text-sm text-valle-dark/60">Todavía no hay ofertas.</p>}
        <ul className="divide-y">
          {ofertas.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
              <b>{nombreDe(o.cabana)}</b>
              <span>{fechaAR(o.desde)} → {fechaAR(o.hasta)}</span>
              <span>{o.descuento}% OFF</span>
              <span className="text-valle-dark/70">{o.codigo}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ESTADO[o.estado].color}`}>{ESTADO[o.estado].texto}</span>
              <button
                type="button"
                disabled={pendiente}
                onClick={() => {
                  if (window.confirm(`¿Borrar la oferta de la ${nombreDe(o.cabana)} del ${fechaAR(o.desde)} al ${fechaAR(o.hasta)}?`)) {
                    ejecutar(() => eliminar(o.id), 'Oferta borrada.');
                  }
                }}
                className="ml-auto rounded-full px-3 py-1 font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
              >
                Borrar
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
