import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import SecuenciaScroll, { type Sector } from '@/components/secuencia-scroll';

type Tramo = {
  titulo: string;
  /** Carpetas encadenadas en un mismo recuadro; cada una con `lg/` y `sm/`. */
  partes: { carpeta: string; cuadros: number }[];
  proporcion?: number;
  encabezado?: boolean;
  /** `desde` cuenta cuadros sobre todas las partes juntas. */
  sectores?: Sector[];
};

// Cada cabaña con recorrido, en tramos que se ven uno debajo del otro.
const RECORRIDOS: Record<string, { titulo: string; tramos: Tramo[] }> = {
  'cabana-1': {
    titulo: 'Cabaña 1',
    tramos: [
      {
        // Exterior (51), vuelta al frente (11: un cuadro del video + cuadros 1-10 del exterior) y llegada a la puerta (57).
        titulo: 'Cabaña 1',
        partes: [
          { carpeta: '/images/cabania1/secuencia', cuadros: 51 },
          { carpeta: '/images/cabania1/puente', cuadros: 11 },
          { carpeta: '/images/cabania1/entrada', cuadros: 57 },
        ],
        proporcion: 832 / 480,
        sectores: [
          { nombre: 'Recorrido exterior', desde: 1 },
          { nombre: 'Puerta de entrada', desde: 63 },
        ],
      },
    ],
  },
  'cabana-2': {
    titulo: 'Cabaña 2',
    tramos: [
      {
        // Exterior (54), interior (6 videos de 53), habitación (videos de 41, 41, 53 y 53) y baño (53 + 41 de un segundo video, cortado antes de que cambie la luz).
        titulo: 'Cabaña 2',
        partes: [
          { carpeta: '/images/cabania2/secuencia', cuadros: 54 },
          { carpeta: '/images/cabania2/interior3', cuadros: 318 },
          { carpeta: '/images/cabania2/habitacion', cuadros: 188 },
          { carpeta: '/images/cabania2/bano', cuadros: 94 },
        ],
        proporcion: 832 / 480,
        sectores: [
          { nombre: 'Recorrido exterior', desde: 1 },
          { nombre: 'Puerta de entrada', desde: 55 },
          { nombre: 'Living comedor', desde: 108 },
          { nombre: 'Cocina', desde: 161 },
          { nombre: 'Comedor', desde: 214 },
          { nombre: 'Cama rebatible', desde: 267 },
          { nombre: 'Sofá', desde: 320 },
          { nombre: 'Habitación', desde: 414 },
          { nombre: 'Baño', desde: 630 },
        ],
      },
    ],
  },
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
      {r.tramos.map((t) => (
        <SecuenciaScroll key={t.titulo} {...t} />
      ))}
      <Link
        href="/#cabanas"
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-valle-brown px-5 py-3 font-semibold text-white shadow-lg transition-colors hover:bg-valle-dark acostado:bottom-auto acostado:right-3 acostado:top-3 acostado:px-3 acostado:py-1.5 acostado:text-sm"
      >
        <ArrowLeft size={18} />
        Volver
      </Link>
    </main>
  );
}
