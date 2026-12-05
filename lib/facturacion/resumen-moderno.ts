// Datos extra para la versión "moderna" del Resumen: el año mes a mes,
// las noches por día de la semana y el origen de las reservas del mes.
import type { FilaReserva } from './sync';
import { origenes } from './analisis';
import { nochesOcupadas } from './indicadores';
import { resumenDelMes, type DatosResumen, type ResumenMes } from './resumen';

export type DatosModernos = {
  anio: number;
  facturado: number[]; // 12 meses del año del mes elegido (realizado + aprox.)
  facturadoAnterior: number[]; // 12 meses del año anterior
  futuroDesde: number; // índice del primer mes que es todo futuro (12 = ninguno)
  futuroDesdeAnterior: number; // lo mismo para el año anterior
  calor: number[][]; // [mes 0-11][día L..D] noches ocupadas, sumando las dos cabañas
  origen: Array<{ canal: string; noches: number }>;
  ultimos3: number[]; // facturado de los 3 meses que terminan en el elegido
};

const mm = (i: number) => String(i + 1).padStart(2, '0');

export function serieAnual(d: DatosResumen, anio: number): number[] {
  return Array.from({ length: 12 }, (_, i) => resumenDelMes(d, `${anio}-${mm(i)}`).totalMes);
}

// Noches ocupadas de un año por mes y día de la semana (lunes primero).
export function calorAnual(reservas: FilaReserva[], anio: number): number[][] {
  const calor = Array.from({ length: 12 }, () => Array<number>(7).fill(0));
  const ocupadas = nochesOcupadas(reservas);
  for (const noches of Object.values(ocupadas)) {
    for (const d of Array.from(noches)) {
      if (Number(d.slice(0, 4)) !== anio) continue;
      const dia = (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
      calor[Number(d.slice(5, 7)) - 1][dia] += 1;
    }
  }
  return calor;
}

export function datosModernos(d: DatosResumen, s: ResumenMes): DatosModernos {
  const anio = Number(s.mes.slice(0, 4));
  const mesElegido = Number(s.mes.slice(5)) - 1;
  const anioHoy = Number(d.hoy.slice(0, 4));
  const mesHoy = Number(d.hoy.slice(5, 7)) - 1;
  const facturado = serieAnual(d, anio);
  const facturadoAnterior = serieAnual(d, anio - 1);
  const desdeFuturo = (a: number) => (a < anioHoy ? 12 : a > anioHoy ? 0 : mesHoy + 1);
  const ultimos3 = [-2, -1, 0].map((k) => {
    const i = mesElegido + k;
    return i >= 0 ? (facturado[i] ?? 0) : (facturadoAnterior[12 + i] ?? 0);
  });
  return {
    anio,
    facturado,
    facturadoAnterior,
    futuroDesde: desdeFuturo(anio),
    futuroDesdeAnterior: desdeFuturo(anio - 1),
    calor: calorAnual(d.reservas, anio),
    origen: origenes(d.reservas, s.desde, s.hasta).map((o) => ({ canal: o.canal, noches: o.noches })).filter((o) => o.noches > 0),
    ultimos3,
  };
}
