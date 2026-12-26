// Datos de las páginas propias de cada cabaña (/cabana-1, /cabana-2): los usan
// la pantalla y los datos para Google.
import { CABINS } from '@/components/sections/cabins-section';

type Foto = { src: string; alt: string };

export type PaginaCabana = {
  slug: string;
  cabana: (typeof CABINS)[number];
  frente: Foto;
  balcon: Foto;
  /** Imagen de 1200 × 630 que se ve al compartir el link. */
  compartir: string;
  descripcion: string;
  camas: { tipo: 'matrimonial' | 'individual'; cantidad: number }[];
};

export const PREGUNTAS = [
  {
    question: '¿Dónde queda?',
    answer:
      'En Valle Grande, dentro del Cañón del Atuel, a 15 minutos del centro de San Rafael, Mendoza, y a 200 metros del Río Atuel, con acceso privado desde el loteo. Compartimos la ubicación exacta al confirmar la reserva.',
  },
  {
    question: '¿Cuánto cuesta la noche?',
    answer:
      'El precio depende de las fechas: elegilas en «Calculá el precio» y ves el total al instante. La disponibilidad te la confirmamos por WhatsApp. Podés pagar con Mercado Pago, transferencia o efectivo, en pesos o dólares.',
  },
  {
    question: '¿Aceptan mascotas?',
    answer: 'Sí, las mascotas son bienvenidas.',
  },
  {
    question: '¿Cuál es el horario de check-in y check-out?',
    answer:
      'El check-in es a partir de las 13:00 y el check-out hasta las 10:00. Si lo avisás con anticipación, podemos ser flexibles: lo coordinamos por WhatsApp.',
  },
];

export const CABANA_1: PaginaCabana = {
  slug: 'cabana-1',
  cabana: CABINS[0],
  frente: {
    src: '/images/cabania1/secuencia/lg/001.webp',
    alt: 'Frente de la Cabaña 1 con su terraza, en Valle Grande, San Rafael',
  },
  balcon: {
    src: '/images/cabania1/fotos/terraza-vino.webp',
    alt: 'Picada y vino en la terraza de la Cabaña 1, con vista a las montañas de Valle Grande',
  },
  compartir: '/images/cabania1/fotos/compartir.jpg',
  descripcion:
    'Cabaña para 3 personas en Valle Grande, San Rafael: terraza con vista a la montaña, parrilla, piscina y el Río Atuel a 200 m. Consultá por WhatsApp.',
  camas: [
    { tipo: 'matrimonial', cantidad: 1 },
    { tipo: 'individual', cantidad: 1 },
  ],
};

export const CABANA_2: PaginaCabana = {
  slug: 'cabana-2',
  cabana: CABINS[1],
  frente: {
    src: '/images/cabania2/fotos/frente.webp',
    alt: 'Frente de la Cabaña 2 con la terraza arriba de la cochera, en Valle Grande, San Rafael',
  },
  balcon: {
    src: '/images/cabania2/fotos/terraza-vino.webp',
    alt: 'Vino y picada en la terraza de la Cabaña 2, con vista a los cerros del Cañón del Atuel',
  },
  compartir: '/images/cabania2/fotos/compartir.jpg',
  descripcion:
    'Cabaña para 4 personas en Valle Grande, San Rafael: terraza con vista a la montaña, parrilla, piscina y el Río Atuel a 200 m. Consultá por WhatsApp.',
  camas: [
    { tipo: 'matrimonial', cantidad: 1 },
    { tipo: 'individual', cantidad: 2 },
  ],
};
