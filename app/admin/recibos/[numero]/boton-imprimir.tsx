'use client';

export default function BotonImprimir() {
  return (
    <button onClick={() => window.print()} className="rounded-full bg-valle-brown px-4 py-1 text-valle-cream">
      Imprimir
    </button>
  );
}
