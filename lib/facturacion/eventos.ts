// Eventos de los calendarios de cada cabaña (Google Calendar + Booking),
// listos para la sincronización de reservas.
import { CABINS, parseIcsEvents, type CabinId, type IcsEvent } from '@/lib/disponibilidad';

export type Origen = 'Google' | 'Booking';
export type EventoCabana = IcsEvent & { cabana: CabinId; origen: Origen };

// En CABINS los feeds van en este orden: [Google, Booking].
const ORIGEN_POR_FEED: Origen[] = ['Google', 'Booking'];

const seSuperponen = (a: IcsEvent, b: IcsEvent) => a.start < b.end && b.start < a.end;

// Un bloqueo de Booking que se superpone con un evento de Google de la misma
// cabaña es la misma reserva: se queda el de Google, que trae el nombre.
export function deduplicar(eventos: EventoCabana[]): EventoCabana[] {
  const google = eventos.filter((e) => e.origen === 'Google');
  return eventos.filter(
    (e) => e.origen === 'Google' || !google.some((g) => g.cabana === e.cabana && seSuperponen(g, e)),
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
  const cabanasFallidas: CabinId[] = [];
  const porCabana = await Promise.all(
    CABINS.map(async (cabin) => {
      try {
        if (cabin.feeds.some((url) => !url)) throw new Error('Feed sin configurar');
        const feeds = await Promise.all(cabin.feeds.map((url) => leerFeed(url!)));
        return feeds.flatMap((ics, i) =>
          parseIcsEvents(ics).map((e) => ({ ...e, cabana: cabin.id, origen: ORIGEN_POR_FEED[i] })),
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
