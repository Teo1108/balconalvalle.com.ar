'use client';

import { useEffect, useRef, useState } from 'react';
import NextImage from 'next/image';
import Link from 'next/link';
import { Cormorant_Garamond } from 'next/font/google';
import { motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from 'framer-motion';

const cormorant = Cormorant_Garamond({ subsets: ['latin'], weight: ['400', '500'], style: ['normal', 'italic'] });

/** Un sector del recorrido: arranca en el cuadro `desde` (contando desde 1). */
export type Sector = { nombre: string; desde: number };

/**
 * Secuencia de imágenes que avanza con el scroll: la sección queda fija y cada
 * tramo de scroll dibuja el cuadro siguiente en un canvas.
 * Los cuadros están en `${carpeta}/lg/001.webp` (1920px) y `${carpeta}/sm/` (960px, celular).
 * Con `partes` se encadenan varias carpetas en un solo recorrido.
 */
export default function SecuenciaScroll({
  partes,
  titulo,
  proporcion = 16 / 9,
  encabezado = true,
  sectores,
}: {
  /** Carpetas que se ven una detrás de la otra, con su cantidad de cuadros. */
  partes: { carpeta: string; cuadros: number }[];
  titulo: string;
  /** Ancho / alto de los cuadros: 16/9 horizontal, 9/16 vertical (celular). */
  proporcion?: number;
  /** Fila con título y logo arriba del recuadro. Sin ella, el recuadro usa ese alto. */
  encabezado?: boolean;
  /** Barra de abajo con el nombre del sector donde está parado el scroll. */
  sectores?: Sector[];
}) {
  const seccionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagenes = useRef<HTMLImageElement[]>([]);
  const actual = useRef(0);
  const [cargadas, setCargadas] = useState(0);
  const urls = partes.flatMap((p) =>
    Array.from({ length: p.cuadros }, (_, i) => `${p.carpeta}/TAM/${String(i + 1).padStart(3, '0')}.webp`),
  );
  const cuadros = urls.length;
  const [sectorActual, setSectorActual] = useState(0);

  // Tramo de scroll (0 a 1) que ocupa cada sector.
  const tramos = (sectores ?? []).map((s, k, arr) => ({
    nombre: s.nombre,
    desde: (s.desde - 1) / (cuadros - 1),
    hasta: k + 1 < arr.length ? (arr[k + 1].desde - 1) / (cuadros - 1) : 1,
  }));

  const irA = (p: number) => {
    const sec = seccionRef.current;
    if (!sec) return;
    const top = sec.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + p * (sec.offsetHeight - window.innerHeight) + 2, behavior: 'smooth' });
  };

  const { scrollYProgress } = useScroll({ target: seccionRef, offset: ['start start', 'end end'] });
  const barra = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  const dibujar = (i: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    // Si el cuadro todavía no cargó, usa el cargado más cercano.
    let img: HTMLImageElement | undefined;
    for (let d = 0; d < cuadros && !img; d++) {
      for (const j of [i - d, i + d]) {
        const c = imagenes.current[j];
        if (!img && c?.complete && c.naturalWidth) img = c;
      }
    }
    if (!img) return;
    // "cover": la imagen llena el canvas; si la proporción difiere un poco, recorta los bordes.
    const { width: W, height: H } = canvas;
    const escala = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    ctx.clearRect(0, 0, W, H);
    const w = img.naturalWidth * escala;
    const h = img.naturalHeight * escala;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  };

  // Precarga de todos los cuadros (tamaño según la pantalla).
  useEffect(() => {
    const tam = window.innerWidth < 768 ? 'sm' : 'lg';
    imagenes.current = urls.map((url, i) => {
      const img = new Image();
      img.src = url.replace('/TAM/', `/${tam}/`);
      img.onload = () => {
        setCargadas((n) => n + 1);
        if (i === actual.current || i === 0) dibujar(actual.current);
      };
      return img;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urls.join()]);

  // El canvas toma el tamaño real de su caja (nítido en pantallas retina).
  useEffect(() => {
    const ajustar = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      dibujar(actual.current);
    };
    ajustar();
    // Observa la caja y no la ventana: cambia al girar y al ocultarse las barras del navegador.
    const obs = new ResizeObserver(ajustar);
    if (canvasRef.current) obs.observe(canvasRef.current);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const i = Math.min(cuadros - 1, Math.round(p * (cuadros - 1)));
    if (i !== actual.current) {
      actual.current = i;
      requestAnimationFrame(() => dibujar(i));
    }
    if (tramos.length) {
      let k = 0;
      while (k + 1 < tramos.length && p >= tramos[k + 1].desde) k++;
      if (k !== sectorActual) setSectorActual(k);
    }
  });

  return (
    // Alto de la sección = cuánto scroll dura la secuencia.
    <section ref={seccionRef} className="relative" style={{ height: `${Math.min(2100, Math.max(300, cuadros * 8))}vh` }}>
      <div className="sticky top-0 flex h-screen flex-col justify-center gap-4 overflow-hidden px-4 py-5 md:px-12 acostado:h-[100dvh] acostado:p-0">
        {/* Logo al medio; el título a la izquierda en la misma fila. */}
        {encabezado && (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center acostado:hidden">
          <h2 className="text-xl font-semibold tracking-tight text-valle-dark md:text-3xl">{titulo}</h2>
          <Link href="/" aria-label="Volver al inicio">
          <NextImage
            src="/images/BalconAlVallewb.jpg"
            alt="Balcón al Valle"
            width={138}
            height={91}
            priority
            // multiply: el fondo blanco del logo se funde con el crema.
            className="h-12 w-auto mix-blend-multiply md:h-16"
          />
          </Link>
          <span />
        </div>
        )}

        {/* El recuadro tiene la misma proporción que los cuadros, así la imagen
            lo llena justo; se achica para entrar en el alto de la pantalla. */}
        <div
          // --reserva: alto que se aparta para encabezado y barra.
          // Celular acostado: sin marco, la foto cubre toda la pantalla y la barra va
          // encima. No usa svh: con las barras del navegador queda muy por debajo del alto real.
          className="self-center rounded-3xl bg-valle-sand p-2.5 shadow-[0_10px_30px_-12px_rgba(44,24,16,0.45)] md:p-3.5 acostado:absolute acostado:inset-0 acostado:!w-full acostado:self-stretch acostado:rounded-none acostado:p-0 acostado:shadow-none"
          style={{
            ['--reserva' as string]: `${(encabezado ? 10.5 : 6) + (tramos.length ? 5 : 0)}rem`,
            width: `min(100%, calc((100svh - var(--reserva)) * ${proporcion}))`,
          }}
        >
          <div className="relative overflow-hidden rounded-2xl bg-valle-cream acostado:h-full acostado:!aspect-auto acostado:rounded-none" style={{ aspectRatio: proporcion }}>
            <canvas ref={canvasRef} className="h-full w-full" />
            {cargadas < cuadros && (
              <p className="absolute bottom-3 right-4 font-mono text-xs text-valle-dark/70 acostado:bottom-auto acostado:left-4 acostado:right-auto acostado:top-3 acostado:text-white acostado:[text-shadow:0_1px_3px_#000]">
                Cargando {Math.round((cargadas / cuadros) * 100)}%
              </p>
            )}
          </div>
        </div>

        {tramos.length ? (
          <nav aria-label="Sectores del recorrido" className={`${cormorant.className} mx-auto w-full max-w-5xl acostado:absolute acostado:inset-x-0 acostado:bottom-0 acostado:max-w-none acostado:bg-gradient-to-t acostado:from-black/65 acostado:to-transparent acostado:px-5 acostado:pb-3 acostado:pt-8`}>
            {/* Nombre del sector actual, grande y en cursiva. Sin animación de salida: al saltar
                varios sectores seguidos AnimatePresence dejaba trabado un nombre viejo. */}
            <div className="relative h-9 text-center md:h-10 acostado:h-6">
              <motion.p
                key={sectorActual}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="text-2xl italic text-valle-dark md:text-3xl acostado:text-xl acostado:leading-6 acostado:text-white"
              >
                {tramos[sectorActual].nombre}
              </motion.p>
            </div>
            <div className="mt-1 flex gap-2">
              {tramos.map((t, k) => (
                <TramoBarra
                  key={t.nombre}
                  progreso={scrollYProgress}
                  desde={t.desde}
                  hasta={t.hasta}
                  nombre={t.nombre}
                  activo={k === sectorActual}
                  onClick={() => irA(t.desde)}
                />
              ))}
            </div>
          </nav>
        ) : (
          <div className="h-[2px] overflow-hidden rounded bg-valle-sand/60 acostado:absolute acostado:inset-x-5 acostado:bottom-3 acostado:h-[3px] acostado:bg-white/40">
            <motion.div className="h-full bg-valle-brown acostado:bg-white" style={{ width: barra }} />
          </div>
        )}
      </div>
    </section>
  );
}

/** Un tramo de la barra: línea que se llena mientras se recorre el sector, con su nombre abajo. */
function TramoBarra({
  progreso,
  desde,
  hasta,
  nombre,
  activo,
  onClick,
}: {
  progreso: MotionValue<number>;
  desde: number;
  hasta: number;
  nombre: string;
  activo: boolean;
  onClick: () => void;
}) {
  const ancho = useTransform(progreso, [desde, hasta], ['0%', '100%']);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={activo ? 'step' : undefined}
      className="group flex flex-1 flex-col gap-1.5 text-left"
      style={{ flexGrow: hasta - desde }}
    >
      <span className="block h-[2px] w-full overflow-hidden rounded bg-valle-sand/60 acostado:h-[3px] acostado:bg-white/40">
        <motion.span className="block h-full bg-valle-brown acostado:bg-white" style={{ width: ancho }} />
      </span>
      <span
        className={`hidden truncate text-[13px] uppercase tracking-[0.18em] transition-colors md:block acostado:hidden ${
          activo ? 'font-medium text-valle-brown' : 'text-valle-dark/45 group-hover:text-valle-dark/80'
        }`}
      >
        {nombre}
      </span>
    </button>
  );
}
