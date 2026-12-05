// Disponibilidad de las cabañas a partir de feeds iCal (Google Calendar + Booking).
// Solo se expone libre/ocupado por noche: los títulos de los eventos (nombres de
// huéspedes) nunca salen del servidor.

const REVALIDATE_SECONDS = 600; // 10 min, igual que el refresco típico de Booking

export type CabinId = 'cabana1' | 'cabana2' | 'cabana3';

type Cabin = {
  id: CabinId;
  name: string;
  // Orden fijo: [Google, Booking]. Booking puede faltar si la cabaña no está publicada ahí.
  feeds: (string | undefined)[];
  abre?: string; // 'YYYY-MM-DD': primer noche en que existe (antes no cuenta para nada)
  soloAdmin?: boolean; // no se muestra en la web pública
  // Feeds prestados de otra cabaña: sirven para ver el calendario, pero la
  // sincronización los ignora (si no, copiaría las reservas de la otra cabaña).
  espejo?: boolean;
};

// Cabaña 3: hasta tener su propio iCal, se ve el de la Cabaña 2 (es espejo).
// Si alguien carga el mismo link de la Cabaña 2, también se toma como espejo.
const ICAL_CABANA3 =
  process.env.ICAL_CABANA3_GOOGLE && process.env.ICAL_CABANA3_GOOGLE !== process.env.ICAL_CABANA2_GOOGLE
    ? process.env.ICAL_CABANA3_GOOGLE
    : undefined;

export const CABINS: Cabin[] = [
  {
    id: 'cabana1',
    name: 'Cabaña 1',
    feeds: [process.env.ICAL_CABANA1_GOOGLE, process.env.ICAL_CABANA1_BOOKING],
  },
  {
    id: 'cabana2',
    name: 'Cabaña 2',
    feeds: [process.env.ICAL_CABANA2_GOOGLE, process.env.ICAL_CABANA2_BOOKING],
  },
  {
    // Abre en enero 2027 con reservas manuales (Google Calendar); Booking cuando se publique.
    id: 'cabana3',
    name: 'Cabaña 3',
    feeds: ICAL_CABANA3
      ? [ICAL_CABANA3, ...(process.env.ICAL_CABANA3_BOOKING ? [process.env.ICAL_CABANA3_BOOKING] : [])]
      : [process.env.ICAL_CABANA2_GOOGLE],
    espejo: !ICAL_CABANA3,
    abre: '2027-01-01',
    soloAdmin: true,
  },
];

export const CABIN_IDS: CabinId[] = CABINS.map((c) => c.id);
export const NOMBRE_CABANA = Object.fromEntries(CABINS.map((c) => [c.id, c.name])) as Record<CabinId, string>;

// La cabaña ya existía esa noche.
export function abiertaEn(id: CabinId, fecha: string): boolean {
  const abre = CABINS.find((c) => c.id === id)?.abre;
  return !abre || fecha >= abre;
}

// Cabañas que existen en algún día del período.
export function cabanasAbiertas(desde: string, hasta: string): CabinId[] {
  return CABINS.filter((c) => !c.abre || c.abre <= hasta).map((c) => c.id);
}

// Un valor por cabaña.
export function porCabana<T>(f: (id: CabinId) => T): Record<CabinId, T> {
  return Object.fromEntries(CABIN_IDS.map((id) => [id, f(id)])) as Record<CabinId, T>;
}

export type CabinMonth = {
  id: CabinId;
  name: string;
  // Noches ocupadas del mes, como 'YYYY-MM-DD'. null si no se pudo leer algún feed.
  busyNights: string[] | null;
};

// Argentina no tiene horario de verano: UTC-3 fijo.
const AR_OFFSET_MS = -3 * 60 * 60 * 1000;

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Convierte un valor DTSTART/DTEND a fecha local de Buenos Aires ('YYYY-MM-DD').
function icsValueToLocalDate(value: string): string | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (h && z) {
    const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
    return toDateStr(new Date(utc + AR_OFFSET_MS));
  }
  // Fecha sola, o fecha-hora con TZID (los calendarios están en hora de Buenos Aires).
  return `${y}-${mo}-${d}`;
}

