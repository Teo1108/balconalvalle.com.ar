// Servidor MCP (Model Context Protocol) de solo lectura para consultar los datos
// de /admin desde Claude. Lógica pura: recibe un mensaje JSON-RPC y los datos;
// la ruta HTTP (app/api/mcp/[secreto]/route.ts) solo lo envuelve.
import { CABIN_IDS, type CabinId } from '@/lib/disponibilidad';
import {
  anticipacionPorTemporada,
  ganancia,
  origenes,
  resumenPreReservas,
  type FilaGasto,
  type FilaPreReserva,
} from '@/lib/facturacion/analisis';
import { comparacionAnual, estadiaPromedio, huecos, nochesLibres, ocupacionPorMes } from '@/lib/facturacion/indicadores';
import { armarReporte, type Agrupacion, type FilaRecibo, type PreReserva } from '@/lib/facturacion/reporte';
import type { FilaReserva } from '@/lib/facturacion/sync';
import type { Tarifa } from '@/lib/facturacion/tarifas';

export type Datos = {
  hoy: string;
  tarifas: Tarifa[];
  reservas: FilaReserva[];
  preReservas: PreReserva[];
  recibos: FilaRecibo[];
  registroPreReservas: FilaPreReserva[];
  gastos: FilaGasto[];
};

type MensajeJsonRpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
type Respuesta = { jsonrpc: '2.0'; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const VERSIONES = ['2025-06-18', '2025-03-26', '2024-11-05'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

class ErrorDeArgumentos extends Error {}

// --- Argumentos comunes ---

const PROP_FECHAS = {
  desde: { type: 'string', description: 'Fecha inicial AAAA-MM-DD. Por defecto, el primer día del mes actual.' },
  hasta: { type: 'string', description: 'Fecha final AAAA-MM-DD (incluida). Por defecto, el último día del mes actual.' },
  cabana: { type: 'string', enum: CABIN_IDS, description: 'Filtrar por cabaña (la Cabaña 3 existe desde el 2027-01-01). Sin este campo: todas.' },
};

function fechasYCabana(args: Record<string, unknown>, hoy: string) {
  const [y, m] = hoy.split('-').map(Number);
  const desde = args.desde ?? `${hoy.slice(0, 8)}01`;
  const hasta = args.hasta ?? new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  if (typeof desde !== 'string' || !FECHA.test(desde) || typeof hasta !== 'string' || !FECHA.test(hasta)) {
    throw new ErrorDeArgumentos('Las fechas tienen que tener el formato AAAA-MM-DD, por ejemplo 2026-01-31.');
  }
  if (desde > hasta) throw new ErrorDeArgumentos('"desde" tiene que ser anterior o igual a "hasta".');
  const cabana = args.cabana;
  if (cabana !== undefined && !CABIN_IDS.includes(cabana as CabinId)) {
    throw new ErrorDeArgumentos('"cabana" tiene que ser "cabana1", "cabana2" o "cabana3".');
  }
  return { desde, hasta, cabana: cabana as CabinId | undefined };
}

function agrupacionDe(args: Record<string, unknown>): Agrupacion {
  const a = args.agrupacion ?? 'mes';
  if (a !== 'dia' && a !== 'semana' && a !== 'mes') throw new ErrorDeArgumentos('"agrupacion" tiene que ser "dia", "semana" o "mes".');
  return a;
}

// --- Herramientas ---

type Herramienta = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  ejecutar: (args: Record<string, unknown>, d: Datos) => unknown;
};

const HERRAMIENTAS: Herramienta[] = [
  {
    name: 'facturacion',
    title: 'Facturación',
    description:
      'Facturación de las cabañas en un período: realizado (noches ya pasadas), aprox. (noches futuras y pre-reservas, pueden cancelarse) y cobrado (recibos), agrupado por día, semana o mes, con totales y saldo pendiente. Montos en pesos calculados con la tabla de tarifas (o el monto en pesos cargado a mano); las reservas con monto real en dólares y sin pesos van aparte en realizadoUsd y aproxUsd, sin convertir.',
    inputSchema: {
      type: 'object',
      properties: { ...PROP_FECHAS, agrupacion: { type: 'string', enum: ['dia', 'semana', 'mes'], description: 'Agrupar por día, semana o mes. Por defecto: mes.' } },
    },
    ejecutar: (args, d) => {
      const { desde, hasta, cabana } = fechasYCabana(args, d.hoy);
      const agrupacion = agrupacionDe(args);
      const r = armarReporte({ reservas: d.reservas, preReservas: d.preReservas, recibos: d.recibos, tarifas: d.tarifas, desde, hasta, agrupacion, hoy: d.hoy, cabana });
      return { desde, hasta, cabana: cabana ?? 'todas', agrupacion, moneda: 'ARS (campos *Usd en dólares)', ...r };
    },
  },
  {
    name: 'ocupacion',
    title: 'Ocupación',
    description:
      'Ocupación de las cabañas: % de noches ocupadas sobre las noches del período (total y por día/semana/mes y cabaña), estadía promedio, noches libres en los próximos 30 días y huecos sueltos de 1 o 2 noches entre reservas.',
    inputSchema: {
      type: 'object',
      properties: { ...PROP_FECHAS, agrupacion: { type: 'string', enum: ['dia', 'semana', 'mes'], description: 'Agrupar por día, semana o mes. Por defecto: mes.' } },
    },
    ejecutar: (args, d) => {
      const { desde, hasta, cabana } = fechasYCabana(args, d.hoy);
      const agrupacion = agrupacionDe(args);
      const o = ocupacionPorMes({ reservas: d.reservas, desde, hasta, cabana, agrupacion });
      const libres = nochesLibres(d.reservas, d.hoy);
      return {
        desde,
        hasta,
        cabana: cabana ?? 'todas',
        total: o.total,
        periodos: o.meses.map(({ mes, ...pct }) => ({ periodo: mes, ...pct })), // null: la cabaña todavía no existía
        estadiaPromedio: estadiaPromedio(d.reservas, desde, hasta, cabana),
        nochesLibresProximos30Dias: Object.fromEntries(Object.entries(libres).map(([c, l]) => [c, l.length])),
        huecos: huecos(d.reservas, d.hoy).filter((h) => !cabana || h.cabana === cabana),
      };
    },
  },
  {
    name: 'reservas',
    title: 'Reservas del período',
    description:
      'Lista de reservas con al menos una noche en el período: cabaña, huésped, fechas, noches, precio aprox. (tarifas), montos reales cobrados en pesos (montoArs) y dólares (montoUsd) si se cargaron, estado (Futura/Realizada), origen y notas del calendario.',
    inputSchema: { type: 'object', properties: PROP_FECHAS },
    ejecutar: (args, d) => {
      const { desde, hasta, cabana } = fechasYCabana(args, d.hoy);
      const reservas = d.reservas
        .filter((r) => r.estado !== 'Cancelada' && (!cabana || r.cabana === cabana) && r.checkIn <= hasta && r.checkOut > desde)
        .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
        .map((r) => ({
          cabana: r.cabana,
          huesped: r.huesped || `(reserva de ${r.origen})`,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          noches: r.noches,
          precioAproxArs: r.precio,
          ...(r.montoArs !== undefined ? { montoArs: r.montoArs } : {}),
          ...(r.montoUsd !== undefined ? { montoUsd: r.montoUsd } : {}),
          estado: r.estado,
          origen: r.origen,
          ...(r.descripcion ? { notas: r.descripcion } : {}),
        }));
      return { desde, hasta, cabana: cabana ?? 'todas', cantidad: reservas.length, reservas };
    },
  },
  {
    name: 'origen',
    title: 'Origen de las reservas',
    description:
      'De dónde vienen las noches del período (las estadías que cruzan el período cuentan solo las noches de adentro): Booking, Ellie (recepcionista virtual), Despegar o directo, con reservas, noches y facturado aprox. de cada canal; anticipación promedio por temporada; y pre-reservas pagadas o vencidas sin pagar.',
    inputSchema: { type: 'object', properties: PROP_FECHAS },
    ejecutar: (args, d) => {
      const { desde, hasta, cabana } = fechasYCabana(args, d.hoy);
      const registro = d.registroPreReservas.filter((p) => (!cabana || p.cabana === cabana) && p.checkIn >= desde && p.checkIn <= hasta);
      return {
        desde,
        hasta,
        cabana: cabana ?? 'todas',
        canales: origenes(d.reservas, desde, hasta, cabana),
        anticipacionPorTemporada: anticipacionPorTemporada(d.reservas, d.tarifas, desde, hasta, cabana),
        preReservas: resumenPreReservas(registro),
      };
    },
  },
  {
    name: 'gastos',
    title: 'Gastos y ganancia',
    description:
      'Gastos cargados del período por categoría y ganancia aproximada: facturado realizado menos gastos, y cobrado menos gastos. Con filtro de cabaña, los gastos compartidos ("Ambas", todas las cabañas) se reparten entre las cabañas abiertas en la fecha del gasto.',
    inputSchema: { type: 'object', properties: PROP_FECHAS },
    ejecutar: (args, d) => {
      const { desde, hasta, cabana } = fechasYCabana(args, d.hoy);
      const r = armarReporte({ reservas: d.reservas, preReservas: d.preReservas, recibos: d.recibos, tarifas: d.tarifas, desde, hasta, agrupacion: 'mes', hoy: d.hoy, cabana });
      return {
        desde,
        hasta,
        cabana: cabana ?? 'todas',
        ...ganancia({ gastos: d.gastos, facturado: r.totales.realizado, cobrado: r.totales.cobrado, desde, hasta, cabana }),
      };
    },
  },
  {
    name: 'comparacion_anual',
    title: 'Comparación con el año anterior',
    description: 'Mes por mes: noches ocupadas y facturado de un año contra el año anterior. Facturado en pesos (precio de lista aprox.); las reservas con monto real en dólares y sin pesos van aparte en facturadoUsd*, sin convertir.',
    inputSchema: {
      type: 'object',
      properties: {
        anio: { type: 'integer', description: 'Año a comparar con el anterior. Por defecto, el año actual.' },
        cabana: PROP_FECHAS.cabana,
      },
    },
    ejecutar: (args, d) => {
      const anio = args.anio ?? Number(d.hoy.slice(0, 4));
      if (typeof anio !== 'number' || !Number.isInteger(anio) || anio < 2000 || anio > 2100) {
        throw new ErrorDeArgumentos('"anio" tiene que ser un año, por ejemplo 2026.');
      }
      const { cabana } = fechasYCabana({ cabana: args.cabana }, d.hoy);
      return { anio, anioAnterior: anio - 1, cabana: cabana ?? 'todas', meses: comparacionAnual(d.reservas, anio, cabana) };
    },
  },
];

const INSTRUCCIONES =
  'Datos de Balcón al Valle Grande (cabañas en Valle Grande, San Rafael, Mendoza): facturación, ocupación, reservas, origen, gastos y comparación anual. ' +
  'Solo lectura. Montos en pesos argentinos salvo los campos montoUsd. Los montos "aprox." salen de la tabla de tarifas; las noches futuras y pre-reservas pueden cancelarse. ' +
  'Cuando el usuario pida un gráfico, usá estos datos para armarlo.';

// --- Despacho JSON-RPC ---

export async function manejarMensaje(msg: MensajeJsonRpc, cargar: () => Promise<Datos>): Promise<Respuesta | null> {
  // Las notificaciones (sin id) no se responden.
  if (msg.id === undefined) return null;
  const id = msg.id;
  const ok = (result: unknown): Respuesta => ({ jsonrpc: '2.0', id, result });
  const error = (code: number, message: string): Respuesta => ({ jsonrpc: '2.0', id, error: { code, message } });

  switch (msg.method) {
    case 'initialize': {
      const pedida = msg.params?.protocolVersion;
      return ok({
        protocolVersion: typeof pedida === 'string' && VERSIONES.includes(pedida) ? pedida : VERSIONES[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'balcon-al-valle', title: 'Balcón al Valle — administración', version: '1.0.0' },
        instructions: INSTRUCCIONES,
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({
        tools: HERRAMIENTAS.map(({ name, title, description, inputSchema }) => ({
          name,
          title,
          description,
          inputSchema,
          annotations: { readOnlyHint: true, openWorldHint: false },
        })),
      });
    case 'tools/call': {
      const nombre = msg.params?.name;
      const herramienta = HERRAMIENTAS.find((h) => h.name === nombre);
      if (!herramienta) return error(-32602, `Herramienta desconocida: ${String(nombre)}`);
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const resultado = herramienta.ejecutar(args, await cargar());
        return ok({ content: [{ type: 'text', text: JSON.stringify(resultado) }], structuredContent: resultado });
      } catch (err) {
        if (err instanceof ErrorDeArgumentos) return ok({ content: [{ type: 'text', text: err.message }], isError: true });
        console.error('[mcp] error en', nombre, err);
        return ok({ content: [{ type: 'text', text: 'No se pudieron leer los datos en este momento. Probá de nuevo en un rato.' }], isError: true });
      }
    }
    default:
      return error(-32601, `Método no soportado: ${String(msg.method)}`);
  }
}
