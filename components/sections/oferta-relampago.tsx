import { Zap } from 'lucide-react';
import { whatsappUrl } from '@/lib/config';
import { fechasOferta, mensajeOferta, nochesOferta, pesos, precioOferta, type Oferta } from '@/lib/ofertas';

/** Recuadro de días relámpago en la tarjeta de una cabaña. */
export default function OfertaRelampago({ oferta }: { oferta: Oferta }) {
  const noches = nochesOferta(oferta);
  return (
    <a
      href={whatsappUrl(mensajeOferta(oferta))}
      target="_blank"
      rel="noopener noreferrer"
      className="mb-4 block rounded-xl border-2 border-valle-brown bg-white p-4 text-valle-dark transition-shadow hover:shadow-md"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-bold text-valle-brown">
          <Zap size={18} className="shrink-0 fill-amber-400 text-amber-500" />
          Días relámpago
        </span>
        <span className="whitespace-nowrap rounded-full bg-red-600 px-2.5 py-1 text-sm font-bold text-white">
          {oferta.descuento}% OFF
        </span>
      </span>
      <span className="mt-2 block text-sm">
        Del {fechasOferta(oferta)} · {noches} {noches === 1 ? 'noche' : 'noches'}
      </span>
      <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <s className="text-valle-dark/60">{pesos(oferta.precioNormal)}</s>
        <span className="text-2xl font-bold">{pesos(precioOferta(oferta))}</span>
        <span className="text-sm font-semibold text-green-700">Ahorrás {pesos(oferta.precioNormal - precioOferta(oferta))}</span>
      </span>
      <span className="mt-2 block text-xs text-valle-dark/70">
        Pedilo por WhatsApp con el código <b className="text-valle-dark">{oferta.codigo}</b>
      </span>
    </a>
  );
}
