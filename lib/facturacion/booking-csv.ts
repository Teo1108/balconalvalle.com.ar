// Importa el "reservation statements overview" mensual de Booking (CSV) a
// "Reservas calendario": completa huésped, personas, monto y comisión en USD,
// número de reserva y marca las canceladas. Sin imports de valor para poder
// correrlo también desde un script con node --experimental-strip-types.
import type { CabinId } from '@/lib/disponibilidad';
import type { FilaReserva } from './sync';

// Cada aviso de Booking es una cabaña.
export const CABANA_POR_HOTEL: Record<string, CabinId> = {
  '9369790': 'cabana1',
  '10717290': 'cabana2',
};

// IVA que Booking le suma al huésped encima del "Final amount" (no viene en el CSV).
// Solo la cabaña 2 lo tiene: su total real es el monto del CSV + 21%.
export const IVA_POR_CABANA: Partial<Record<CabinId, number>> = { cabana2: 0.21 };

// Respaldo por nombre del aviso (mismo criterio que el mail de llegadas).
function cabanaPorAviso(nombre: string): CabinId | undefined {
  const n = nombre.toLowerCase();
  if (n.includes('preciosa casa con terraza')) return 'cabana2';
  if (n.includes('balcon al valle grande') || n.includes('balcón al valle grande')) return 'cabana1';
  return undefined;
}

export type FilaCsvBooking = {
  numero: string;
  cabana: CabinId;
  huesped: string;
  checkIn: string;
  checkOut: string;
  personas: number;
  montoUsd: number; // total que pagó el huésped: "Final amount" + IVA de la cabaña (0 si se canceló)
  ivaUsd: number; // IVA incluido en montoUsd
  comisionUsd: number; // solo informativa: el gasto de comisión se carga en Gastos (pago mensual)
  cancelada: boolean;
};

// CSV con todos los campos entre comillas (formato de Booking).
function partirCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  const t = texto.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((v) => v !== '')) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((v) => v !== '')) filas.push(fila);
  return filas;
}

export function parsearCsvBooking(texto: string): FilaCsvBooking[] {
  const [cabecera, ...datos] = partirCsv(texto);
  if (!cabecera) return [];
  const col = (nombre: string) => {
    const i = cabecera.indexOf(nombre);
    if (i < 0) throw new Error(`El CSV no tiene la columna "${nombre}"`);
    return i;
  };
  const c = {
    numero: col('Booking number'), checkIn: col('Check-in'), checkOut: col('Check-out'),
    huesped: col('Guest name'), personas: col('Persons'), monto: col('Final amount'),
    comision: col('Commission amount'), estado: col('Status'), hotel: col('Hotel id'),
    aviso: cabecera.indexOf('Property name'),
  };
  return datos.map((f) => {
    const cabana = CABANA_POR_HOTEL[f[c.hotel]] ?? cabanaPorAviso(c.aviso >= 0 ? f[c.aviso] : '');
    if (!cabana) throw new Error(`Hotel id desconocido: ${f[c.hotel]} (reserva ${f[c.numero]})`);
    const num = (v: string) => Math.round(Number(v || 0) * 100) / 100;
    const final = num(f[c.monto]);
    const iva = Math.round(final * (IVA_POR_CABANA[cabana] ?? 0) * 100) / 100;
    return {
      numero: f[c.numero],
      cabana,
      huesped: f[c.huesped].trim().replace(/\s+/g, ' '),
      checkIn: f[c.checkIn],
      checkOut: f[c.checkOut],
      personas: num(f[c.personas]),
      montoUsd: Math.round((final + iva) * 100) / 100,
      ivaUsd: iva,
      comisionUsd: num(f[c.comision]),
      cancelada: f[c.estado].toUpperCase() !== 'OK',
    };
  });
}

export type ReservaConNumero = FilaReserva & { nroBooking?: string; comisionUsd?: number };

export type CambioBooking = { id: string; numero: string; fields: Record<string, unknown> };
export type AltaBooking = { numero: string; fields: Record<string, unknown> };

const noches = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

// Nombres "parecidos": comparten una palabra (sin tildes ni mayúsculas), o una
// empieza igual que la otra en 4+ letras ("Caruzo" ~ "Caruso" no; "Lucia" sí).
const palabras = (n: string) =>
  n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter((p) => p.length >= 3);
export function mismoNombre(a: string, b: string): boolean {
  const pb = palabras(b);
  return palabras(a).some((x) => pb.some((y) => x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x)))));
}

const dma = (f: string) => f.split('-').reverse().join('/');

export type Consulta = { numero: string; huesped: string; checkIn: string; checkOut: string; motivo: string };

