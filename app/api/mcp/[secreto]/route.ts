// Conector MCP para Claude (solo lectura). La URL lleva un secreto:
//   https://balconalvalle.com.ar/api/mcp/<MCP_SECRET>
// claude.ai no permite cabeceras propias en conectores, así que la URL es la credencial.
import { timingSafeEqual } from 'node:crypto';
import { todayAR } from '@/lib/disponibilidad';
import { leerGastos, leerRegistroPreReservas } from '@/lib/facturacion/datos-analisis';
import { leerPreReservas, leerRecibos } from '@/lib/facturacion/recibos';
import { conPrecioDeNota } from '@/lib/facturacion/precio-nota';
import { conUsdEstimado } from '@/lib/facturacion/convertir-usd';
import { dolarDeHoy } from '@/lib/facturacion/dolar-historico';
import { leerReservas, leerTarifas } from '@/lib/facturacion/sync';
import { manejarMensaje, type Datos } from '@/lib/mcp/servidor';

export const dynamic = 'force-dynamic';

function secretoValido(recibido: string): boolean {
  const esperado = process.env.MCP_SECRET;
  if (!esperado || esperado.length < 32) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function cargarDatos(): Promise<Datos> {
  const hoy = todayAR();
  const [reservas, preReservas, recibos, tarifas, registroPreReservas, gastos, dolar] = await Promise.all([
    leerReservas().then(conPrecioDeNota),
    leerPreReservas(),
    leerRecibos(),
    leerTarifas(),
    leerRegistroPreReservas(),
    leerGastos(),
    dolarDeHoy(hoy),
  ]);
  return { hoy, reservas: conUsdEstimado(reservas, hoy, dolar), preReservas, recibos, tarifas, registroPreReservas, gastos };
}

const noEncontrado = () => new Response('Not found', { status: 404 });

export async function POST(req: Request, { params }: { params: { secreto: string } }) {
  if (!secretoValido(params.secreto)) return noEncontrado();

  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } }, { status: 400 });
  }

  // Los datos se leen una sola vez por pedido, y solo si una herramienta los necesita.
  let datos: Promise<Datos> | undefined;
  const cargar = () => (datos ??= cargarDatos());

  const mensajes = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
  const respuestas = (await Promise.all(mensajes.map((m) => manejarMensaje(m as Record<string, never>, cargar)))).filter(
    (r) => r !== null,
  );

  // Solo notificaciones: se aceptan sin cuerpo.
  if (respuestas.length === 0) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(cuerpo) ? respuestas : respuestas[0], {
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

// Sin sesiones ni streaming: el resto de los métodos no se usan.
export async function GET(_req: Request, { params }: { params: { secreto: string } }) {
  if (!secretoValido(params.secreto)) return noEncontrado();
  return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
}

export async function DELETE(_req: Request, { params }: { params: { secreto: string } }) {
  if (!secretoValido(params.secreto)) return noEncontrado();
  return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
}
