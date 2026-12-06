import { NextResponse } from 'next/server';
import { leerTarifas } from '@/lib/facturacion/sync';
import { desglosePrecio } from '@/lib/facturacion/tarifas';

// Herramienta "Precio" de Ellie (Vapi): calcula el total con las tarifas de
// Airtable, noche por noche, para que Ellie no haga cuentas.
export const dynamic = 'force-dynamic';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

type ToolCall = { id: string; function?: { arguments?: unknown } };

function calcular(args: Record<string, unknown>, tarifas: Awaited<ReturnType<typeof leerTarifas>>): string {
  const desde = String(args.desde ?? '');
  const hasta = String(args.hasta ?? '');
  if (!FECHA.test(desde) || !FECHA.test(hasta) || hasta <= desde) {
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
  const results = lista.map((tc) => {
    const raw = tc.function?.arguments;
    const args = typeof raw === 'string' ? JSON.parse(raw || '{}') : ((raw ?? {}) as Record<string, unknown>);
    return { toolCallId: tc.id, result: calcular(args, tarifas) };
  });
  return NextResponse.json({ results });
}
