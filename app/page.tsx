import Navbar from '@/components/layout/navbar';
import HeroSection from '@/components/sections/hero-section';
import AboutSection from '@/components/sections/about-section';
import CabinsSection from '@/components/sections/cabins-section';
import GallerySection from '@/components/sections/gallery-section';
import LocationSection from '@/components/sections/location-section';
import FaqSection from '@/components/sections/faq-section';
import ContactSection from '@/components/sections/contact-section';
import VapiWidget from '@/components/ui/vapi-widget';
import { ofertasPublicas } from '@/lib/ofertas-datos';

// Los datos estructurados (LodgingBusiness, WebSite, Organization) se
// insertan en el <head> desde app/layout.tsx — ver lib/structured-data.ts.

// Aunque falle la lectura de ofertas, la portada se vuelve a armar cada 5 minutos.
export const revalidate = 300;

export default async function Home() {
  const ofertas = await ofertasPublicas();
  return (
    <main>
      <Navbar />
      <HeroSection />
      <AboutSection />
      <CabinsSection ofertas={ofertas} />
      <GallerySection />
      <LocationSection />
      <FaqSection />
      <ContactSection />
      <VapiWidget />
    </main>
  );
}