function unfold(ics: string): string[] {
  return ics.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

type Range = { start: string; end: string }; // end exclusivo (día de check-out)

// creado: fecha (Argentina) en que se creó el evento, si el calendario la informa.
// descripcion: notas del evento (ahí se anotan, por ejemplo, los pagos).
export type IcsEvent = {
  uid: string;
  summary: string;
  start: string;
  end: string;
  creado?: string;
  descripcion?: string;
};

const desescapar = (v: string) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

export function parseIcsEvents(ics: string): IcsEvent[] {
  const events: IcsEvent[] = [];
  let start: string | null = null;
  let end: string | null = null;
  let uid = '';
  let summary = '';
  let descripcion = '';
  let creado: string | null = null;
  let cancelled = false;
  let inEvent = false;

  for (const line of unfold(ics)) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      start = end = creado = null;
      uid = summary = descripcion = '';
      cancelled = false;
    } else if (line === 'END:VEVENT') {
      if (inEvent && start && !cancelled) {
        // Evento sin DTEND o que termina el mismo día: ocupa ese día.
        const e = end && end > start ? end : nextDay(start);
        events.push({
          uid,
          summary,
          start,
          end: e,
          ...(creado ? { creado } : {}),
          ...(descripcion ? { descripcion } : {}),
        });
      }
      inEvent = false;
    } else if (inEvent) {
      const sep = line.indexOf(':');
      if (sep === -1) continue;
      const name = line.slice(0, sep).split(';')[0].toUpperCase();
      const value = line.slice(sep + 1).trim();
      if (name === 'DTSTART') start = icsValueToLocalDate(value);
      else if (name === 'DTEND') end = icsValueToLocalDate(value);
      else if (name === 'UID') uid = value;
      else if (name === 'CREATED') creado = icsValueToLocalDate(value);
      else if (name === 'SUMMARY') summary = desescapar(value).replace(/\n/g, ' ');
      else if (name === 'DESCRIPTION') descripcion = desescapar(value).trim();
      else if (name === 'STATUS' && value.toUpperCase() === 'CANCELLED') cancelled = true;
    }
  }
  return events;
}

export function parseIcsRanges(ics: string): Range[] {
  return parseIcsEvents(ics).map(({ start, end }) => ({ start, end }));
}

function nextDay(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return toDateStr(d);
}

export function monthDays(year: number, month: number): string[] {
  const days: string[] = [];
  const d = new Date(Date.UTC(year, month - 1, 1));
  while (d.getUTCMonth() === month - 1) {
    days.push(toDateStr(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}

async function fetchFeed(url: string): Promise<string> {
  const res = await fetch(url, {
    next: { revalidate: REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`iCal ${res.status}`);
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Respuesta no es iCal');
  return text;
}

// Web pública: solo las cabañas publicadas. admin: todas las que ya existen ese mes.
export async function getMonthAvailability(year: number, month: number, opciones: { admin?: boolean } = {}): Promise<CabinMonth[]> {
  const days = monthDays(year, month);
  const visibles = opciones.admin
    ? CABINS.filter((c) => cabanasAbiertas(days[0], days[days.length - 1]).includes(c.id))
    : CABINS.filter((c) => !c.soloAdmin);

  return Promise.all(
    visibles.map(async (cabin) => {
      try {
        // Si falta configurar un feed preferimos no mostrar nada antes que
        // mostrar como libres noches que en realidad están ocupadas.
        if (cabin.feeds.some((url) => !url)) throw new Error('Feed sin configurar');
        const feeds = await Promise.all(cabin.feeds.map((url) => fetchFeed(url!)));
        const ranges = feeds.flatMap(parseIcsRanges);
        const busyNights = days.filter((day) =>
          ranges.some((r) => day >= r.start && day < r.end),
        );
        return { id: cabin.id, name: cabin.name, busyNights };
      } catch (err) {
        console.error(`[disponibilidad] ${cabin.id}:`, err);
        return { id: cabin.id, name: cabin.name, busyNights: null };
      }
    }),
  );
}

// Hoy en Buenos Aires, 'YYYY-MM-DD'.
export function todayAR(): string {
  return toDateStr(new Date(Date.now() + AR_OFFSET_MS));
}
