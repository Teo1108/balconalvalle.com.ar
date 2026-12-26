import type { ElementType } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Users, Bed, Wifi, Flame, MessageCircle, Check, Construction, Play, Ruler, Waves } from 'lucide-react';
import { whatsappUrl } from '@/lib/config';

type Cabin = {
  name: string;
  image: string;
  video?: string;
  poster?: string;
  alt: string;
  capacity: number;
  beds: number;
  sofaBeds?: number;
  /** Detalle de camas, si hace falta más que la cantidad. */
  camas?: string;
  amenities: string[];
  underConstruction?: boolean;
  recorrido?: string;
  /** Página propia de la cabaña. */
  pagina?: string;
};

export const CABINS: Cabin[] = [
  {
    name: 'Cabaña 1',
    image:
      'https://res.cloudinary.com/davjgtfy0/image/upload/f_auto,q_auto/cabania1_ohy02m',
    video:
      'https://res.cloudinary.com/davjgtfy0/video/upload/q_auto/v1789336844/vcabania1.mp4',
    poster:
      'https://res.cloudinary.com/davjgtfy0/image/upload/f_auto,q_auto/v1790522232/cab1-principal.jpg',
    alt: 'Cabaña 1 en Valle Grande, San Rafael - vista exterior',
    recorrido: '/recorrido/cabana-1',
    pagina: '/cabana-1',
    capacity: 3,
    beds: 2,
    camas: '1 matrimonial + 1 individual',
    amenities: ['Wi-Fi', 'Aire frio/calor', 'Cocina equipada', 'Parrilla', 'Ropa de cama y toallas', 'Cochera', 'Terraza', 'Vista a la montaña'],
  },
  {
    name: 'Cabaña 2',
    image:
      'https://res.cloudinary.com/davjgtfy0/image/upload/f_auto,q_auto/cabania2_h2qmrf',
    video:
      'https://res.cloudinary.com/davjgtfy0/video/upload/q_auto/v1789441887/cabania2all_rppo6p.mp4',
    poster:
      'https://res.cloudinary.com/davjgtfy0/image/upload/f_auto,q_auto/v1790522482/Gemini_Generated_Image_tm0wp9tm0wp9tm0w_yw5pec.jpg',
    alt: 'Cabaña 2 en Valle Grande, San Rafael - vista exterior',
    recorrido: '/recorrido/cabana-2',
    pagina: '/cabana-2',
    capacity: 4,
    beds: 3,
    camas: '1 matrimonial + 2 individuales',
    amenities: ['Wi-Fi', 'Aire frio/calor', 'Cocina equipada', 'Parrilla', 'Ropa de cama y toallas', 'Cochera', 'Terraza', 'Vista a la montaña'],
  },
  {
    name: 'Cabaña 3',
    underConstruction: true,
    image:
      'https://res.cloudinary.com/davjgtfy0/image/upload/f_auto,q_auto/v1794878489/cabania3-exterior-mejorada.jpg',
    alt: 'Próxima cabaña en Valle Grande, San Rafael - vista exterior',
    capacity: 4,
    beds: 2,
    sofaBeds: 1,
    amenities: ['Wi-Fi', 'Estufa', 'Cocina completa', 'Vista al valle'],
  },
];

const AMENITY_ICONS: Record<string, ElementType> = {
  'Wi-Fi': Wifi,
  Chimenea: Flame,
  Estufa: Flame,
};

