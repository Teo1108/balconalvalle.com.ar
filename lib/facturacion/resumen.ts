// Resumen del mes en curso para la portada de /admin. Reúne los mismos
// cálculos que las pestañas (reporte, ocupación, gastos, pre-reservas).
import { abiertaEn, cabanasAbiertas, porCabana, type CabinId } from '@/lib/disponibilidad';
import { ganancia, resumenPreReservas, type FilaGasto, type FilaPreReserva } from './analisis';
import { fechasEntre, nochesOcupadas, ocupacionPorMes } from './indicadores';
import { armarReporte, type FilaRecibo, type PreReserva, type Totales } from './reporte';
import type { FilaReserva } from './sync';
import type { Tarifa } from './tarifas';

export type DatosResumen = {
  hoy: string;
  tarifas: Tarifa[];
  reservas: FilaReserva[];
  preReservas: PreReserva[];
  recibos: FilaRecibo[];
  registroPreReservas: FilaPreReserva[];
  gastos: FilaGasto[];
};

export type ResumenMes = {
  mes: string; // YYYY-MM
  desde: string;
  hasta: string;
  esMesActual: boolean;
  cabanas: CabinId[]; // las que ya existen ese mes (la Cabaña 3 desde enero 2027)
  totales: Totales;
  totalMes: number; // realizado + aprox.
  totalMesAnterior: number;
  variacion: number | null; // % de lo realizado contra el mes anterior (mes en curso: mismos días); null si no hay con qué comparar
  hayGastos: boolean;
  porDia: Array<{ dia: string; acumulado: number }>;
  porCabana: Array<{ cabana: CabinId; realizado: number; aprox: number; cobrado: number }>;
  ocupacion: Record<CabinId, number>;
  libresRestantes: Record<CabinId, number>; // noches libres desde hoy hasta fin de mes
  noches: Record<CabinId, Record<string, string>>; // noche ocupada → huésped
  nochesPagadas: Record<CabinId, string[]>; // noches del mes de reservas marcadas como pagadas
  porCobrar: Array<FilaReserva & { recibido: number; sena: number }>; // ingreso en los últimos 3 días, sin pagar
  proximos: Array<{ cabana: CabinId; huesped: string; checkIn: string; checkOut: string; noches: number }>;
  gastos: number;
  ganancia: number; // realizado − gastos
  preReservas: { pendientes: number; pagadas: number; vencidas: number };
};


function limitesMes(anio: number, mes: number): { desde: string; hasta: string } {
  const desde = new Date(Date.UTC(anio, mes - 1, 1)).toISOString().slice(0, 10);
  const hasta = new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0, 10);
  return { desde, hasta };
}

const quien = (r: FilaReserva) => r.huesped || `Reserva de ${r.origen}`;

// Noches libres del mes que todavía no pasaron (un mes pasado da 0).
// Con cabaña: no cuenta las noches antes de que abriera.
export function libresRestantes(desde: string, hasta: string, hoy: string, ocupadas: Set<string>, cabana?: CabinId): number {
  return fechasEntre(hoy > desde ? hoy : desde, hasta).filter((d) => !ocupadas.has(d) && (!cabana || abiertaEn(cabana, d))).length;
}

