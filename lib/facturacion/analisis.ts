// Análisis para el dueño: origen de las reservas, anticipación, huéspedes que
// vuelven, pre-reservas que vencen y ganancia (facturado − gastos).
import { abiertaEn, CABIN_IDS, type CabinId } from '@/lib/disponibilidad';
import type { PreReserva } from './reporte';
import type { FilaReserva } from './sync';
import { precioEstadia, type Tarifa } from './tarifas';

const DIA_MS = 24 * 60 * 60 * 1000;
const dias = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA_MS);
const redondear1 = (n: number) => Math.round(n * 10) / 10;
const vigentes = (reservas: FilaReserva[]) => reservas.filter((r) => r.estado !== 'Cancelada');
const enRango = (r: FilaReserva, desde: string, hasta: string, cabana?: CabinId) =>
  r.checkIn >= desde && r.checkIn <= hasta && (!cabana || r.cabana === cabana);

// --- Origen ---

export type Canal = 'Booking' | 'Ellie' | 'Despegar' | 'Directo';
const CANALES: Canal[] = ['Booking', 'Ellie', 'Despegar', 'Directo'];

export function canalDe(r: FilaReserva): Canal {
  if (r.origen === 'Booking') return 'Booking';
  if (r.origen === 'Despegar') return 'Despegar';
  // Ellie deja el código de reserva (BV-XXXXX) en la descripción del evento.
  const esEllie = /c[oó]digo:\s*BV-/i.test(r.descripcion ?? '') || /^(pre-)?reserva cabania/i.test(r.huesped.trim());
  return esEllie ? 'Ellie' : 'Directo';
}

export function origenes(
  reservas: FilaReserva[],
  desde: string,
  hasta: string,
  cabana?: CabinId,
): Array<{ canal: Canal; reservas: number; noches: number; facturado: number }> {
  // Por noche, igual que Facturado: de cada estadía cuenta solo lo que cae en el período.
  const finExclusivo = new Date(Date.parse(hasta) + DIA_MS).toISOString().slice(0, 10);
  const filas = vigentes(reservas)
    .filter((r) => !cabana || r.cabana === cabana)
    .map((r) => {
      const desdeNoche = r.checkIn > desde ? r.checkIn : desde;
      const hastaNoche = r.checkOut < finExclusivo ? r.checkOut : finExclusivo;
      const n = desdeNoche < hastaNoche ? dias(desdeNoche, hastaNoche) : 0;
      return { r, n, plata: r.noches > 0 ? (r.precio / r.noches) * n : 0 };
    })
    .filter((x) => x.n > 0);
  return CANALES.map((canal) => {
    const delCanal = filas.filter((x) => canalDe(x.r) === canal);
    return {
      canal,
      reservas: delCanal.length,
      noches: delCanal.reduce((s, x) => s + x.n, 0),
      facturado: Math.round(delCanal.reduce((s, x) => s + x.plata, 0)),
    };
  });
}

// --- Anticipación ---

export function anticipacionPorTemporada(
  reservas: FilaReserva[],
  tarifas: Tarifa[],
  desde: string,
  hasta: string,
  cabana?: CabinId,
): Array<{ temporada: string; reservas: number; diasPromedio: number }> {
  const conFecha = vigentes(reservas).filter((r) => r.creada && enRango(r, desde, hasta, cabana));
  return tarifas.map((t) => {
    const deLaTemporada = conFecha.filter((r) => t.meses.includes(Number(r.checkIn.slice(5, 7))));
    const total = deLaTemporada.reduce((s, r) => s + Math.max(0, dias(r.creada!, r.checkIn)), 0);
    return {
      temporada: t.temporada,
      reservas: deLaTemporada.length,
      diasPromedio: deLaTemporada.length ? redondear1(total / deLaTemporada.length) : 0,
    };
  });
}

// --- Huéspedes que vuelven ---

// "Reserva cabania1 - Pablo Garcia - 2 día(s) en cabania1" → "pablo garcia"
// "Juan Insaurralde - cab2 90000" → "juan insaurralde"
export const nombreHuesped = (titulo: string) => nombreVisible(titulo).toLowerCase();

