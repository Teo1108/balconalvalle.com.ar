// Aviso por Telegram cuando alguien empieza a chatear con Ellie.
// Un solo aviso por conversación (en el primer mensaje). No avisa cuando la
// prueba el dueño: con la sesión del admin abierta o con la clave al principio.

export const CLAVE_PRUEBA = '#prueba';

// Copia de la sesión del admin que solo viaja a /api/chat. Tiene otro nombre
// porque Next guarda una sola cookie por nombre: con el mismo, pisaba la del admin.
export const COOKIE_CHAT = 'admin_chat';

// Saca la clave del principio del mensaje (sin importar mayúsculas).
export function quitarClave(input: string): { texto: string; esPrueba: boolean } {
  const t = input.trimStart();
  if (t.toLowerCase().startsWith(CLAVE_PRUEBA)) {
    return { texto: t.slice(CLAVE_PRUEBA.length).trim(), esPrueba: true };
  }
  return { texto: input, esPrueba: false };
}

export function debeAvisar(o: { primerMensaje: boolean; esPrueba: boolean; esDueno: boolean }): boolean {
  return o.primerMensaje && !o.esPrueba && !o.esDueno;
}

export function textoAviso(mensaje: string): string {
  const corto = mensaje.length > 300 ? `${mensaje.slice(0, 300)}…` : mensaje;
  return `💬 Alguien está chateando con Ellie:\n"${corto}"`;
}

export async function avisarTelegram(texto: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: texto }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error('[aviso-ellie] telegram', res.status);
  } catch {
    console.error('[aviso-ellie] telegram no responde');
  }
}
