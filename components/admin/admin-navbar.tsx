'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import Link from 'next/link';
import FormConfirmar from './form-confirmar';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  BedDouble,
  CalendarDays,
  ChevronDown,
  Compass,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Menu,
  Receipt,
  Sparkles,
  Users,
  Tag,
  Upload,
  Coins,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const CONFIRMAR_SYNC = '¿Actualizar reservas? Copia ahora los calendarios a Airtable: puede crear, modificar o cancelar reservas.';

export type PestanaAdmin = { id: string; label: string; href: string };

// "Actualizar reservas" como ítem del menú Herramientas (va dentro de un <form action={sincronizar}>).
function ItemSync() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      title="Copiar ahora las reservas de los calendarios a Airtable"
      className="group flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors hover:bg-valle-cream/[0.06] disabled:opacity-70"
    >
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-valle-dark text-valle-sand shadow-[inset_0_2px_4px_rgba(0,0,0,0.45),inset_0_-1px_0_rgba(250,246,240,0.06)]">
        <RefreshCw size={18} className={pending ? 'animate-spin' : ''} />
      </span>
      <span>
        <span className="block font-semibold text-valle-cream group-hover:text-valle-sand">{pending ? 'Actualizando…' : 'Actualizar reservas'}</span>
        <span className="block text-sm text-valle-cream/60">Copiar ahora las reservas de los calendarios a Airtable</span>
      </span>
    </button>
  );
}

type Item = { id: string; descripcion: string; icono: LucideIcon };
const GRUPOS: Array<{ id: string; label: string; items: Item[] }> = [
  {
    id: 'plata',
    label: 'Plata',
    items: [
      { id: 'facturacion', descripcion: 'Realizado, aprox. y cobrado; año contra año', icono: BarChart3 },
      { id: 'recibos', descripcion: 'Reservas para cobrar y recibos emitidos', icono: Receipt },
      { id: 'gastos', descripcion: 'Gastos por categoría y ganancia real', icono: Wallet },
    ],
  },
  {
    id: 'tools',
    label: 'Herramientas',
    items: [
      { id: 'booking', descripcion: 'Subir el CSV mensual de Booking', icono: Upload },
      { id: 'convertir', descripcion: 'Pasar a pesos las reservas cobradas en dólares', icono: Coins },
      { id: 'precios', descripcion: 'Precio por noche y meses de cada temporada', icono: Tag },
      { id: 'relampago', descripcion: 'Noches sin vender con descuento en la portada', icono: Zap },
    ],
  },
  {
    id: 'analisis',
    label: 'Análisis',
    items: [
      { id: 'calendario', descripcion: 'Noches libres y ocupadas, con el huésped', icono: CalendarDays },
      { id: 'ocupacion', descripcion: 'Ocupación %, noches libres y huecos', icono: BedDouble },
      { id: 'origen', descripcion: 'Canales, anticipación y pre-reservas', icono: Compass },
      { id: 'huespedes', descripcion: 'Huéspedes que vuelven', icono: Users },
    ],
  },
];

// Relieve: barra con canal hundido y botón embutido con varias capas de sombra.
const SOMBRA_BARRA =
  'shadow-[inset_0_1px_0_rgba(250,246,240,0.08),inset_0_-1px_0_rgba(0,0,0,0.45),0_10px_30px_-8px_rgba(44,24,16,0.65),0_2px_6px_rgba(44,24,16,0.35)]';
const SOMBRA_CANAL = 'shadow-[inset_0_2px_4px_rgba(0,0,0,0.45),inset_0_-1px_0_rgba(250,246,240,0.06)]';
const SOMBRA_BOTON =
  'shadow-[inset_0_1px_0_rgba(250,246,240,0.35),inset_0_-2px_0_rgba(0,0,0,0.25),0_1px_2px_rgba(0,0,0,0.4),0_4px_12px_-2px_rgba(122,43,30,0.7)]';
const FONDO = 'bg-gradient-to-b from-[#3a2117] to-valle-dark';

