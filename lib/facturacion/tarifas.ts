// Precios por temporada. Cada noche se cobra con el precio de su propio mes:
// una estadía que cruza de mes suma noches con precios distintos.

import type { CabinId } from '@/lib/disponibilidad';

// precioNoche es el precio general. porCabana trae solo las cabañas con precio propio:
// la que no figura usa el general (una cabaña nueva funciona sin cargar nada).
export type Tarifa = {
  temporada: string;
  meses: number[];
  precioNoche: number;
  porCabana?: Partial<Record<CabinId, number>>;
};

// Columnas de la tabla Tarifas con el precio propio de cada cabaña (vacía = precio general).
export const COLUMNA_CABANA: Record<CabinId, string> = {
  cabana1: 'Precio Cabaña 1 (ARS)',
  cabana2: 'Precio Cabaña 2 (ARS)',
  cabana3: 'Precio Cabaña 3 (ARS)',
};
const CABANAS = Object.keys(COLUMNA_CABANA) as CabinId[];

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const DIA_MS = 24 * 60 * 60 * 1000;

export function noches(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / DIA_MS);
}

export function precioNoche(checkIn: string, tarifas: Tarifa[], cabana?: CabinId): number {
  const mes = Number(checkIn.slice(5, 7));
  const tarifa = tarifas.find((t) => t.meses.includes(mes));
  if (!tarifa) throw new Error(`No hay tarifa para el mes ${mes}`);
  return (cabana && tarifa.porCabana?.[cabana]) || tarifa.precioNoche;
}

export function precioEstadia(
  checkIn: string,
  checkOut: string,
  tarifas: Tarifa[],
  cabana?: CabinId,
): { noches: number; total: number } {
  const n = noches(checkIn, checkOut);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const noche = new Date(Date.parse(`${checkIn}T00:00:00Z`) + i * DIA_MS).toISOString().slice(0, 10);
    total += precioNoche(noche, tarifas, cabana);
  }
  return { noches: n, total };
}

export type Desglose = {
  noches: number;
  total: number;
  tramos: { mes: string; noches: number; precioNoche: number; subtotal: number }[];
  texto: string;
};

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;

// Total con desglose por mes, listo para que Ellie lo repita tal cual.
export function desglosePrecio(checkIn: string, checkOut: string, tarifas: Tarifa[], cabana?: CabinId): Desglose {
  const n = noches(checkIn, checkOut);
  const tramos: Desglose['tramos'] = [];
  for (let i = 0; i < n; i++) {
    const noche = new Date(Date.parse(`${checkIn}T00:00:00Z`) + i * DIA_MS).toISOString().slice(0, 10);
    const mes = MESES[Number(noche.slice(5, 7)) - 1];
    const precio = precioNoche(noche, tarifas, cabana);
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.mes === mes && ultimo.precioNoche === precio) {
      ultimo.noches++;
      ultimo.subtotal += precio;
    } else tramos.push({ mes, noches: 1, precioNoche: precio, subtotal: precio });
  }
  const total = tramos.reduce((s, t) => s + t.subtotal, 0);
  const detalle = tramos.map((t) => `${t.mes} ${t.noches} × ${pesos(t.precioNoche)} = ${pesos(t.subtotal)}`).join('; ');
  return { noches: n, total, tramos, texto: `${n} noches: ${detalle}. Total ${pesos(total)}.` };
}

// "Cabaña 2", "cabania2", "cab 2" o "2" → 'cabana2'. undefined si no se reconoce.
export function cabanaDeTexto(texto: unknown): CabinId | undefined {
  const m = String(texto ?? '').trim().match(/^(?:cab[a-zñ]*)?[\s_-]*(\d+)$/i);
  return m ? CABANAS.find((c) => c === `cabana${m[1]}`) : undefined;
}

type CabanaConNombre = { id: CabinId; name: string };

// Respuesta para Ellie. Si no dice la cabaña y no todas salen lo mismo, van los
// totales de cada una: así nunca pasa el precio de otra.
export function textoEstadia(
  checkIn: string,
  checkOut: string,
  tarifas: Tarifa[],
  cabanas: CabanaConNombre[],
  cabana?: CabinId,
): string {
  if (cabana) return desglosePrecio(checkIn, checkOut, tarifas, cabana).texto;
  const textos = cabanas.map((c) => ({ nombre: c.name, texto: desglosePrecio(checkIn, checkOut, tarifas, c.id).texto }));
  if (textos.length === 0) return desglosePrecio(checkIn, checkOut, tarifas).texto;
  if (textos.every((t) => t.texto === textos[0].texto)) return textos[0].texto;
  return textos.map((t) => `${t.nombre}: ${t.texto}`).join(' ');
}

