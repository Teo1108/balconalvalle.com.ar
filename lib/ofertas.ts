// Días relámpago: noches sueltas sin vender que se ofrecen con descuento.
// Se cargan desde /admin → Herramientas. Acá va lo puro (también lo usa el
// navegador); la lectura de Airtable y calendarios está en ofertas-datos.ts.
export type Oferta = {
  cabana: string; // nombre de la cabaña, igual que en CABINS
  desde: string; // llegada (AAAA-MM-DD)
  hasta: string; // salida
  precioNormal: number; // total de esas noches según la tabla Tarifas: es el que se tacha
  descuento: number; // porcentaje
  codigo: string;
};

/** Lo que se guarda en Airtable (cabana es el id: cabana1…). El precio no se guarda: sale siempre de Tarifas. */
export type DatosOferta = { cabana: string; desde: string; hasta: string; descuento: number; codigo: string };

type Fechas = { desde: string; hasta: string };

export const MAX_NOCHES_OFERTA = 14;
export const MAX_DESCUENTO = 70;
const DIA_MS = 86_400_000;

export const precioOferta = (o: Oferta) => Math.round(o.precioNormal * (1 - o.descuento / 100));

export const nochesOferta = (o: Fechas) => Math.round((Date.parse(o.hasta) - Date.parse(o.desde)) / DIA_MS);

/** Cada noche de la estadía (sin el día de salida). */
export const listaNoches = (desde: string, hasta: string): string[] =>
  Array.from({ length: Math.max(0, nochesOferta({ desde, hasta })) }, (_, i) =>
    new Date(Date.parse(desde) + i * DIA_MS).toISOString().slice(0, 10),
  );

/** Precio con descuento de cada noche (promedio, si las noches son de temporadas distintas). */
export const precioNocheOferta = (o: Oferta) => Math.round(precioOferta(o) / nochesOferta(o));

/** La oferta de esa cabaña que incluye esa noche. */
export const ofertaDeLaNoche = (ofertas: Oferta[], cabana: string, noche: string) =>
  ofertas.find((o) => o.cabana === cabana && o.desde <= noche && noche < o.hasta);

const diaYMes = (f: string) =>
  new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${f}T00:00:00Z`));

/** "12 al 14 de enero", o "30 de enero al 2 de febrero" si cruza de mes. */
export function fechasOferta(o: Fechas): string {
  const mismoMes = o.desde.slice(0, 7) === o.hasta.slice(0, 7);
  return `${mismoMes ? Number(o.desde.slice(8)) : diaYMes(o.desde)} al ${diaYMes(o.hasta)}`;
}

export const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;

export function mensajeOferta(o: Oferta): string {
  return `Hola, quiero la oferta relámpago de la ${o.cabana} del ${fechasOferta(o)} por ${pesos(precioOferta(o))}. Mi código es ${o.codigo}.`;
}

// Fecha que existe de verdad (rechaza 2027-02-31).
function fechaReal(f: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const t = Date.parse(f);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === f;
}

/** Revisa lo cargado en el admin: devuelve la oferta lista o qué hay que corregir. */
export function validarOferta(
  crudo: { [K in keyof DatosOferta]?: unknown },
  hoy: string,
  cabanas: readonly string[],
): { oferta: DatosOferta } | { error: string } {
  const cabana = String(crudo.cabana ?? '');
  const desde = String(crudo.desde ?? '');
  const hasta = String(crudo.hasta ?? '');
  const descuento = Number(crudo.descuento);
  const codigo = String(crudo.codigo ?? '').trim().toUpperCase();
  if (!cabanas.includes(cabana)) return { error: 'Elegí la cabaña.' };
  if (!fechaReal(desde) || !fechaReal(hasta)) return { error: 'Revisá las fechas de llegada y salida.' };
  if (desde < hoy) return { error: 'La llegada ya pasó.' };
  const noches = nochesOferta({ desde, hasta });
  if (noches < 1) return { error: 'La salida tiene que ser después de la llegada.' };
  if (noches > MAX_NOCHES_OFERTA) return { error: `Son ${noches} noches: el máximo es ${MAX_NOCHES_OFERTA}.` };
  if (!Number.isInteger(descuento) || descuento < 1 || descuento > MAX_DESCUENTO) {
    return { error: `El descuento tiene que ser un número entero de 1 a ${MAX_DESCUENTO}.` };
  }
  if (!/^[A-ZÑ0-9]{3,20}$/.test(codigo)) return { error: 'El código lleva solo letras y números, de 3 a 20, sin espacios.' };
  return { oferta: { cabana, desde, hasta, descuento, codigo } };
}

/** Dos ofertas de la misma cabaña que comparten alguna noche. */
export const sePisan = (a: DatosOferta, b: DatosOferta) => a.cabana === b.cabana && a.desde < b.hasta && b.desde < a.hasta;

export type EstadoOferta = 'visible' | 'pasada' | 'ocupada' | 'sin-calendario';

/** Solo 'visible' sale en la web. ocupadas = null si no se pudo leer el calendario. */
export function estadoOferta(o: Fechas, hoy: string, ocupadas: string[] | null): EstadoOferta {
  if (o.desde < hoy) return 'pasada';
  if (!ocupadas) return 'sin-calendario';
  return listaNoches(o.desde, o.hasta).some((n) => ocupadas.includes(n)) ? 'ocupada' : 'visible';
}
