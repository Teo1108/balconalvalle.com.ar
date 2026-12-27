// Cliente REST mínimo de Airtable (solo servidor). Base "Cabanias".

export const BASE_ID = 'app7ldgqpXnrsPbmD';

export const TABLAS = {
  tarifas: 'tblQ7LXKYDdzXJGth',
  appointments: 'tbl4SzJ2YhwNopydb',
  reservas: 'tbl9BNPVF1g8VlLYW',
  recibos: 'tblzSuxVT7StCboOY',
  preReservas: 'tbls2xUYx7bsy0Zth',
  gastos: 'tbl9zAsIjp79QFj7t',
  ofertas: 'tblWA3QzeICGJ1eEM',
} as const;

const LOTE = 10; // máximo de registros por escritura que acepta Airtable

function headers(): HeadersInit {
  const token = process.env.AIRTABLE_TOKEN;
  if (!token) throw new Error('Falta AIRTABLE_TOKEN');
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

type RespuestaAirtable = { records: Array<{ id: string; fields: never }>; offset?: string };

async function pedir(url: string, init?: RequestInit): Promise<RespuestaAirtable> {
  const res = await fetch(url, { ...init, headers: headers(), ...(init?.next ? {} : { cache: 'no-store' as const }) });
  if (!res.ok) throw new Error(`Airtable ${res.status}: ${await res.text()}`);
  return res.json();
}

const urlTabla = (tabla: string) => `https://api.airtable.com/v0/${BASE_ID}/${tabla}`;

/** Siempre lee en vivo, salvo que se pida caché (solo para páginas públicas que se guardan armadas). */
export type CacheLectura = { revalidate: number; tags: string[] };

export async function listar<T>(tabla: string, cache?: CacheLectura): Promise<Array<{ id: string; fields: T }>> {
  const filas: Array<{ id: string; fields: T }> = [];
  let offset: string | undefined;
  do {
    const url = `${urlTabla(tabla)}?pageSize=100${offset ? `&offset=${encodeURIComponent(offset)}` : ''}`;
    const json = await pedir(url, cache && { next: cache });
    filas.push(...json.records);
    offset = json.offset;
  } while (offset);
  return filas;
}

async function escribirEnLotes(tabla: string, method: 'POST' | 'PATCH', records: object[]): Promise<void> {
  for (let i = 0; i < records.length; i += LOTE) {
    await pedir(urlTabla(tabla), {
      method,
      body: JSON.stringify({ records: records.slice(i, i + LOTE), typecast: true }),
    });
  }
}

export async function crear(tabla: string, filas: object[]): Promise<void> {
  await escribirEnLotes(tabla, 'POST', filas.map((fields) => ({ fields })));
}

export async function actualizar(tabla: string, filas: Array<{ id: string; fields: object }>): Promise<void> {
  await escribirEnLotes(tabla, 'PATCH', filas);
}

export async function borrar(tabla: string, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += LOTE) {
    const q = new URLSearchParams(ids.slice(i, i + LOTE).map((id) => ['records[]', id]));
    await pedir(`${urlTabla(tabla)}?${q.toString()}`, { method: 'DELETE' });
  }
}
