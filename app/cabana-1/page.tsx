import type { Metadata } from 'next';
import Link from 'next/link';
import { BedDouble, BedSingle, Car, Check, CookingPot, Flame, Mountain, PawPrint, Play, Snowflake, Sun, Users, Waves, Wifi } from 'lucide-react';
import Navbar from '@/components/layout/navbar';
import ConsultaCabana from '@/components/sections/consulta-cabana';
import FaqSection from '@/components/sections/faq-section';
import ScrollExpandMedia from '@/components/ui/scroll-expansion-hero';
import { BALCON, CABANA_1, FRENTE, PREGUNTAS } from '@/lib/cabana-1';
import { SITE_CONFIG } from '@/lib/config';

const BASE_URL = 'https://balconalvalle.com.ar';
const URL_PAGINA = `${BASE_URL}/cabana-1`;
const IMAGEN = `${BASE_URL}/images/cabania1/fotos/compartir.jpg`;
const TITULO = 'Cabaña 1 en Valle Grande, San Rafael | Balcón al Valle';
const DESCRIPCION =
  'Cabaña para 3 personas en Valle Grande, San Rafael: terraza con vista a la montaña, parrilla, piscina y el Río Atuel a 200 m. Consultá por WhatsApp.';

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRIPCION,
  alternates: { canonical: URL_PAGINA },
  openGraph: {
    title: TITULO,
    description: DESCRIPCION,
    url: URL_PAGINA,
    siteName: 'Balcón al Valle Grande',
    locale: 'es_AR',
    type: 'website',
    images: [{ url: IMAGEN, width: 1200, height: 630, alt: FRENTE.alt }],
  },
  twitter: { card: 'summary_large_image', title: TITULO, description: DESCRIPCION, images: [IMAGEN] },
};

const DATOS_GOOGLE = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Accommodation',
      '@id': `${URL_PAGINA}#cabana`,
      name: 'Cabaña 1 - Balcón al Valle Grande',
      description: DESCRIPCION,
      url: URL_PAGINA,
      image: [FRENTE, BALCON].map((f) => `${BASE_URL}${f.src}`),
      containedInPlace: { '@id': `${BASE_URL}/#lodging` },
      occupancy: { '@type': 'QuantitativeValue', maxValue: CABANA_1.capacity, unitCode: 'C62' },
      bed: [
        { '@type': 'BedDetails', typeOfBed: 'Cama matrimonial', numberOfBeds: 1 },
        { '@type': 'BedDetails', typeOfBed: 'Cama individual', numberOfBeds: 1 },
      ],
      petsAllowed: true,
      amenityFeature: CABANA_1.amenities.map((name) => ({
        '@type': 'LocationFeatureSpecification',
        name: name.replace('frio', 'frío'),
        value: true,
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: BASE_URL },
        { '@type': 'ListItem', position: 2, name: 'Cabaña 1', item: URL_PAGINA },
      ],
    },
  ],
};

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

const INCLUYE = [
  { icono: Users, texto: `Hasta ${CABANA_1.capacity} personas` },
  { icono: BedDouble, texto: '1 cama matrimonial' },
  { icono: BedSingle, texto: '1 cama individual' },
  ...CABANA_1.amenities.map((a) => ({ icono: ICONOS[a] ?? Check, texto: a.replace('frio', 'frío') })),
  { icono: Waves, texto: 'Pileta de 3,5\u00a0×\u00a06\u00a0m' },
  { icono: PawPrint, texto: 'Mascotas bienvenidas' },
];

export default function Cabana1Page() {
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATOS_GOOGLE) }} />
      <Navbar links={MENU} />
      {/* El espacio duro (\u00a0) mantiene juntos "Cabaña 1" y "Valle Grande": el título se parte en dos renglones. */}
      <ScrollExpandMedia
        mediaType="image"
        mediaSrc={BALCON.src}
        mediaAlt={BALCON.alt}
        bgImageSrc={FRENTE.src}
        bgAlt={FRENTE.alt}
        bgEnteroEnCelular
        title={'Cabaña\u00a01 Valle\u00a0Grande'}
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
            {INCLUYE.map(({ icono: Icono, texto }) => (
              <li key={texto} className="flex items-center gap-3 text-valle-dark">
                <Icono size={20} className="shrink-0 text-valle-brown" />
                {texto}
              </li>
            ))}
          </ul>
          <div className="mx-auto mt-12 max-w-xs">
            <Link
              href="/recorrido/cabana-1"
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-valle-brown py-3 font-semibold text-valle-brown transition-colors hover:bg-valle-brown hover:text-white"
            >
              <Play size={18} />
              Ver recorrido
            </Link>
          </div>
        </div>
      </section>

      <ConsultaCabana cabana={CABANA_1.name} capacidad={CABANA_1.capacity} />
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
