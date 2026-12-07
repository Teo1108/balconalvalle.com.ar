import { NextResponse } from 'next/server';
import { leerTarifas } from '@/lib/facturacion/sync';
import { desglosePrecio, textoTarifas, type Tarifa } from '@/lib/facturacion/tarifas';

// Precios desde la tabla Tarifas de Airtable (se editan en /admin?tab=precios).
// POST: herramienta "Precio" de Ellie (Vapi). Sin fechas → lista de precios
//       por noche; con fechas → total con desglose, noche por noche.
// GET ?desde&hasta: total en JSON para BookSlot (n8n).
export const dynamic = 'force-dynamic';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechasValidas = (desde: string, hasta: string) => FECHA.test(desde) && FECHA.test(hasta) && hasta > desde;

type ToolCall = { id: string; function?: { arguments?: unknown } };

function argumentos(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string') return (raw ?? {}) as Record<string, unknown>;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

function responderEllie(args: Record<string, unknown>, tarifas: Tarifa[]): string {
  const desde = String(args.desde ?? '').trim();
  const hasta = String(args.hasta ?? '').trim();
  if (!desde && !hasta) return textoTarifas(tarifas);
  if (!fechasValidas(desde, hasta)) {
    return 'Error: pasá desde y hasta con formato AAAA-MM-DD, con hasta posterior a desde.';
  }
  try {
    return desglosePrecio(desde, hasta, tarifas).texto;
  } catch {
    return 'No tengo el precio para esas fechas: ofrecé el WhatsApp 11 2030 9393.';
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const lista: ToolCall[] = body?.message?.toolCallList ?? [];
  const tarifas = await leerTarifas();
  const results = lista.map((tc) => ({ toolCallId: tc.id, result: responderEllie(argumentos(tc.function?.arguments), tarifas) }));
  return NextResponse.json({ results });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const desde = (url.searchParams.get('desde') ?? '').slice(0, 10);
  const hasta = (url.searchParams.get('hasta') ?? '').slice(0, 10);
  if (!fechasValidas(desde, hasta)) {
    return NextResponse.json({ error: 'desde y hasta con formato AAAA-MM-DD, hasta posterior a desde' }, { status: 400 });
  }
  try {
    return NextResponse.json(desglosePrecio(desde, hasta, await leerTarifas()));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
}