// `mesElegido` (YYYY-MM) permite ver otro mes; sin él, o si es inválido, el mes en curso.
export function resumenDelMes(d: DatosResumen, mesElegido?: string): ResumenMes {
  const m = mesElegido?.match(/^(\d{4})-(\d{2})$/);
  const valido = m && +m[2] >= 1 && +m[2] <= 12;
  const anio = valido ? +m[1] : Number(d.hoy.slice(0, 4));
  const mes = valido ? +m[2] : Number(d.hoy.slice(5, 7));
  const { desde, hasta } = limitesMes(anio, mes);
  const esMesActual = d.hoy >= desde && d.hoy <= hasta;
  const anterior = limitesMes(mes === 1 ? anio - 1 : anio, mes === 1 ? 12 : mes - 1);

  const reporte = (p: { desde: string; hasta: string; agrupacion?: 'dia' | 'mes'; cabana?: CabinId }) =>
    armarReporte({ ...d, agrupacion: 'mes', ...p });

  const { totales } = reporte({ desde, hasta });
  const totalMes = totales.realizado + totales.aprox;
  const prev = reporte(anterior).totales;
  const totalMesAnterior = prev.realizado + prev.aprox;

  // Realizado contra realizado. En el mes en curso, contra los mismos días del anterior.
  const diasPasados = esMesActual ? Number(d.hoy.slice(8)) - 1 : 31;
  const diasAnterior = Math.min(diasPasados, Number(anterior.hasta.slice(8)));
  const realizadoAnterior =
    desde < d.hoy && diasAnterior > 0
      ? reporte({ desde: anterior.desde, hasta: `${anterior.desde.slice(0, 8)}${String(diasAnterior).padStart(2, '0')}` }).totales.realizado
      : 0;

  const porClave = new Map(reporte({ desde, hasta, agrupacion: 'dia' }).barras.map((b) => [b.clave, b.realizado + b.aprox]));
  let acumulado = 0;
  const porDia = fechasEntre(desde, hasta).map((dia) => ({ dia, acumulado: (acumulado += porClave.get(dia) ?? 0) }));

  const ocupadas = nochesOcupadas(d.reservas);
  const vigentes = d.reservas.filter((r) => r.estado !== 'Cancelada');
  const noches = porCabana((): Record<string, string> => ({}));
  const nochesPagadas = porCabana((): string[] => []);
  const cabanas = cabanasAbiertas(desde, hasta);
  for (const r of vigentes) {
    for (const dia of fechasEntre(r.checkIn > desde ? r.checkIn : desde, hasta)) {
      if (dia >= r.checkOut) break;
      noches[r.cabana][dia] = quien(r);
      if (r.pagada) nochesPagadas[r.cabana].push(dia);
    }
  }
  // Por cobrar: siempre respecto de hoy, sin importar el mes que se mire.
  const hace3 = new Date(Date.parse(`${d.hoy}T00:00:00Z`) - 3 * 864e5).toISOString().slice(0, 10);
  const porCobrar = vigentes
    .filter((r) => !r.pagada && r.checkIn >= hace3 && r.checkIn <= d.hoy)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
    .map((r) => {
      const suyos = d.recibos.filter((x) => x.reservaUid === r.uid).sort((a, b) => a.numero.localeCompare(b.numero));
      return { ...r, recibido: suyos.reduce((s, x) => s + x.recibido, 0), sena: suyos[0]?.recibido ?? 0 };
    });
  // Mes en curso: los próximos 5 ingresos desde hoy. Otro mes: los ingresos de ese mes.
  const ingresos = esMesActual
    ? vigentes.filter((r) => r.checkIn >= d.hoy)
    : vigentes.filter((r) => r.checkIn >= desde && r.checkIn <= hasta);

  const resultado = ganancia({ gastos: d.gastos, facturado: totales.realizado, cobrado: totales.cobrado, desde, hasta });
  const pre = resumenPreReservas(d.registroPreReservas.filter((p) => p.checkIn >= desde && p.checkIn <= hasta));

  return {
    mes: desde.slice(0, 7),
    desde,
    hasta,
    esMesActual,
    cabanas,
    totales,
    totalMes,
    totalMesAnterior,
    variacion: realizadoAnterior ? Math.round((totales.realizado / realizadoAnterior - 1) * 100) : null,
    porDia,
    porCabana: cabanas.map((cabana) => {
      const t = reporte({ desde, hasta, cabana }).totales;
      return { cabana, realizado: t.realizado, aprox: t.aprox, cobrado: t.cobrado };
    }),
    ocupacion: porCabana((cabana) => ocupacionPorMes({ reservas: d.reservas, desde, hasta, cabana }).total),
    libresRestantes: porCabana((cabana) => libresRestantes(desde, hasta, d.hoy, ocupadas[cabana], cabana)),
    noches,
    nochesPagadas,
    porCobrar,
    proximos: ingresos
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
      .slice(0, esMesActual ? 5 : 8)
      .map((r) => ({ cabana: r.cabana, huesped: quien(r), checkIn: r.checkIn, checkOut: r.checkOut, noches: r.noches })),
    gastos: resultado.gastos,
    hayGastos: Object.keys(resultado.porCategoria).length > 0,
    ganancia: resultado.gananciaFacturado,
    preReservas: { pendientes: pre.pendientes, pagadas: pre.pagadas, vencidas: pre.vencidas },
  };
}
