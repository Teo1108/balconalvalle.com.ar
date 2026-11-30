import { timingSafeEqual } from 'node:crypto';
import { ejecutarSync } from '@/lib/facturacion/sync';
import { submitIndexNow } from '@/lib/indexnow';

export const dynamic = 'force-dynamic';

function secretoValido(recibido: string | null): boolean {
  const esperado = process.env.SYNC_SECRET;
  if (!esperado || !recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Lo llama GitHub Actions todos los días (ver .github/workflows/sync-reservas.yml).
export async function POST(req: Request) {
  if (!secretoValido(req.headers.get('x-sync-secret'))) {
    return Response.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    // ?historial=1 → carga única de las estadías pasadas.
    const historial = new URL(req.url).searchParams.get('historial') === '1';
    const resumen = await ejecutarSync({ historial });
    console.log('[sync-reservas]', resumen);
    // Los lunes, de paso, avisa a Bing (IndexNow) que revise el sitio.
    const esLunes = new Date(Date.now() - 3 * 60 * 60 * 1000).getUTCDay() === 1;
    if (esLunes) await submitIndexNow();
    return Response.json(resumen);
  } catch (err) {
    console.error('[sync-reservas] error:', err);
    return Response.json({ error: 'Falló la sincronización' }, { status: 500 });
  }
}
