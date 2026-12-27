// Sincronización semanal: calendarios de las cabañas → tabla "Reservas calendario".
import type { CabinId } from '@/lib/disponibilidad';
import { todayAR } from '@/lib/disponibilidad';
import { actualizar, crear, listar, TABLAS, type CacheLectura } from './airtable';
import { sincronizarPreReservas } from './datos-analisis';
import { leerEventosCabanas, type EventoCabana, type Origen } from './eventos';
import { camposTarifa, noches, precioEstadia, tarifaDesdeAirtable, type Tarifa } from './tarifas';

export type EstadoReserva = 'Futura' | 'Realizada' | 'Cancelada';

export type FilaReserva = {
  id?: string;
  uid: string;
  cabana: CabinId;
  origen: Origen;
  huesped: string;
  checkIn: string;
  checkOut: string;
  noches: number;
  precio: number;
  estado: EstadoReserva;
  creada?: string; // fecha en que se creó el evento (YYYY-MM-DD); Booking no la trae
  descripcion?: string; // notas del evento (pagos anotados a mano, código de Ellie, etc.)
  montoArs?: number; // monto real cobrado en pesos (cargado a mano; la sync no lo toca)
  montoUsd?: number; // monto real cobrado en dólares (cargado a mano; la sync no lo toca)
  pagada?: boolean; // marcada como pagada desde /admin (la sync no la toca)
  precioEstimado?: boolean; // precio en pesos estimado con el dólar de hoy (no se guarda)
  personas?: number; // cargado desde /admin (la sync no lo toca)
};

function desdeEvento(e: EventoCabana, tarifas: Tarifa[], hoy: string): FilaReserva {
  // Un mes sin tarifa no frena la sincronización: la reserva entra con precio 0.
  let total = 0;
  try {
    total = precioEstadia(e.start, e.end, tarifas).total;
  } catch (err) {
    console.error(`[sync-reservas] sin tarifa para ${e.start}:`, err);
  }
  return {
    uid: e.uid,
    cabana: e.cabana,
    origen: e.origen,
    huesped: e.origen === 'Google' ? e.summary : '',
    checkIn: e.start,
    checkOut: e.end,
    noches: noches(e.start, e.end),
    precio: total,
    estado: e.end <= hoy ? 'Realizada' : 'Futura',
    ...(e.creado ? { creada: e.creado } : {}),
    ...(e.descripcion ? { descripcion: e.descripcion } : {}),
  };
}

// Booking y Despegar marcan igual una reserva que el calendario cerrado. Un
// bloqueo de más de 30 noches se toma como cierre, no como reserva.
const MAX_NOCHES_BOOKING = 30;
const esBloqueoLargo = (e: EventoCabana) =>
  e.origen !== 'Google' && noches(e.start, e.end) > MAX_NOCHES_BOOKING;

// Eventos con fecha absurda (ej. 01/01/1970, creados por errores viejos) no son estadías.
const FECHA_MINIMA = '2000-01-01';
// Reuniones anotadas en el calendario de la cabaña tampoco son estadías.
const esReunion = (e: EventoCabana) => /^reuni[oó]n/i.test(e.summary.trim());

const CAMPOS_COMPARADOS = ['cabana', 'huesped', 'checkIn', 'checkOut', 'noches', 'precio', 'estado', 'creada', 'descripcion'] as const;

// Las notas editadas desde /admin no se pierden: si el calendario no trae nota, o la
// guardada contiene la del calendario, queda la guardada. Si dicen cosas distintas,
// manda el calendario.
function notaVigente(guardada?: string, calendario?: string): string | undefined {
  if (!calendario) return guardada;
  return guardada?.includes(calendario) ? guardada : calendario;
}

// Con historial: también carga las estadías ya terminadas (como Realizada).
// Se usa una sola vez para traer el pasado de los calendarios.
export function planificarSync(
  existentes: FilaReserva[],
  eventos: EventoCabana[],
  hoy: string,
  tarifas: Tarifa[],
  cabanasFallidas: CabinId[],
  opciones: { historial?: boolean } = {},
): { crear: FilaReserva[]; actualizar: FilaReserva[] } {
  const vigentes = new Map(
    eventos
      .filter((e) => (opciones.historial || e.end > hoy) && !esBloqueoLargo(e) && e.start >= FECHA_MINIMA && !esReunion(e))
      .map((e) => [e.uid, desdeEvento(e, tarifas, hoy)] as const),
  );
  const porUid = new Map(existentes.map((f) => [f.uid, f] as const));

  const aCrear = Array.from(vigentes.values()).filter((f) => !porUid.has(f.uid));
  const aActualizar: FilaReserva[] = [];

  for (const fila of existentes) {
    // Con historial, a las ya realizadas se les completan notas y fecha de
    // creación, sin tocar el precio guardado.
    if (fila.estado === 'Realizada' && opciones.historial) {
      const nueva = vigentes.get(fila.uid);
      if (nueva && (nueva.descripcion !== fila.descripcion || (nueva.creada && nueva.creada !== fila.creada))) {
        aActualizar.push({ ...fila, descripcion: nueva.descripcion, creada: nueva.creada ?? fila.creada });
      }
      continue;
    }
    if (fila.estado !== 'Futura') continue;
    const delCalendario = vigentes.get(fila.uid);
    if (delCalendario) {
      // Booking y Despegar no traen nombre: se conserva el que se completó (mail de llegadas o a mano).
      const nueva = { ...delCalendario, huesped: delCalendario.huesped || fila.huesped };
      const nota = notaVigente(fila.descripcion, delCalendario.descripcion);
      if (nota) nueva.descripcion = nota;
      if (CAMPOS_COMPARADOS.some((k) => fila[k] !== nueva[k])) aActualizar.push({ ...nueva, id: fila.id });
    } else if (fila.checkOut <= hoy) {
      aActualizar.push({ ...fila, estado: 'Realizada' });
    } else if (!cabanasFallidas.includes(fila.cabana)) {
      aActualizar.push({ ...fila, estado: 'Cancelada' });
    }
  }
  return { crear: aCrear, actualizar: aActualizar };
}