export default function AdminNavbar({
  pestanas,
  activa,
  salir,
  sincronizar,
  volver,
}: {
  pestanas: PestanaAdmin[];
  activa: string;
  salir: () => Promise<void>;
  sincronizar: (form: FormData) => Promise<void>;
  volver: string; // la página actual, para volver después de sincronizar
}) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [movil, setMovil] = useState(false);
  const [seccionMovil, setSeccionMovil] = useState<string | null>(null);
  // Grupo abierto con un click: queda fijo hasta otro click, un click afuera o Esc.
  const [fijo, setFijo] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const porId = new Map(pestanas.map((p) => [p.id, p]));
  const nombreActiva = porId.get(activa)?.label ?? '';
  // Pestañas sueltas (sin grupo), a la izquierda de los grupos.
  const directas = (
    [
      ['resumen', LayoutDashboard],
      ['resumen2', Sparkles],
    ] as const
  ).flatMap(([id, icono]) => {
    const p = porId.get(id);
    return p ? [{ ...p, icono }] : [];
  });

  useEffect(() => {
    const cerrarTodo = () => {
      setAbierto(null);
      setFijo(null);
      setMovil(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && cerrarTodo();
    const afuera = (e: PointerEvent) => !nav.current?.contains(e.target as Node) && cerrarTodo();
    window.addEventListener('keydown', esc);
    document.addEventListener('pointerdown', afuera);
    return () => {
      window.removeEventListener('keydown', esc);
      document.removeEventListener('pointerdown', afuera);
      clearTimeout(timer.current);
    };
  }, []);

  const abrir = (id: string) => {
    clearTimeout(timer.current);
    setAbierto(id);
  };
  const cerrar = () => {
    clearTimeout(timer.current);
    setAbierto(null);
    setFijo(null);
  };
  const cerrarPronto = () => {
    if (fijo && fijo === abierto) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAbierto(null), 150);
  };
  const grupo = GRUPOS.find((g) => g.id === abierto);

  const ItemLink = ({ item, onClick }: { item: Item; onClick?: () => void }) => {
    const p = porId.get(item.id);
    if (!p) return null;
    const Icono = item.icono;
    const esActiva = item.id === activa;
    return (
      <Link
        href={p.href}
        onClick={onClick}
        className={`group flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-valle-cream/[0.06] ${esActiva ? 'bg-valle-cream/[0.08]' : ''}`}
      >
        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-valle-dark ${esActiva ? 'text-valle-cream' : 'text-valle-sand'} ${SOMBRA_CANAL}`}>
          <Icono size={18} />
        </span>
        <span>
          <span className="block font-semibold text-valle-cream group-hover:text-valle-sand">{p.label}</span>
          <span className="block text-sm text-valle-cream/60">{item.descripcion}</span>
        </span>
      </Link>
    );
  };

  return (
    <nav
      ref={nav}
      aria-label="Administración"
      className={`relative z-40 rounded-2xl border border-black/40 ${FONDO} ${SOMBRA_BARRA}`}
      onMouseLeave={cerrarPronto}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
        <div className="min-w-0 lg:w-60">
          <p className="truncate text-lg font-bold leading-tight text-valle-cream">Balcón al Valle</p>
          <p className="truncate text-xs text-valle-sand" title={nombreActiva}>Administración · {nombreActiva}</p>
        </div>

        {/* Escritorio */}
        <div className={`hidden items-center gap-1 rounded-xl bg-black/20 p-1 lg:flex ${SOMBRA_CANAL}`}>
          {directas.map(({ id, href, label, icono: Icono }) => (
            <Link
              key={id}
              href={href}
              onPointerEnter={(e) => e.pointerType === 'mouse' && cerrar()}
              onClick={cerrar}
              className="relative flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-medium text-valle-cream/85 transition-colors hover:text-valle-cream"
            >
              {!abierto && activa === id && (
                <motion.span
                  layoutId="admin-pestana"
                  className="absolute inset-0 rounded-lg bg-valle-cream/10"
                  transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                />
              )}
              <Icono size={14} className="relative" />
              <span className="relative">{label}</span>
            </Link>
          ))}
          {GRUPOS.map((g) => {
            const contieneActiva = g.items.some((i) => i.id === activa);
            return (
              <button
                key={g.id}
                type="button"
                onPointerEnter={(e) => e.pointerType === 'mouse' && abrir(g.id)}
                onClick={() => {
                  if (abierto === g.id && fijo === g.id) return cerrar();
                  abrir(g.id);
                  setFijo(g.id);
                }}
                aria-expanded={abierto === g.id}
                aria-controls="admin-menu-panel"
                className="relative flex items-center gap-1 rounded-lg px-4 py-1.5 text-sm font-medium text-valle-cream/85 transition-colors hover:text-valle-cream"
              >
                {(abierto ? abierto === g.id : contieneActiva) && (
                  <motion.span
                    layoutId="admin-pestana"
                    className="absolute inset-0 rounded-lg bg-valle-cream/10"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                  />
                )}
                <span className="relative">{g.label}</span>
                <ChevronDown size={14} className={`relative transition-transform ${abierto === g.id ? 'rotate-180' : ''}`} />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <form action={salir} className="hidden lg:block">
            <button
              className={`flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#9a3a29] to-valle-brown px-4 py-2 text-sm font-semibold text-valle-cream transition-transform active:translate-y-px ${SOMBRA_BOTON}`}
            >
              <LogOut size={15} /> Salir
            </button>
          </form>
          <button
            type="button"
            className="rounded-lg p-1.5 text-valle-cream lg:hidden"
            onClick={() => setMovil((v) => !v)}
            aria-label={movil ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={movil}
          >
            {movil ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Desplegable de escritorio */}
      <AnimatePresence>
        {grupo && (
          <motion.div
            key="panel"
            id="admin-menu-panel"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            onMouseEnter={() => clearTimeout(timer.current)}
            className="absolute inset-x-0 top-full hidden pt-2 lg:block"
          >
            <motion.div layout className={`mx-auto max-w-3xl overflow-hidden rounded-2xl border border-black/40 p-3 ${FONDO} ${SOMBRA_BARRA}`}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={grupo.id}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.16 }}
                  className="grid grid-cols-2 gap-1 lg:grid-cols-4"
                >
                  {grupo.items.map((i) => (
                    <ItemLink key={i.id} item={i} onClick={cerrar} />
                  ))}
                  {grupo.id === 'tools' && (
                    <FormConfirmar accion={sincronizar} mensaje={CONFIRMAR_SYNC} className="col-span-full mt-2 border-t border-valle-sand/25 pt-2">
                      <input type="hidden" name="volver" value={volver} />
                      <ItemSync />
                    </FormConfirmar>
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Celular: acordeón */}
      <AnimatePresence initial={false}>
        {movil && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden lg:hidden"
          >
            <div className="space-y-1 border-t border-black/40 px-3 pb-4 pt-2">
              {directas.map(({ id, href, label, icono: Icono }) => (
                <Link
                  key={id}
                  href={href}
                  onClick={() => setMovil(false)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-3 font-semibold text-valle-cream ${activa === id ? 'bg-valle-cream/10' : 'bg-black/15'} ${SOMBRA_CANAL}`}
                >
                  <Icono size={18} /> {label}
                </Link>
              ))}
              {GRUPOS.map((g) => (
                <div key={g.id} className={`rounded-xl bg-black/15 ${SOMBRA_CANAL}`}>
                  <button
                    type="button"
                    onClick={() => setSeccionMovil((s) => (s === g.id ? null : g.id))}
                    aria-expanded={seccionMovil === g.id}
                    className="flex w-full items-center justify-between px-3 py-3 font-semibold text-valle-cream"
                  >
                    {g.label}
                    <ChevronDown size={18} className={`transition-transform ${seccionMovil === g.id ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence initial={false}>
                    {seccionMovil === g.id && (
                      <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                        <div className="px-1 pb-2">
                          {g.items.map((i) => (
                            <ItemLink key={i.id} item={i} onClick={() => setMovil(false)} />
                          ))}
                          {g.id === 'tools' && (
                            <FormConfirmar accion={sincronizar} mensaje={CONFIRMAR_SYNC} className="mt-2 border-t border-valle-sand/25 pt-2">
                              <input type="hidden" name="volver" value={volver} />
                              <ItemSync />
                            </FormConfirmar>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
              <form action={salir}>
                <button className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#9a3a29] to-valle-brown px-4 py-3 font-semibold text-valle-cream ${SOMBRA_BOTON}`}>
                  <LogOut size={16} /> Salir
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
