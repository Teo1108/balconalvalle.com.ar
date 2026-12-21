'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const CLARITY_ID = 'zwa5q3sdv8';
const ANALYTICS_ID = 'G-T3F4S2VDQN';
const DOMINIO = 'balconalvalle.com.ar';

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };
type VentanaMedicion = Window & {
  clarity?: ClarityFn;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [desactivar: `ga-disable-${string}`]: boolean | undefined;
};

function cargarScript(src: string) {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function iniciarClarity(w: VentanaMedicion) {
  if (w.clarity) return;
  const cola: ClarityFn = (...args) => {
    (cola.q = cola.q || []).push(args);
  };
  w.clarity = cola;
  cargarScript(`https://www.clarity.ms/tag/${CLARITY_ID}`);
}

function iniciarAnalytics(w: VentanaMedicion) {
  if (w.gtag) return;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag() {
    // Google exige el objeto `arguments`: con un array común ignora el comando.
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag('js', new Date());
  w.gtag('config', ANALYTICS_ID, { allow_google_signals: false });
  cargarScript(`https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}`);
}

// Microsoft Clarity y Google Analytics: miden las visitas de las páginas públicas.
// No corren en /admin (datos de huéspedes) ni fuera del dominio real (local, previews).
export default function Medicion() {
  const pathname = usePathname();
  const esAdmin = pathname === '/admin' || pathname.startsWith('/admin/');

  useEffect(() => {
    const w = window as unknown as VentanaMedicion;
    const host = window.location.hostname;
    if (host !== DOMINIO && host !== `www.${DOMINIO}`) return;
    w[`ga-disable-${ANALYTICS_ID}`] = esAdmin;
    if (esAdmin) {
      w.clarity?.('stop');
      return;
    }

    iniciarClarity(w);
    iniciarAnalytics(w);

    // Cuenta los clics en cualquier enlace a WhatsApp.
    const alHacerClic = (e: MouseEvent) => {
      const enlace = (e.target as Element | null)?.closest?.('a[href*="wa.me/"]');
      if (!enlace) return;
      w.clarity?.('event', 'clic_whatsapp');
      w.gtag?.('event', 'clic_whatsapp');
    };
    document.addEventListener('click', alHacerClic, true);
    return () => document.removeEventListener('click', alHacerClic, true);
  }, [esAdmin]);

  return null;
}
