// Eventos de los calendarios de cada cabaña (Google Calendar, Booking y,
// si está configurado, Despegar), listos para la sincronización de reservas.
import { CABINS, parseIcsEvents, type CabinId, type IcsEvent } from '@/lib/disponibilidad';

export type Origen = 'Google' | 'Booking' | 'Despegar';
export type EventoCabana = IcsEvent & { cabana: CabinId; origen: Origen };

// En CABINS los feeds van en este orden: [Google, Booking].
const ORIGEN_POR_FEED: Origen[] = ['Google', 'Booking'];

// Despegar es opcional: se suma solo si está la variable de esa cabaña.
const FEED_DESPEGAR: Record<CabinId, string | undefined> = {
  cabana1: process.env.ICAL_CABANA1_DESPEGAR,
  cabana2: process.env.ICAL_CABANA2_DESPEGAR,
  cabana3: process.env.ICAL_CABANA3_DESPEGAR,
};

// Cabañas sin calendario de Despegar configurado (sus reservas de Despegar no se ven como tales).
export const sinDespegar = (cabanas: CabinId[]) => cabanas.filter((c) => !FEED_DESPEGAR[c]);

const seSuperponen = (a: IcsEvent, b: IcsEvent) => a.start < b.end && b.start < a.end;

// Los calendarios se copian entre sí (Booking ↔ Despegar ↔ Google), así que la
// misma reserva aparece varias veces. Si se superponen en la misma cabaña se
// queda la de mayor prioridad: Google (trae el nombre) > Booking > Despegar.
const PRIORIDAD: Record<Origen, number> = { Google: 0, Booking: 1, Despegar: 2 };

export function deduplicar(eventos: EventoCabana[]): EventoCabana[] {
  return eventos.filter(
    (e) =>
      !eventos.some(
        (otro) =>
          otro !== e && otro.cabana === e.cabana && PRIORIDAD[otro.origen] < PRIORIDAD[e.origen] && seSuperponen(otro, e),
      ),
  );
}

async function leerFeed(url: string): Promise<string> {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`iCal ${res.status}`);
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Respuesta no es iCal');
  return text;
}

// Una cabaña con algún feed caído no aporta eventos y se informa en
// cabanasFallidas, para no dar por canceladas sus reservas.
export async function leerEventosCabanas(): Promise<{ eventos: EventoCabana[]; cabanasFallidas: CabinId[] }> {
  // Las cabañas espejo cuentan como fallidas: así no se cancelan sus reservas cargadas a mano en Airtable.
  const cabanasFallidas: CabinId[] = CABINS.filter((c) => c.espejo).map((c) => c.id);
  // Una cabaña con feeds prestados (espejo) no se sincroniza: no tiene reservas propias.
  const porCabana = await Promise.all(
    CABINS.filter((cabin) => !cabin.espejo).map(async (cabin) => {
      try {
        if (cabin.feeds.some((url) => !url)) throw new Error('Feed sin configurar');
        const fuentes: Array<[Origen, string]> = cabin.feeds.map((url, i) => [ORIGEN_POR_FEED[i], url!]);
        const despegar = FEED_DESPEGAR[cabin.id];
        if (despegar) fuentes.push(['Despegar', despegar]);
        const textos = await Promise.all(fuentes.map(([, url]) => leerFeed(url)));
        return textos.flatMap((ics, i) =>
          parseIcsEvents(ics).map((e) => ({ ...e, cabana: cabin.id, origen: fuentes[i][0] })),
        );
      } catch (err) {
        console.error(`[sync-reservas] ${cabin.id}:`, err);
        cabanasFallidas.push(cabin.id);
        return [];
      }
    }),
  );
  return { eventos: deduplicar(porCabana.flat()), cabanasFallidas };
}
