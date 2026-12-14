// Calendario de disponibilidad dentro de /admin: el mismo que la web pública
// (calendarios en vivo) más las reservas guardadas en Airtable, con el huésped de
// cada noche. Así se ven también las de Booking que ya pasaron (Booking las borra
// de su iCal) y el calendario coincide con Facturación y Ocupación.
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getMonthAvailability, monthDays, type CabinMonth } from '@/lib/disponibilidad';
import type { FilaReserva } from '@/lib/facturacion/sync';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

function huespedPorNoche(reservas: FilaReserva[], cabana: string): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const r of reservas) {
    if (r.estado === 'Cancelada' || r.cabana !== cabana) continue;
    const quien = r.huesped || `Reserva de ${r.origen}`;
    for (let d = r.checkIn; d < r.checkOut; d = new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10)) {
      mapa.set(d, quien);
    }
  }
  return mapa;
}

function Cabana({ cabin, dias, hoy, quien }: { cabin: CabinMonth; dias: string[]; hoy: string; quien: Map<string, string> }) {
  const primerDia = (new Date(`${dias[0]}T00:00:00Z`).getUTCDay() + 6) % 7;
  const enVivo = new Set(cabin.busyNights ?? []);
  const ocupadas = new Set(dias.filter((d) => enVivo.has(d) || quien.has(d)));
  const libres = dias.filter((d) => d >= hoy && !ocupadas.has(d)).length;
  return (
    <section className="rounded-2xl bg-white p-4 shadow">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-xl font-bold">{cabin.name}</h3>
        {cabin.busyNights && <span className="text-sm text-valle-dark/70">{libres} noches libres hasta fin de mes</span>}
      </div>
      {cabin.busyNights === null ? (
        <p className="rounded-xl bg-valle-cream p-4 text-valle-dark/80">No se pudo leer el calendario de esta cabaña.</p>
      ) : (
        <div className="grid grid-cols-7 gap-1 text-center">
          {DIAS.map((d) => (
            <div key={d} className="pb-1 text-xs font-semibold uppercase text-valle-dark/60">{d}</div>
          ))}
          {Array.from({ length: primerDia }, (_, i) => <div key={`v${i}`} />)}
          {dias.map((dia) => {
            const n = Number(dia.slice(8));
            const pasado = dia < hoy;
            const ocupado = ocupadas.has(dia);
            const nombre = quien.get(dia);
            const soloRegistro = ocupado && !enVivo.has(dia); // está en Airtable pero no en el calendario
            const estilo = ocupado
              ? `${soloRegistro ? 'bg-sky-700/85' : 'bg-valle-brown/85'} text-white ${pasado ? 'opacity-50' : ''}`
              : pasado
                ? 'text-valle-dark/25'
                : 'bg-emerald-50 text-emerald-900 ring-1 ring-inset ring-emerald-200';
            return (
              <div
                key={dia}
                title={ocupado ? `${n}: ${nombre ?? 'ocupado'}${soloRegistro ? ' (guardada en Airtable, ya no está en el calendario)' : ''}` : `${n}: libre`}
                className={`flex aspect-square flex-col items-center justify-center rounded-lg text-sm font-medium ${estilo}`}
              >
                {n}
                {ocupado && nombre && (
                  <span className="hidden w-full truncate px-0.5 text-[9px] leading-tight opacity-80 sm:block">{nombre.split(' - ')[0]}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default async function CalendarioAdmin({
  mes,
  hoy,
  reservas,
  urlMes,
}: {
  mes: { year: number; month: number };
  hoy: string;
  reservas: FilaReserva[];
  urlMes: (param: string) => string;
}) {
  const dias = monthDays(mes.year, mes.month);
  const cabanas = await getMonthAvailability(mes.year, mes.month, { admin: true });
  const mover = (delta: number) => {
    const i = mes.year * 12 + (mes.month - 1) + delta;
    return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
  };
  const boton = 'inline-flex h-10 w-10 items-center justify-center rounded-full bg-white shadow hover:bg-valle-sand/30';
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-center gap-4">
        <Link href={urlMes(mover(-1))} className={boton} aria-label="Mes anterior"><ChevronLeft size={20} /></Link>
        <h2 className="min-w-[11rem] text-center text-2xl font-bold">{MESES[mes.month - 1]} {mes.year}</h2>
        <Link href={urlMes(mover(1))} className={boton} aria-label="Mes siguiente"><ChevronRight size={20} /></Link>
      </div>
      <div className="flex flex-wrap justify-center gap-5 text-sm text-valle-dark/80">
        <span className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-emerald-50 ring-1 ring-inset ring-emerald-200" /> Libre</span>
        <span className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-valle-brown/85" /> Ocupado (pasá el mouse para ver quién)</span>
        <span className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-sky-700/85" /> Ocupado según Airtable, ya no está en el calendario (ej. Booking pasadas)</span>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cabanas.map((c) => (
          <Cabana key={c.id} cabin={c} dias={dias} hoy={hoy} quien={huespedPorNoche(reservas, c.id)} />
        ))}
      </div>
    </section>
  );
}