export const TEMPORADAS = ['Alta', 'Media', 'Baja'] as const;

const capitalizar = (s: string) => s[0].toUpperCase() + s.slice(1);

// "" → null (sin precio); entero > 0 → el número; otra cosa → NaN.
function leerPrecio(valor: unknown): number | null {
  const texto = String(valor ?? '').replace(/\./g, '').trim();
  if (!texto) return null;
  const n = Number(texto);
  return Number.isInteger(n) && n > 0 ? n : NaN;
}

// Formulario del admin: precio-<Temporada>, precio-<Temporada>-<cabaña> (opcional)
// y mes-1..mes-12 (valor = temporada). null si algún precio no es un entero > 0 o algún mes no tiene temporada válida.
export function tarifasDelFormulario(form: { get(k: string): unknown }): Tarifa[] | null {
  const tarifas: Tarifa[] = [];
  for (const temporada of TEMPORADAS) {
    const precio = leerPrecio(form.get(`precio-${temporada}`));
    if (!precio) return null;
    const porCabana: NonNullable<Tarifa['porCabana']> = {};
    for (const c of CABANAS) {
      const propio = leerPrecio(form.get(`precio-${temporada}-${c}`));
      if (propio === null) continue;
      if (Number.isNaN(propio)) return null;
      porCabana[c] = propio;
    }
    tarifas.push({ temporada, meses: [], precioNoche: precio, ...(Object.keys(porCabana).length ? { porCabana } : {}) });
  }
  for (let mes = 1; mes <= 12; mes++) {
    const t = tarifas.find((x) => x.temporada === String(form.get(`mes-${mes}`) ?? ''));
    if (!t) return null;
    t.meses.push(mes);
  }
  return tarifas;
}

// Lista de precios por noche para Ellie, en orden Alta, Media, Baja. Solo nombra
// las cabañas si no salen todas lo mismo.
export function textoTarifas(tarifas: Tarifa[], cabanas: CabanaConNombre[] = []): string {
  const precios = (t: Tarifa) => {
    const lista = cabanas.map((c) => ({ nombre: c.name, precio: t.porCabana?.[c.id] || t.precioNoche }));
    if (lista.length === 0) return `${pesos(t.precioNoche)} por noche`;
    if (lista.every((x) => x.precio === lista[0].precio)) return `${pesos(lista[0].precio)} por noche`;
    return `${lista.map((x) => `${x.nombre} ${pesos(x.precio)}`).join(', ')} por noche`;
  };
  return TEMPORADAS.map((nombre) => tarifas.find((t) => t.temporada === nombre))
    .filter((t): t is Tarifa => !!t)
    .map((t) => `${t.temporada} ${precios(t)}: ${[...t.meses].sort((a, b) => a - b).map((m) => MESES[m - 1]).join(', ')}.`)
    .join(' ');
}

// Las columnas por cabaña se escriben solo si tienen precio, o vacías si la fila
// guardada lo tenía: así se puede guardar aunque todavía no existan en Airtable.
export function camposTarifa(t: Tarifa, guardada: Record<string, unknown> = {}): Record<string, unknown> {
  const propios = CABANAS.filter((c) => t.porCabana?.[c] || guardada[COLUMNA_CABANA[c]] != null);
  return {
    Temporada: t.temporada,
    Meses: [...t.meses].sort((a, b) => a - b).map((m) => capitalizar(MESES[m - 1])),
    'Precio por noche (ARS)': t.precioNoche,
    ...Object.fromEntries(propios.map((c) => [COLUMNA_CABANA[c], t.porCabana?.[c] ?? null])),
  };
}

export function tarifaDesdeAirtable(fields: Record<string, unknown>): Tarifa {
  const meses = ((fields.Meses as string[] | undefined) ?? []).map((m) => MESES.indexOf(m.toLowerCase()) + 1);
  const propios = CABANAS.map((c) => [c, Number(fields[COLUMNA_CABANA[c]] ?? 0)] as const).filter(([, n]) => n > 0);
  return {
    temporada: String(fields.Temporada ?? ''),
    meses: meses.filter((m) => m > 0),
    precioNoche: Number(fields['Precio por noche (ARS)'] ?? 0),
    ...(propios.length ? { porCabana: Object.fromEntries(propios) } : {}),
  };
}
