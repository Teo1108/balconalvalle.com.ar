import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import SecuenciaScroll from '@/components/secuencia-scroll';

// Cada cabaña con recorrido: sus cuadros están en `${carpeta}/lg` y `${carpeta}/sm`.
const RECORRIDOS: Record<string, { titulo: string; carpeta: string; cuadros: number }> = {
  'cabana-1': { titulo: 'Cabaña 1', carpeta: '/images/cabania1/secuencia', cuadros: 51 },
  'cabana-2': { titulo: 'Cabaña 2', carpeta: '/images/cabania2/secuencia', cuadros: 54 },
};

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(RECORRIDOS).map((cabana) => ({ cabana }));
}

export function generateMetadata({ params }: { params: { cabana: string } }): Metadata {
  const r = RECORRIDOS[params.cabana];
  if (!r) return {};
  return {
    title: `Recorrido ${r.titulo} | Balcón al Valle`,
    description: `Recorré la ${r.titulo} en Valle Grande, San Rafael.`,
    alternates: { canonical: `https://balconalvalle.com.ar/recorrido/${params.cabana}` },
  };
}

export default function RecorridoPage({ params }: { params: { cabana: string } }) {
  const r = RECORRIDOS[params.cabana];
  if (!r) notFound();
  return (
    <main className="bg-valle-cream text-valle-dark">
      <SecuenciaScroll carpeta={r.carpeta} cuadros={r.cuadros} titulo={r.titulo} />
      <Link
        href="/#cabanas"
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-valle-brown px-5 py-3 font-semibold text-white shadow-lg transition-colors hover:bg-valle-dark"
      >
        <ArrowLeft size={18} />
        Volver
      </Link>
    </main>
  );
}
