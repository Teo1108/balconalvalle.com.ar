'use client';

import { useEffect, useRef, useState } from 'react';
import NextImage from 'next/image';
import Link from 'next/link';
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';

/**
 * Secuencia de imágenes que avanza con el scroll: la sección queda fija y cada
 * tramo de scroll dibuja el cuadro siguiente en un canvas.
 * Los cuadros están en `${carpeta}/lg/001.webp` (1920px) y `${carpeta}/sm/` (960px, celular).
 */
export default function SecuenciaScroll({
  carpeta,
  cuadros,
  titulo,
}: {
  carpeta: string;
  cuadros: number;
  titulo: string;
}) {
  const seccionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagenes = useRef<HTMLImageElement[]>([]);
  const actual = useRef(0);
  const [cargadas, setCargadas] = useState(0);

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
    // "contain": la imagen entra entera en el canvas, sin recortes.
    const { width: W, height: H } = canvas;
    const escala = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    ctx.clearRect(0, 0, W, H);
    const w = img.naturalWidth * escala;
    const h = img.naturalHeight * escala;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  };

  // Precarga de todos los cuadros (tamaño según la pantalla).
  useEffect(() => {
    const tam = window.innerWidth < 768 ? 'sm' : 'lg';
    imagenes.current = Array.from({ length: cuadros }, (_, i) => {
      const img = new Image();
      img.src = `${carpeta}/${tam}/${String(i + 1).padStart(3, '0')}.webp`;
      img.onload = () => {
        setCargadas((n) => n + 1);
        if (i === actual.current || i === 0) dibujar(actual.current);
      };
      return img;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carpeta, cuadros]);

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
    window.addEventListener('resize', ajustar);
    return () => window.removeEventListener('resize', ajustar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const i = Math.min(cuadros - 1, Math.round(p * (cuadros - 1)));
    if (i !== actual.current) {
      actual.current = i;
      requestAnimationFrame(() => dibujar(i));
    }
  });

  return (
    // Alto de la sección = cuánto scroll dura la secuencia.
    <section ref={seccionRef} className="relative" style={{ height: `${Math.max(300, cuadros * 8)}vh` }}>
      <div className="sticky top-0 flex h-screen flex-col justify-center gap-4 overflow-hidden px-4 py-5 md:px-12">
        {/* Logo al medio; el título a la izquierda en la misma fila. */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center">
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

        {/* El recuadro tiene la misma proporción que los cuadros (16:9), así la
            imagen lo llena justo; se achica para entrar en el alto de la pantalla. */}
        <div
          className="self-center rounded-3xl bg-valle-sand p-2.5 shadow-[0_10px_30px_-12px_rgba(44,24,16,0.45)] md:p-3.5"
          style={{ width: 'min(100%, calc((100vh - 12.5rem) * 16 / 9))' }}
        >
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-valle-cream">
            <canvas ref={canvasRef} className="h-full w-full" />
            {cargadas < cuadros && (
              <p className="absolute bottom-3 right-4 font-mono text-xs text-valle-dark/70">
                Cargando {Math.round((cargadas / cuadros) * 100)}%
              </p>
            )}
          </div>
        </div>

        <div className="h-[2px] overflow-hidden rounded bg-valle-sand/60">
          <motion.div className="h-full bg-valle-brown" style={{ width: barra }} />
        </div>
      </div>
    </section>
  );
}
