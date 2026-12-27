// Sesión de /admin: cookie con un JWT firmado (HS256). Funciona en el
// middleware (edge), por eso no usa node:crypto.
import { jwtVerify, SignJWT } from 'jose';

export const COOKIE_SESION = 'admin_session';
const DURACION_SESION_S = 12 * 60 * 60; // 12 horas

// Claves incorrectas permitidas por IP: 5 por día (un ingreso correcto pone la cuenta en cero).
export const LIMITES_LOGIN = [{ max: 5, windowMs: 24 * 60 * 60 * 1000 }];

// La firma incluye la clave: al cambiar ADMIN_PASSWORD se cierran todas las sesiones.
function secreto(): Uint8Array | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  const clave = process.env.ADMIN_PASSWORD;
  return s && s.length >= 32 && clave ? new TextEncoder().encode(`${s}\n${clave}`) : null;
}

export async function crearSesion(): Promise<string> {
  const key = secreto();
  if (!key) throw new Error('Falta ADMIN_SESSION_SECRET (mínimo 32 caracteres) o ADMIN_PASSWORD');
  return new SignJWT({ rol: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${DURACION_SESION_S}s`)
    .sign(key);
}

export async function sesionValida(token?: string): Promise<boolean> {
  const key = secreto();
  if (!key || !token) return false;
  try {
    await jwtVerify(token, key, { algorithms: ['HS256'] });
    return true;
  } catch {
    return false;
  }
}

// Comparación en tiempo constante (no corta en la primera diferencia).
export function claveCorrecta(intento: string): boolean {
  const clave = process.env.ADMIN_PASSWORD;
  if (!clave) return false;
  const a = new TextEncoder().encode(intento);
  const b = new TextEncoder().encode(clave);
  let diferencia = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diferencia |= (a[i] ?? 0) ^ b[i];
  return diferencia === 0;
}