// Lo mismo, con sus mayúsculas, para mostrar. El título completo sigue guardado en la reserva.
export function nombreVisible(titulo: string): string {
  let t = titulo.trim();
  if (/^closed\b/i.test(t) || /not available/i.test(t)) return '';
  t = t.replace(/^reserva cabania\d*\s*-\s*/i, '');
  t = t.split(' - ')[0];
  return t
    .replace(/\d+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function huespedesQueVuelven(
  reservas: FilaReserva[],
  cabana?: CabinId,
): Array<{ nombre: string; estadias: number; ultima: string }> {
  const porNombre = new Map<string, string[]>();
  for (const r of vigentes(reservas)) {
    if (cabana && r.cabana !== cabana) continue;
    const nombre = nombreHuesped(r.huesped);
    if (nombre) porNombre.set(nombre, [...(porNombre.get(nombre) ?? []), r.checkIn]);
  }
  return Array.from(porNombre.entries())
    .filter(([, fechas]) => fechas.length > 1)
    .map(([nombre, fechas]) => ({ nombre, estadias: fechas.length, ultima: fechas.sort()[fechas.length - 1] }))
    .sort((a, b) => b.estadias - a.estadias || b.ultima.localeCompare(a.ultima));
}

// --- Pre-reservas que vencen ---

export type EstadoPreReserva = 'Pendiente' | 'Pagada' | 'Vencida';
export type FilaPreReserva = {
  id?: string;
  uid: string;
  cabana: CabinId;
  checkIn: string;
  checkOut: string;
  precio: number;
  estado: EstadoPreReserva;
};

// Una pre-reserva que desaparece del calendario se pagó (si aparece una
// reserva superpuesta en la misma cabaña) o se venció.
export function planificarPreReservas(
  existentes: FilaPreReserva[],
  actuales: PreReserva[],
  reservas: FilaReserva[],
  tarifas: Tarifa[],
): { crear: FilaPreReserva[]; actualizar: FilaPreReserva[] } {
  const actualesUid = new Set(actuales.map((p) => p.eventId));
  const existentesUid = new Set(existentes.map((p) => p.uid));

  const crear = actuales
    .filter((p) => !existentesUid.has(p.eventId))
    .map((p) => {
      let precio = 0;
      try {
        precio = precioEstadia(p.checkIn, p.checkOut, tarifas, p.cabana).total;
      } catch {
        // mes sin tarifa: queda en 0
      }
      return { uid: p.eventId, cabana: p.cabana, checkIn: p.checkIn, checkOut: p.checkOut, precio, estado: 'Pendiente' as const };
    });

  const actualizar = existentes
    .filter((p) => p.estado === 'Pendiente' && !actualesUid.has(p.uid))
    .map((p) => {
      const pagada = vigentes(reservas).some(
        (r) => r.cabana === p.cabana && r.checkIn < p.checkOut && p.checkIn < r.checkOut,
      );
      return { ...p, estado: (pagada ? 'Pagada' : 'Vencida') as EstadoPreReserva };
    });

  return { crear, actualizar };
}

export function resumenPreReservas(filas: FilaPreReserva[]): {
  pendientes: number;
  pagadas: number;
  vencidas: number;
  valorVencidas: number;
  tasaPago: number;
} {
  const contar = (e: EstadoPreReserva) => filas.filter((f) => f.estado === e).length;
  const pagadas = contar('Pagada');
  const vencidas = contar('Vencida');
  return {
    pendientes: contar('Pendiente'),
    pagadas,
    vencidas,
    valorVencidas: filas.filter((f) => f.estado === 'Vencida').reduce((s, f) => s + f.precio, 0),
    tasaPago: pagadas + vencidas ? redondear1((pagadas / (pagadas + vencidas)) * 100) : 0,
  };
}

// --- Gastos y ganancia ---

export const CATEGORIAS_GASTO = ['Limpieza', 'Luz', 'Gas', 'Agua', 'Internet', 'Comisión', 'Ellie/Vapi', 'Mantenimiento', 'Otros'] as const;
export type FilaGasto = {
  id?: string;
  fecha: string;
  concepto: string;
  categoria: string;
  cabana: CabinId | 'Ambas';
  monto: number;
};

// Con filtro de cabaña: sus gastos + su parte de los compartidos ("Ambas", que
// se muestra como "Todas"), repartidos entre las cabañas abiertas en la fecha del gasto.
export function ganancia(p: {
  gastos: FilaGasto[];
  facturado: number;
  cobrado: number;
  desde: string;
  hasta: string;
  cabana?: CabinId;
}): { gastos: number; porCategoria: Record<string, number>; gananciaFacturado: number; gananciaCobrado: number } {
  const porCategoria: Record<string, number> = {};
  let total = 0;
  for (const g of p.gastos) {
    if (g.fecha < p.desde || g.fecha > p.hasta) continue;
    let monto = g.monto;
    if (p.cabana) {
      if (g.cabana === 'Ambas') {
        const abiertas = CABIN_IDS.filter((c) => abiertaEn(c, g.fecha));
        if (!abiertas.includes(p.cabana)) continue;
        monto = g.monto / abiertas.length;
      } else if (g.cabana !== p.cabana) continue;
    }
    porCategoria[g.categoria] = (porCategoria[g.categoria] ?? 0) + monto;
    total += monto;
  }
  return {
    gastos: Math.round(total),
    porCategoria,
    gananciaFacturado: Math.round(p.facturado - total),
    gananciaCobrado: Math.round(p.cobrado - total),
  };
}
