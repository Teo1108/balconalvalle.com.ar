// Días relámpago: lectura y escritura en Airtable, cruzadas con los calendarios (solo servidor).
import { CABINS, getMonthAvailability, NOMBRE_CABANA, todayAR, type CabinId } from '@/lib/disponibilidad';
import { borrar, crear, listar, TABLAS, type CacheLectura } from '@/lib/facturacion/airtable';
import { leerTarifas } from '@/lib/facturacion/sync';
import { precioEstadia } from '@/lib/facturacion/tarifas';
import { estadoOferta, listaNoches, type DatosOferta, type EstadoOferta, type Oferta } from '@/lib/ofertas';

export const ETIQUETA_OFERTAS = 'ofertas';
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Cabañas que se pueden ofertar: las que están en la web pública. */
export const CABANAS_OFERTA = CABINS.filter((c) => !c.soloAdmin).map((c) => ({ id: c.id as string, nombre: c.name }));

export type OfertaGuardada = DatosOferta & { id: string };

export async function leerOfertas(cache?: CacheLectura): Promise<OfertaGuardada[]> {
  const filas = await listar<Record<string, unknown>>(TABLAS.ofertas, cache);
  return (
    filas
      .map(({ id, fields: f }) => ({
        id,
        cabana: String(f['Cabaña'] ?? ''),
        desde: String(f['Check-in'] ?? ''),
        hasta: String(f['Check-out'] ?? ''),
        descuento: Number(f['Descuento (%)'] ?? 0),
        codigo: String(f['Código'] ?? ''),
      }))
      // Filas a medio cargar a mano en Airtable: se ignoran.
      .filter(
        (o) =>
          o.cabana in NOMBRE_CABANA &&
          FECHA.test(o.desde) &&
          FECHA.test(o.hasta) &&
          o.hasta > o.desde &&
          o.descuento > 0 &&
          o.descuento < 100 &&
          o.codigo,
      )
      .sort((a, b) => a.desde.localeCompare(b.desde))
  );
}

export async function guardarOferta(o: DatosOferta): Promise<void> {
  await crear(TABLAS.ofertas, [
    { 'Código': o.codigo, 'Cabaña': o.cabana, 'Check-in': o.desde, 'Check-out': o.hasta, 'Descuento (%)': o.descuento },
  ]);
}

export const borrarOferta = (id: string) => borrar(TABLAS.ofertas, [id]);

/** Noches ocupadas de la cabaña en los meses de esas fechas. null si no se pudo leer el calendario. */
export async function nochesOcupadas(o: { cabana: string; desde: string; hasta: string }): Promise<string[] | null> {
  const meses = Array.from(new Set(listaNoches(o.desde, o.hasta).map((n) => n.slice(0, 7))));
  const datos = await Promise.all(meses.map((m) => getMonthAvailability(+m.slice(0, 4), +m.slice(5))));
  const ocupadas: string[] = [];
  for (const mes of datos) {
    const noches = mes.find((c) => c.id === o.cabana)?.busyNights;
    if (!noches) return null;
    ocupadas.push(...noches);
  }
  return ocupadas;
}

export async function ofertasConEstado(
  hoy: string,
  cache?: CacheLectura,
): Promise<Array<OfertaGuardada & { estado: EstadoOferta }>> {
  const ofertas = await leerOfertas(cache);
  return Promise.all(
    ofertas.map(async (o) => ({ ...o, estado: estadoOferta(o, hoy, o.desde < hoy ? null : await nochesOcupadas(o)) })),
  );
}

// La portada se guarda armada: se refresca cada 5 minutos, y al instante al guardar
// o borrar una oferta (revalidateTag). Con lecturas "no-store" quedaría sin ofertas.
const CACHE: CacheLectura = { revalidate: 300, tags: [ETIQUETA_OFERTAS] };

async function calcularOfertasPublicas(): Promise<Oferta[]> {
  const visibles = (await ofertasConEstado(todayAR(), CACHE)).filter((o) => o.estado === 'visible');
  if (visibles.length === 0) return [];
  const tarifas = await leerTarifas(CACHE);
  return visibles.map((o) => ({
    cabana: NOMBRE_CABANA[o.cabana as CabinId],
    desde: o.desde,
    hasta: o.hasta,
    precioNormal: precioEstadia(o.desde, o.hasta, tarifas, o.cabana as CabinId).total,
    descuento: o.descuento,
    codigo: o.codigo,
  }));
}

/** Las que se muestran en la portada, con el precio real de Tarifas. Si algo falla no hay ofertas, pero la página se ve igual. */
export async function ofertasPublicas(): Promise<Oferta[]> {
  try {
    return await calcularOfertasPublicas();
  } catch (err) {
    console.error('[ofertas]', err);
    return [];
  }
}
