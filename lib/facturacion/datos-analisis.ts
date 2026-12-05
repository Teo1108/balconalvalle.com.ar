// Lectura y escritura en Airtable de las tablas de análisis:
// "Pre-reservas registro" y "Gastos".
import type { CabinId } from '@/lib/disponibilidad';
import { actualizar, borrar, crear, listar, TABLAS } from './airtable';
import { planificarPreReservas, type EstadoPreReserva, type FilaGasto, type FilaPreReserva } from './analisis';
import { leerPreReservasConEstado } from './recibos';
import type { FilaReserva } from './sync';
import type { Tarifa } from './tarifas';

type Campos = Record<string, unknown>;

export async function leerRegistroPreReservas(): Promise<FilaPreReserva[]> {
  return (await listar<Campos>(TABLAS.preReservas)).map(({ id, fields: f }) => ({
    id,
    uid: String(f.UID ?? ''),
    cabana: f['Cabaña'] as CabinId,
    checkIn: String(f['Check-in'] ?? ''),
    checkOut: String(f['Check-out'] ?? ''),
    precio: Number(f['Precio aprox (ARS)'] ?? 0),
    estado: (f.Estado as EstadoPreReserva) ?? 'Pendiente',
  }));
}

const aCampos = (p: FilaPreReserva): Campos => ({
  UID: p.uid,
  'Cabaña': p.cabana,
  'Check-in': p.checkIn,
  'Check-out': p.checkOut,
  'Precio aprox (ARS)': p.precio,
  Estado: p.estado,
});

// Registra las pre-reservas vistas hoy y marca Pagada/Vencida las que desaparecieron.
export async function sincronizarPreReservas(
  reservas: FilaReserva[],
  tarifas: Tarifa[],
): Promise<{ nuevas: number; pagadas: number; vencidas: number; omitido: boolean }> {
  const [{ lista, fallo }, registro] = await Promise.all([leerPreReservasConEstado(), leerRegistroPreReservas()]);
  if (fallo) return { nuevas: 0, pagadas: 0, vencidas: 0, omitido: true };
  const plan = planificarPreReservas(registro, lista, reservas, tarifas);
  await crear(TABLAS.preReservas, plan.crear.map(aCampos));
  await actualizar(TABLAS.preReservas, plan.actualizar.map((p) => ({ id: p.id!, fields: aCampos(p) })));
  return {
    nuevas: plan.crear.length,
    pagadas: plan.actualizar.filter((p) => p.estado === 'Pagada').length,
    vencidas: plan.actualizar.filter((p) => p.estado === 'Vencida').length,
    omitido: false,
  };
}

export async function leerGastos(): Promise<FilaGasto[]> {
  return (await listar<Campos>(TABLAS.gastos)).map(({ id, fields: f }) => ({
    id,
    fecha: String(f.Fecha ?? ''),
    concepto: String(f.Concepto ?? ''),
    categoria: String(f['Categoría'] ?? 'Otros'),
    cabana: (f['Cabaña'] as FilaGasto['cabana']) ?? 'Ambas',
    monto: Number(f['Monto (ARS)'] ?? 0),
  }));
}

const camposGasto = (g: FilaGasto) => ({
  Concepto: g.concepto,
  Fecha: g.fecha,
  'Categoría': g.categoria,
  'Cabaña': g.cabana,
  'Monto (ARS)': g.monto,
});

export async function guardarGasto(g: FilaGasto): Promise<void> {
  await crear(TABLAS.gastos, [camposGasto(g)]);
}

export async function editarGasto(id: string, g: FilaGasto): Promise<void> {
  await actualizar(TABLAS.gastos, [{ id, fields: camposGasto(g) }]);
}

export async function borrarGasto(id: string): Promise<void> {
  await borrar(TABLAS.gastos, [id]);
}
