'use client';

// Gráficos del "Resumen moderno": tarjetas con números que suben, medidor de
// ocupación, el año mes a mes, mapa de calor y dona de origen.
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import type { DatosModernos } from '@/lib/facturacion/resumen-moderno';

const C = { crema: '#FAF6F0', arena: '#D4B896', marron: '#7A2B1E', oscuro: '#2C1810', verde: '#3f7d58', cobre: '#B5835A' };
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;
const pesosCorto = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })}M` : `$${Math.round(n / 1000)}k`;

const tarjeta = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-valle-sand/40';
const titulo = 'text-sm font-medium text-valle-dark/70';

function Numero({ valor, formato = (n: number) => Math.round(n).toLocaleString('es-AR') }: { valor: number; formato?: (n: number) => string }) {
  const mv = useMotionValue(0);
  const texto = useTransform(mv, formato);
  useEffect(() => {
    const control = animate(mv, valor, { duration: 1.2, ease: 'easeOut' });
    return control.stop;
  }, [mv, valor]);
  return <motion.span>{texto}</motion.span>;
}

function Spark({ datos }: { datos: number[] }) {
  if (datos.length < 2) return <div className="h-10" />;
  const max = Math.max(...datos, 1);
  const pts = datos.map((v, i) => `${(i / (datos.length - 1)) * 100},${28 - (v / max) * 26}`);
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="mt-2 h-10 w-full">
      <motion.path
        d={`M${pts.join(' L')}`}
        fill="none"
        stroke={C.marron}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.2, ease: 'easeOut' }}
      />
    </svg>
  );
}

function Anillo({ pct }: { pct: number }) {
  return (
    <svg viewBox="0 0 40 40" className="h-14 w-14 -rotate-90">
      <circle cx={20} cy={20} r={16} fill="none" stroke={C.crema} strokeWidth={5} />
      <motion.circle
        cx={20}
        cy={20}
        r={16}
        fill="none"
        stroke={C.verde}
        strokeWidth={5}
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: Math.min(1, pct / 100) }}
        transition={{ duration: 1.2, ease: 'easeOut' }}
      />
    </svg>
  );
}

function MiniBarras({ datos, etiquetas }: { datos: number[]; etiquetas: string[] }) {
  const max = Math.max(...datos, 1);
  return (
    <div className="mt-2 flex h-12 items-end gap-2">
      {datos.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${etiquetas[i]}: ${pesos(v)}`}>
          <motion.div
            className="w-full rounded-t-md"
            style={{ background: i === datos.length - 1 ? C.marron : C.arena }}
            initial={{ height: 0 }}
            animate={{ height: `${Math.max(4, (v / max) * 32)}px` }}
            transition={{ duration: 0.8, delay: i * 0.1 }}
          />
          <span className="text-[10px] text-valle-dark/60">{etiquetas[i]}</span>
        </div>
      ))}
    </div>
  );
}

