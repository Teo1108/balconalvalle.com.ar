import type { Metadata } from 'next';
import Link from 'next/link';
import { BedDouble, BedSingle, Car, Check, CookingPot, Flame, Mountain, PawPrint, Play, Snowflake, Sun, Users, Waves, Wifi } from 'lucide-react';
import Navbar from '@/components/layout/navbar';
import ConsultaCabana from '@/components/sections/consulta-cabana';
import FaqSection from '@/components/sections/faq-section';
import ScrollExpandMedia from '@/components/ui/scroll-expansion-hero';
import { SITE_CONFIG } from '@/lib/config';
import { PREGUNTAS, type PaginaCabana } from '@/lib/paginas-cabanas';

const BASE_URL = 'https://balconalvalle.com.ar';

const urlDe = (p: PaginaCabana) => `${BASE_URL}/${p.slug}`;
const tituloDe = (p: PaginaCabana) => `${p.cabana.name} en Valle Grande, San Rafael | Balcón al Valle`;

export function metadataCabana(p: PaginaCabana): Metadata {
  const titulo = tituloDe(p);
  const imagen = `${BASE_URL}${p.compartir}`;
  return {
    title: titulo,
    description: p.descripcion,
    alternates: { canonical: urlDe(p) },
    openGraph: {
      title: titulo,
      description: p.descripcion,
      url: urlDe(p),
      siteName: 'Balcón al Valle Grande',
      locale: 'es_AR',
      type: 'website',
      images: [{ url: imagen, width: 1200, height: 630, alt: p.frente.alt }],
    },
    twitter: { card: 'summary_large_image', title: titulo, description: p.descripcion, images: [imagen] },
  };
}

const textoCama = ({ tipo, cantidad }: PaginaCabana['camas'][number]) =>
  `${cantidad} ${cantidad === 1 ? 'cama' : 'camas'} ${tipo}${cantidad === 1 ? '' : 'es'}`;

function datosGoogle(p: PaginaCabana) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Accommodation',
        '@id': `${urlDe(p)}#cabana`,
        name: `${p.cabana.name} - Balcón al Valle Grande`,
        description: p.descripcion,
        url: urlDe(p),
        image: [p.frente, p.balcon].map((f) => `${BASE_URL}${f.src}`),
        containedInPlace: { '@id': `${BASE_URL}/#lodging` },
        occupancy: { '@type': 'QuantitativeValue', maxValue: p.cabana.capacity, unitCode: 'C62' },
        bed: p.camas.map((c) => ({
          '@type': 'BedDetails',
          typeOfBed: c.tipo === 'matrimonial' ? 'Cama matrimonial' : 'Cama individual',
          numberOfBeds: c.cantidad,
        })),
        petsAllowed: true,
        amenityFeature: p.cabana.amenities.map((name) => ({
          '@type': 'LocationFeatureSpecification',
          name: name.replace('frio', 'frío'),
          value: true,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Inicio', item: BASE_URL },
          { '@type': 'ListItem', position: 2, name: p.cabana.name, item: urlDe(p) },
        ],
      },
    ],
  };
}

const MENU = [
  { label: 'Qué incluye', href: '#incluye' },
  { label: 'Consultar', href: '#consultar' },
  { label: 'Preguntas', href: '#preguntas-frecuentes' },
  { label: 'El complejo', href: '/' },
];

const ICONOS: Record<string, typeof Check> = {
  'Wi-Fi': Wifi,
  'Aire frio/calor': Snowflake,
  'Cocina equipada': CookingPot,
  Parrilla: Flame,
  'Ropa de cama y toallas': BedDouble,
  Cochera: Car,
  Terraza: Sun,
  'Vista a la montaña': Mountain,
};

export default function PaginaDeCabana({ pagina: p }: { pagina: PaginaCabana }) {
  const incluye = [
    { icono: Users, texto: `Hasta ${p.cabana.capacity} personas` },
    ...p.camas.map((c) => ({ icono: c.tipo === 'matrimonial' ? BedDouble : BedSingle, texto: textoCama(c) })),
    ...p.cabana.amenities.map((a) => ({ icono: ICONOS[a] ?? Check, texto: a.replace('frio', 'frío') })),
    { icono: Waves, texto: 'Pileta de 3,5\u00a0×\u00a06\u00a0m' },
    { icono: PawPrint, texto: 'Mascotas bienvenidas' },
  ];
  const numero = p.cabana.name.replace('Cabaña ', '');

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(datosGoogle(p)) }} />
      <Navbar links={MENU} />
      {/* El espacio duro (\u00a0) mantiene juntos "Cabaña N" y "Valle Grande": el título se parte en dos renglones. */}
      <ScrollExpandMedia
        mediaType="image"
        mediaSrc={p.balcon.src}
        mediaAlt={p.balcon.alt}
        bgImageSrc={p.frente.src}
        bgAlt={p.frente.alt}
        bgEnteroEnCelular
        title={`Cabaña\u00a0${numero} Valle\u00a0Grande`}
        date="San Rafael, Mendoza"
        scrollToExpand="Scroll para descubrir"
        claro
      />

      <section id="incluye" className="bg-valle-cream px-4 py-20">
        <div className="container mx-auto max-w-4xl">
          <h2 className="mb-4 text-center text-4xl font-bold text-valle-dark">Qué incluye</h2>
          <p className="mb-12 text-center text-valle-dark/70">
            A 200 metros del Río Atuel y a 15 minutos de San Rafael.
          </p>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3">
            {incluye.map(({ icono: Icono, texto }) => (
              <li key={texto} className="flex items-center gap-3 text-valle-dark">
                <Icono size={20} className="shrink-0 text-valle-brown" />
                {texto}
              </li>
            ))}
          </ul>
          {p.cabana.recorrido && (
            <div className="mx-auto mt-12 max-w-xs">
              <Link
                href={p.cabana.recorrido}
                className="flex items-center justify-center gap-2 rounded-xl border-2 border-valle-brown py-3 font-semibold text-valle-brown transition-colors hover:bg-valle-brown hover:text-white"
              >
                <Play size={18} />
                Ver recorrido
              </Link>
            </div>
          )}
        </div>
      </section>

      <ConsultaCabana cabana={p.cabana.name} capacidad={p.cabana.capacity} />
      <FaqSection faqs={PREGUNTAS} />

      <footer className="bg-valle-brown px-4 py-12 text-center text-valle-sand">
        <Link href="/" className="text-lg font-semibold text-valle-cream underline underline-offset-4 hover:text-white">
          Conocé el complejo: pileta, fotos y ubicación
        </Link>
        <p className="mt-6 flex justify-center gap-6 text-sm">
          <a href={SITE_CONFIG.social.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-white">
            Instagram
          </a>
          <a href={SITE_CONFIG.social.facebook} target="_blank" rel="noopener noreferrer" className="hover:text-white">
            Facebook
          </a>
          <Link href="/privacidad" className="hover:text-white">
            Privacidad
          </Link>
        </p>
      </footer>
    </main>
  );
}