// Empareja cada fila del CSV con su reserva:
// 1. por número de Booking ya guardado;
// 2. por cabaña + fechas exactas: con una fila de Booking sin número, o (solo
//    las OK) con una fila Google cargada a mano si el nombre se parece; esa
//    pasa a Origen Booking.
// Las canceladas nunca tocan filas Google (pudieron venir igual pagando directo).
// Si las fechas coinciden pero el nombre no, o la estadía se superpone con otra
// fila, no escribe: queda para consultar. Lo demás se crea (UID "booking-<número>").
export function planificarImportBooking(
  existentes: ReservaConNumero[],
  csv: FilaCsvBooking[],
  hoy: string,
): { actualizar: CambioBooking[]; crear: AltaBooking[]; sinCambios: string[]; consultar: Consulta[] } {
  const porNumero = new Map(existentes.filter((r) => r.nroBooking).map((r) => [r.nroBooking!, r]));
  const usadas = new Set<string>();
  const actualizar: CambioBooking[] = [];
  const crear: AltaBooking[] = [];
  const sinCambios: string[] = [];
  const consultar: Consulta[] = [];

  const unicos = Array.from(new Map(csv.map((f) => [f.numero, f])).values());
  const ordenadas = [...unicos.filter((f) => !f.cancelada), ...unicos.filter((f) => f.cancelada)];

  for (const f of ordenadas) {
    const estado = f.cancelada ? 'Cancelada' : f.checkOut <= hoy ? 'Realizada' : 'Futura';
    const campos: Record<string, unknown> = {
      'Nro Booking': f.numero,
      'Huésped': f.huesped,
      Personas: f.personas,
      'Monto (USD)': f.montoUsd,
      'Comisión (USD)': f.comisionUsd,
      Estado: estado,
    };
    const consulta = (motivo: string) =>
      consultar.push({ numero: f.numero, huesped: f.huesped, checkIn: f.checkIn, checkOut: f.checkOut, motivo });

    const libres = existentes.filter((e) => e.id && !usadas.has(e.id) && !e.nroBooking && e.cabana === f.cabana);
    const mismasFechas = libres.filter((e) => e.checkIn === f.checkIn && e.checkOut === f.checkOut);

    let r = porNumero.get(f.numero);
    if (!r) {
      const deBooking = mismasFechas.filter((e) => e.origen === 'Booking');
      r = deBooking.find((e) => (e.estado === 'Cancelada') === f.cancelada) ?? deBooking[0];
    }
    if (!r && !f.cancelada) {
      const manuales = mismasFechas.filter((e) => e.origen !== 'Booking' && e.estado !== 'Cancelada');
      r = manuales.find((e) => mismoNombre(e.huesped, f.huesped));
      if (!r && manuales.length) {
        consulta(`misma fecha que "${manuales.map((m) => m.huesped || '(sin nombre)').join('", "')}" (${manuales[0].origen}) pero otro nombre`);
        continue;
      }
      if (!r) {
        const pisa = libres.filter(
          (e) => e.estado !== 'Cancelada' && e.checkIn < f.checkOut && f.checkIn < e.checkOut,
        );
        if (pisa.length) {
          consulta(`se superpone con ${pisa.map((e) => `"${e.huesped || '(sin nombre)'}" ${dma(e.checkIn)}→${dma(e.checkOut)}`).join(', ')}`);
          continue;
        }
      }
    }

    if (r?.id) {
      usadas.add(r.id);
      const destino = r.origen === 'Booking' ? campos : { ...campos, Origen: 'Booking' };
      const actual: Record<string, unknown> = {
        'Nro Booking': r.nroBooking, 'Huésped': r.huesped, Personas: r.personas,
        'Monto (USD)': r.montoUsd, 'Comisión (USD)': r.comisionUsd, Estado: r.estado, Origen: r.origen,
      };
      const diferentes = Object.fromEntries(Object.entries(destino).filter(([k, v]) => actual[k] !== v));
      if (Object.keys(diferentes).length) actualizar.push({ id: r.id, numero: f.numero, fields: diferentes });
      else sinCambios.push(f.numero);
    } else {
      crear.push({
        numero: f.numero,
        fields: {
          ...campos,
          UID: `booking-${f.numero}`,
          'Cabaña': f.cabana,
          Origen: 'Booking',
          'Check-in': f.checkIn,
          'Check-out': f.checkOut,
          Noches: noches(f.checkIn, f.checkOut),
          'Descripción': 'Importada del CSV de Booking.',
        },
      });
    }
  }
  return { actualizar, crear, sinCambios, consultar };
}