// Medio círculo de 0 a 100 con aguja.
function Medidor({ pct, cabanas }: { pct: number; cabanas: Array<{ nombre: string; pct: number }> }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div className={tarjeta}>
      <p className={titulo}>Medidor de ocupación</p>
      <svg viewBox="0 0 120 72" className="mx-auto mt-2 w-full max-w-xs">
        <path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke={C.crema} strokeWidth={10} strokeLinecap="round" />
        <motion.path
          d="M10 62 A50 50 0 0 1 110 62"
          fill="none"
          stroke={C.marron}
          strokeWidth={10}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: v / 100 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        />
        {[0, 25, 50, 75, 100].map((t) => {
          const a = Math.PI * (1 - t / 100);
          return (
            <text key={t} x={60 + 40 * Math.cos(a)} y={64 - 40 * Math.sin(a)} fontSize={5} textAnchor="middle" fill={C.oscuro} opacity={0.5}>
              {t}
            </text>
          );
        })}
        <motion.g
          style={{ originX: '60px', originY: '62px' }}
          initial={{ rotate: -90 }}
          animate={{ rotate: -90 + (180 * v) / 100 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        >
          <line x1={60} y1={62} x2={60} y2={22} stroke={C.oscuro} strokeWidth={2} strokeLinecap="round" />
        </motion.g>
        <circle cx={60} cy={62} r={4} fill={C.oscuro} />
      </svg>
      <p className="-mt-1 text-center text-3xl font-bold text-valle-dark">
        <Numero valor={v} />%
      </p>
      <div className="mt-2 flex justify-center gap-4 text-xs text-valle-dark/70">
        {cabanas.map((c) => (
          <span key={c.nombre}>
            {c.nombre}: <b className="text-valle-dark">{c.pct}%</b>
          </span>
        ))}
      </div>
    </div>
  );
}

// Barras de los 12 meses con lupa que sigue al mouse, promedio y meses futuros rayados.
function BarrasAnio({ d, mes }: { d: DatosModernos; mes: number }) {
  const [anterior, setAnterior] = useState(false);
  const [lupa, setLupa] = useState<number | null>(null);
  const datos = anterior ? d.facturadoAnterior : d.facturado;
  const futuro = anterior ? d.futuroDesdeAnterior : d.futuroDesde;
  const anio = anterior ? d.anio - 1 : d.anio;
  const max = Math.max(...datos, 1);
  const conDatos = datos.filter((v) => v > 0);
  const promedio = conDatos.length ? conDatos.reduce((s, v) => s + v, 0) / conDatos.length : 0;
  const W = 600;
  const H = 200;
  const ancho = W / 12;
  const alto = (v: number) => (v / max) * (H - 30);
  const total = datos.reduce((s, v) => s + v, 0);

  return (
    <div className={`${tarjeta} md:col-span-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className={titulo}>Facturado {anio}, mes a mes</p>
          <p className="text-2xl font-bold text-valle-dark">{pesos(total)}</p>
        </div>
        <div className="flex rounded-full bg-valle-cream p-1 text-xs font-semibold">
          {[false, true].map((a) => (
            <button
              key={String(a)}
              type="button"
              onClick={() => setAnterior(a)}
              className="relative rounded-full px-3 py-1 text-valle-dark"
            >
              {anterior === a && (
                <motion.span layoutId="toggle-anio" className="absolute inset-0 rounded-full bg-white shadow-sm" />
              )}
              <span className="relative">{a ? d.anio - 1 : d.anio}</span>
            </button>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H + 18}`} className="mt-3 w-full" onMouseLeave={() => setLupa(null)}>
        <defs>
          <pattern id="rayas" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={6} height={6} fill={C.crema} />
            <line x1={0} y1={0} x2={0} y2={6} stroke={C.arena} strokeWidth={3} />
          </pattern>
        </defs>
        <motion.rect
          y={0}
          width={ancho - 4}
          height={H}
          rx={10}
          fill={C.crema}
          initial={false}
          animate={{ x: (lupa ?? mes) * ancho + 2, opacity: lupa === null ? 0 : 1 }}
          transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
        />
        {datos.map((v, i) => {
          const h = alto(v);
          const esFuturo = i >= futuro;
          const elegido = !anterior && i === mes;
          const relleno = esFuturo ? 'url(#rayas)' : elegido ? C.marron : lupa === i ? C.cobre : C.arena;
          return (
            <g key={`${anio}-${i}`} onMouseEnter={() => setLupa(i)}>
              <rect x={i * ancho} y={0} width={ancho} height={H + 18} fill="transparent" />
              <motion.rect
                x={i * ancho + ancho * 0.2}
                width={ancho * 0.6}
                rx={6}
                fill={relleno}
                stroke={esFuturo ? C.arena : 'none'}
                initial={{ y: H, height: 0 }}
                animate={{ y: H - h, height: h }}
                transition={{ duration: 0.7, delay: i * 0.04, ease: 'easeOut' }}
              />
              <text x={i * ancho + ancho / 2} y={H + 14} fontSize={11} textAnchor="middle" fill={C.oscuro} opacity={elegido ? 1 : 0.6} fontWeight={elegido ? 700 : 400}>
                {MESES[i]}
              </text>
            </g>
          );
        })}
        {promedio > 0 && (
          <g pointerEvents="none">
            <line x1={0} x2={W} y1={H - alto(promedio)} y2={H - alto(promedio)} stroke={C.verde} strokeDasharray="6 5" strokeWidth={1.5} />
            <text x={W - 4} y={H - alto(promedio) - 5} fontSize={10} textAnchor="end" fill={C.verde}>
              Promedio {pesosCorto(promedio)}
            </text>
          </g>
        )}
        {lupa !== null && (
          <g pointerEvents="none">
            <rect
              x={Math.min(W - 120, Math.max(0, lupa * ancho + ancho / 2 - 60))}
              y={Math.max(0, H - alto(datos[lupa]) - 40)}
              width={120}
              height={30}
              rx={8}
              fill={C.oscuro}
            />
            <text
              x={Math.min(W - 60, Math.max(60, lupa * ancho + ancho / 2))}
              y={Math.max(0, H - alto(datos[lupa]) - 40) + 19}
              fontSize={12}
              textAnchor="middle"
              fill={C.crema}
              fontWeight={600}
            >
              {MESES[lupa]}: {pesos(datos[lupa])}
              {lupa >= futuro ? ' aprox.' : ''}
            </text>
          </g>
        )}
      </svg>
      <p className="mt-1 text-xs text-valle-dark/60">Rayado: meses que todavía no pasaron (aprox., el huésped puede cancelar).</p>
    </div>
  );
}

// Noches ocupadas (todas las cabañas) por mes y día de la semana.
function Calor({ d, mes }: { d: DatosModernos; mes: number }) {
  const max = Math.max(1, ...d.calor.flat());
  return (
    <div className={tarjeta}>
      <p className={titulo}>Noches ocupadas {d.anio} por día</p>
      <div className="mt-3 grid grid-cols-[2rem_repeat(7,1fr)] gap-1 text-[10px]">
        <span />
        {DIAS.map((x, i) => (
          <span key={i} className="text-center font-semibold text-valle-dark/50">{x}</span>
        ))}
        {d.calor.map((fila, m) => (
          <div key={m} className="contents">
            <span className={`self-center ${m === mes ? 'font-bold text-valle-brown' : 'text-valle-dark/60'}`}>{MESES[m]}</span>
            {fila.map((v, i) => (
              <motion.span
                key={i}
                title={`${MESES[m]}, ${['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'][i]}: ${v} noches`}
                className={`h-4 rounded ${m === mes ? 'ring-1 ring-valle-brown' : ''}`}
                style={{ background: v ? `rgba(122,43,30,${0.15 + 0.85 * (v / max)})` : C.crema }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: (m * 7 + i) * 0.006 }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[10px] text-valle-dark/60">
        Menos
        {[0.15, 0.4, 0.65, 1].map((o) => (
          <span key={o} className="h-3 w-3 rounded" style={{ background: `rgba(122,43,30,${o})` }} />
        ))}
        Más
      </div>
    </div>
  );
}

function DonaOrigen({ origen }: { origen: DatosModernos['origen'] }) {
  const colores = [C.marron, C.arena, C.verde, C.oscuro, C.cobre];
  const total = origen.reduce((s, o) => s + o.noches, 0);
  const R = 40;
  const circ = 2 * Math.PI * R;
  let acumulado = 0;
  return (
    <div className={tarjeta}>
      <p className={titulo}>Origen de las noches del mes</p>
      {total === 0 ? (
        <p className="mt-6 text-sm text-valle-dark/60">No hay noches reservadas este mes.</p>
      ) : (
        <div className="mt-3 flex items-center gap-5">
          <div className="relative h-32 w-32 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx={50} cy={50} r={R} fill="none" stroke={C.crema} strokeWidth={14} />
              {origen.map((o, i) => {
                const largo = (o.noches / total) * circ;
                const inicio = acumulado;
                acumulado += largo;
                return (
                  <motion.circle
                    key={o.canal}
                    cx={50}
                    cy={50}
                    r={R}
                    fill="none"
                    stroke={colores[i % colores.length]}
                    strokeWidth={14}
                    strokeDashoffset={-inicio}
                    initial={{ strokeDasharray: `0 ${circ}` }}
                    animate={{ strokeDasharray: `${largo} ${circ - largo}` }}
                    transition={{ duration: 0.8, delay: i * 0.15 }}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-valle-dark">{total}</span>
              <span className="text-[10px] text-valle-dark/60">noches</span>
            </div>
          </div>
          <ul className="space-y-1.5 text-sm">
            {origen.map((o, i) => (
              <li key={o.canal} className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: colores[i % colores.length] }} />
                <span className="text-valle-dark">{o.canal}</span>
                <span className="text-valle-dark/60">{Math.round((o.noches / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function GraficosModernos({
  d,
  mes,
  totalMes,
  realizado,
  aprox,
  variacion,
  mismosDias,
  hayGastos,
  porDia,
  ocupacion,
  ganancia,
  gastos,
  libres,
  proximos,
}: {
  d: DatosModernos;
  mes: number; // 0-11, el mes elegido
  totalMes: number;
  realizado: number;
  aprox: number;
  variacion: number | null; // realizado contra realizado
  mismosDias: boolean; // mes en curso: compara con los mismos días del anterior
  hayGastos: boolean;
  porDia: number[];
  ocupacion: Array<{ nombre: string; pct: number }>;
  ganancia: number;
  gastos: number;
  libres: number;
  proximos: ReactNode; // tarjeta de próximos ingresos (se arma en el servidor)
}) {
  const promedio = ocupacion.length ? Math.round(ocupacion.reduce((s, c) => s + c.pct, 0) / ocupacion.length) : 0;
  const etiquetas3 = [-2, -1, 0].map((k) => MESES[(mes + k + 12) % 12]);
  const textoVariacion =
    variacion === null ? 'Sin realizado para comparar' : `Realizado: ${variacion >= 0 ? '▲ +' : '▼ '}${variacion}% vs. ${mismosDias ? 'mismos días del ' : ''}mes anterior`;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={tarjeta}>
          <p className={titulo}>Facturado del mes</p>
          <p className="mt-1 text-2xl font-bold text-valle-dark">
            <Numero valor={totalMes} formato={pesos} />
          </p>
          <p className={`text-xs ${variacion !== null && variacion < 0 ? 'text-red-700' : 'text-[#3f7d58]'}`}>{textoVariacion}</p>
          <Spark datos={porDia} />
          <p className="text-xs text-valle-dark/60">
            Realizado {pesos(realizado)} · aprox. {pesos(aprox)}
          </p>
        </div>
        <div className={tarjeta}>
          <p className={titulo}>Ocupación del mes</p>
          <div className="mt-2 flex items-center justify-between">
            <p className="text-3xl font-bold text-valle-dark">
              <Numero valor={promedio} />%
            </p>
            <Anillo pct={promedio} />
          </div>
          <p className="mt-2 text-xs text-valle-dark/60">Promedio de las cabañas</p>
        </div>
        <div className={tarjeta}>
          <p className={titulo}>Ganancia (sobre lo realizado)</p>
          <p className={`mt-1 text-2xl font-bold ${ganancia < 0 ? 'text-red-700' : 'text-valle-dark'}`}>
            {hayGastos ? <Numero valor={ganancia} formato={(n) => (n < 0 ? `-${pesos(-n)}` : pesos(n))} /> : 'Sin gastos cargados'}
          </p>
          <p className="text-xs text-valle-dark/60">Gastos {pesos(gastos)} · facturado últimos 3 meses:</p>
          <MiniBarras datos={d.ultimos3} etiquetas={etiquetas3} />
          <Link href="/admin?tab=gastos" className="mt-2 inline-block text-xs font-semibold text-valle-brown underline">Ver gastos</Link>
        </div>
        <div className={tarjeta}>
          <p className={titulo}>Noches libres hasta fin de mes</p>
          <p className="mt-1 text-3xl font-bold text-valle-dark">
            <Numero valor={libres} />
          </p>
          <p className="mt-2 text-xs text-valle-dark/60">Entre todas las cabañas, desde hoy hasta fin de mes</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <BarrasAnio d={d} mes={mes} />
        <Medidor pct={promedio} cabanas={ocupacion} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {proximos}
        <DonaOrigen origen={d.origen} />
        <Calor d={d} mes={mes} />
      </div>
    </div>
  );
}