export default function CabinsSection() {
  return (
    <section id="cabanas" className="bg-valle-cream py-20 px-4">
      <div className="container mx-auto max-w-6xl">
        <h2 className="text-4xl font-bold text-valle-dark text-center mb-4">
          Nuestras Cabañas
        </h2>
        <p className="text-center text-valle-dark/70 mb-16">
          Cada cabaña es única. Elegí la que más se adapte a tu grupo.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {CABINS.map((cabin) => (
            <div
              key={cabin.name}
              className="rounded-2xl overflow-hidden shadow-lg border border-valle-sand/30 flex flex-col"
            >
              <div className="relative h-56">
                {cabin.video ? (
                  <video
                    src={cabin.video}
                    poster={cabin.poster}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="absolute inset-0 h-full w-full object-cover"
                    aria-label={cabin.alt}
                  />
                ) : (
                  <Image
                    src={cabin.image}
                    alt={cabin.alt}
                    fill
                    className="object-cover"
                  />
                )}
                {cabin.underConstruction && (
                  <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-sm font-semibold text-valle-dark shadow-md">
                    <Construction size={16} />
                    En construcción
                  </span>
                )}
              </div>
              <div className="p-6 flex flex-col flex-1 bg-valle-cream">
                <h3 className="text-2xl font-bold text-valle-dark mb-3">
                  {cabin.name}
                </h3>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mb-4 text-sm">
                  <span className="flex items-center gap-1 text-valle-dark/70">
                    <Users size={15} />
                    {cabin.capacity} personas
                  </span>
                  <span className="flex items-center gap-1 text-valle-dark/70">
                    <Bed size={15} />
                    {cabin.camas ?? `${cabin.beds} ${cabin.beds === 1 ? 'cama' : 'camas'}`}
                    {cabin.sofaBeds && !cabin.camas
                      ? ` + ${cabin.sofaBeds} ${cabin.sofaBeds === 1 ? 'sofá cama' : 'sofás cama'}`
                      : ''}
                  </span>
                </div>
                <ul className="space-y-1.5 mb-6 flex-1">
                  {cabin.amenities.map((amenity) => {
                    const Icon = AMENITY_ICONS[amenity] ?? Check;
                    return (
                      <li
                        key={amenity}
                        className="flex items-center gap-2 text-valle-dark/70 text-sm"
                      >
                        <Icon size={14} className="text-valle-brown shrink-0" />
                        {amenity}
                      </li>
                    );
                  })}
                </ul>
                {cabin.pagina && (
                  <Link
                    href={cabin.pagina}
                    className="mb-4 text-center font-semibold text-valle-brown underline underline-offset-4 hover:text-valle-dark"
                  >
                    Conocé la {cabin.name}
                  </Link>
                )}
                {cabin.recorrido && (
                  <Link
                    href={cabin.recorrido}
                    className="mb-3 flex items-center justify-center gap-2 rounded-xl border-2 border-valle-brown py-3 font-semibold text-valle-brown transition-colors hover:bg-valle-brown hover:text-white"
                  >
                    <Play size={18} />
                    Ver recorrido
                  </Link>
                )}
                <a
                  href={whatsappUrl(
                    `Hola, quiero consultar disponibilidad para ${cabin.name}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white font-semibold py-3 rounded-xl transition-colors"
                >
                  <MessageCircle size={18} />
                  Reservar por WhatsApp
                </a>
              </div>
            </div>
          ))}
        </div>

        {/* Pileta: tarjeta ancha debajo de las cabañas, compartida por todas. */}
        <div className="mt-8 grid overflow-hidden rounded-2xl border border-valle-sand/30 shadow-lg md:grid-cols-2">
          <div className="relative h-72 md:h-auto md:min-h-[26rem]">
            <Image
              src="/images/pileta.webp"
              alt="Pileta de Balcón al Valle en Valle Grande, San Rafael"
              fill
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="flex flex-col justify-center bg-valle-cream p-6 md:p-10">
            <h3 className="mb-4 text-2xl font-bold text-valle-dark">Pileta</h3>
            <ul className="space-y-2 text-valle-dark/70">
              <li className="flex items-center gap-2">
                <Ruler size={16} className="shrink-0 text-valle-brown" />
                3,5 × 6 metros
              </li>
              <li className="flex items-center gap-2">
                <Waves size={16} className="shrink-0 text-valle-brown" />
                Para los huéspedes de todas las cabañas
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