// --- Conversión con Airtable ---

type CamposReserva = Record<string, unknown>;

export function filaDesdeAirtable(r: { id: string; fields: CamposReserva }): FilaReserva {
  const f = r.fields;
  return {
    id: r.id,
    uid: String(f.UID ?? ''),
    cabana: f['Cabaña'] as CabinId,
    origen: f.Origen as Origen,
    huesped: String(f['Huésped'] ?? ''),
    checkIn: String(f['Check-in'] ?? ''),
    checkOut: String(f['Check-out'] ?? ''),
    noches: Number(f.Noches ?? 0),
    precio: Number(f['Precio aprox (ARS)'] ?? 0),
    estado: (f.Estado as EstadoReserva) ?? 'Futura',
    ...(f.Creada ? { creada: String(f.Creada) } : {}),
    ...(f['Descripción'] ? { descripcion: String(f['Descripción']) } : {}),
    ...(typeof f['Monto (ARS)'] === 'number' ? { montoArs: f['Monto (ARS)'] } : {}),
    ...(typeof f['Monto (USD)'] === 'number' ? { montoUsd: f['Monto (USD)'] } : {}),
    ...(f.Pagada === true ? { pagada: true } : {}),
    ...(typeof f.Personas === 'number' ? { personas: f.Personas } : {}),
  };
}

function aCampos(f: FilaReserva, ahora: string): CamposReserva {
  return {
    UID: f.uid,
    'Cabaña': f.cabana,
    Origen: f.origen,
    'Huésped': f.huesped,
    'Check-in': f.checkIn,
    'Check-out': f.checkOut,
    Noches: f.noches,
    'Precio aprox (ARS)': f.precio,
    Estado: f.estado,
    'Última sincronización': ahora,
    ...(f.creada ? { Creada: f.creada } : {}),
    'Descripción': f.descripcion ?? '',
  };
}

export async function leerTarifas(cache?: CacheLectura): Promise<Tarifa[]> {
  return (await listar<Record<string, unknown>>(TABLAS.tarifas, cache)).map((r) => tarifaDesdeAirtable(r.fields));
}

// Guarda las 3 temporadas en Tarifas: actualiza la fila de cada temporada y
// crea la que falte.
export async function guardarTarifas(tarifas: Tarifa[]): Promise<void> {
  const filas = await listar<Record<string, unknown>>(TABLAS.tarifas);
  const idDe = new Map(filas.map((f) => [String(f.fields.Temporada ?? ''), f.id]));
  const cambios = tarifas.filter((t) => idDe.has(t.temporada)).map((t) => ({ id: idDe.get(t.temporada)!, fields: camposTarifa(t) }));
  const nuevas = tarifas.filter((t) => !idDe.has(t.temporada)).map(camposTarifa);
  if (cambios.length) await actualizar(TABLAS.tarifas, cambios);
  if (nuevas.length) await crear(TABLAS.tarifas, nuevas);
}

export async function leerReservas(): Promise<FilaReserva[]> {
  return (await listar<CamposReserva>(TABLAS.reservas)).map(filaDesdeAirtable);
}

export async function ejecutarSync(opciones: { historial?: boolean } = {}): Promise<{
  creadas: number;
  actualizadas: number;
  canceladas: number;
  realizadas: number;
  cabanasFallidas: CabinId[];
  preReservas: { nuevas: number; pagadas: number; vencidas: number; omitido: boolean };
}> {
  const [{ eventos, cabanasFallidas }, existentes, tarifas] = await Promise.all([
    leerEventosCabanas(),
    leerReservas(),
    leerTarifas(),
  ]);
  const plan = planificarSync(existentes, eventos, todayAR(), tarifas, cabanasFallidas, opciones);
  const ahora = new Date().toISOString();

  await crear(TABLAS.reservas, plan.crear.map((f) => aCampos(f, ahora)));
  await actualizar(TABLAS.reservas, plan.actualizar.map((f) => ({ id: f.id!, fields: aCampos(f, ahora) })));

  // Registro de pre-reservas: usa las reservas ya actualizadas para saber si se pagaron.
  const reservasActuales = [
    ...existentes.map((f) => plan.actualizar.find((a) => a.id === f.id) ?? f),
    ...plan.crear,
  ];
  const preReservas = await sincronizarPreReservas(reservasActuales, tarifas);

  const contar = (estado: EstadoReserva) => plan.actualizar.filter((f) => f.estado === estado).length;
  return {
    creadas: plan.crear.length,
    actualizadas: contar('Futura'),
    canceladas: contar('Cancelada'),
    realizadas: contar('Realizada'),
    cabanasFallidas,
    preReservas,
  };
}
