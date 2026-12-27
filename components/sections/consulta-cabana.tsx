'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { whatsappUrl } from '@/lib/config';

const diaSiguiente = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const fmt = (d: string) => d.split('-').reverse().join('/');

/** Arma la consulta de WhatsApp con fechas, huéspedes y nombre. */
export default function ConsultaCabana({ cabana, capacidad }: { cabana: string; capacidad: number }) {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [huespedes, setHuespedes] = useState('2');
  const [nombre, setNombre] = useState('');
  // Se calcula en el navegador: la página se genera una sola vez, al publicar.
  const [hoy, setHoy] = useState<string>();
  useEffect(() => setHoy(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })), []);

  // Precio de esas noches, desde la tabla Tarifas de Airtable (la misma que usan n8n y Ellie).
  const [precio, setPrecio] = useState<{ noches: number; total: number } | null>(null);
  useEffect(() => {
    setPrecio(null);
    if (!desde || !(hasta > desde)) return;
    const pedido = new AbortController();
    fetch(`/api/precio?desde=${desde}&hasta=${hasta}&cabana=${encodeURIComponent(cabana)}`, { signal: pedido.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.total === 'number' && d.total > 0) setPrecio({ noches: d.noches, total: d.total });
      })
      .catch(() => {});
    return () => pedido.abort();
  }, [desde, hasta, cabana]);

  const mensaje = [
    `Hola${nombre ? `, soy ${nombre}` : ''}. Quiero consultar disponibilidad de la ${cabana}`,
    desde && hasta > desde ? `del ${fmt(desde)} al ${fmt(hasta)}` : '',
    `para ${huespedes} ${huespedes === '1' ? 'persona' : 'personas'}.`,
  ]
    .filter(Boolean)
    .join(' ');

  const campo = 'mt-1 h-12 w-full rounded-xl border border-valle-sand bg-white px-3 text-valle-dark';

  return (
    <section id="consultar" className="bg-white px-4 py-20">
      <div className="container mx-auto max-w-2xl">
        <h2 className="mb-3 text-center text-4xl font-bold text-valle-dark">Calculá el precio</h2>
        <p className="mb-10 text-center text-valle-dark/70">
          Elegí tus fechas para ver cuánto sale. Esto no busca disponibilidad: te la confirmamos por WhatsApp.
        </p>
        <div className="grid gap-5 text-sm font-medium text-valle-dark/70 sm:grid-cols-2">
          <label>
            Llegada
            <input
              type="date"
              value={desde}
              min={hoy}
              onChange={(e) => {
                setDesde(e.target.value);
                if (hasta && hasta <= e.target.value) setHasta('');
              }}
              className={campo}
            />
          </label>
          <label>
            Salida
            <input
              type="date"
              value={hasta}
              min={desde ? diaSiguiente(desde) : hoy}
              onChange={(e) => setHasta(e.target.value)}
              className={campo}
            />
          </label>
          <label>
            Huéspedes
            <select value={huespedes} onChange={(e) => setHuespedes(e.target.value)} className={campo}>
              {Array.from({ length: capacidad }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label>
            Tu nombre (opcional)
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />
          </label>
        </div>
        {precio && (
          <p className="mt-8 text-center text-valle-dark">
            <span className="text-2xl font-bold">${precio.total.toLocaleString('es-AR')}</span>{' '}
            <span className="text-valle-dark/70">
              por {precio.noches} {precio.noches === 1 ? 'noche' : 'noches'}. Consultá la disponibilidad por WhatsApp.
            </span>
          </p>
        )}
        {/* Enlace real, no botón: así se cuenta el clic en las estadísticas. */}
        <a
          href={whatsappUrl(mensaje)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-8 flex items-center justify-center gap-2 rounded-xl bg-green-700 py-4 text-lg font-semibold text-white transition-colors hover:bg-green-800"
        >
          <MessageCircle size={20} />
          Consultar por WhatsApp
        </a>
        <p className="mt-4 text-center text-sm text-valle-dark/70">
          También podés ver las noches libres en el{' '}
          <Link href="/calendario" className="underline underline-offset-4 hover:text-valle-brown">
            calendario
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
