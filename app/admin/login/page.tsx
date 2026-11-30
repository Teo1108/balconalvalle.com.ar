import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { claveCorrecta, COOKIE_SESION, crearSesion, DURACION_SESION_S } from '@/lib/admin-auth';

async function ingresar(form: FormData) {
  'use server';
  if (!claveCorrecta(String(form.get('clave') ?? ''))) {
    // Frena los intentos por fuerza bruta.
    await new Promise((r) => setTimeout(r, 1500));
    redirect('/admin/login?error=1');
  }
  cookies().set(COOKIE_SESION, await crearSesion(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/admin',
    maxAge: DURACION_SESION_S,
  });
  redirect('/admin');
}

export default function LoginPage({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form action={ingresar} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-2xl font-bold">Administración</h1>
        <label className="block text-sm font-medium" htmlFor="clave">Contraseña</label>
        <input
          id="clave"
          name="clave"
          type="password"
          required
          autoFocus
          className="w-full rounded-lg border border-valle-sand px-3 py-2"
        />
        {searchParams.error && <p className="text-sm text-red-700">Contraseña incorrecta.</p>}
        <button type="submit" className="w-full rounded-full bg-valle-brown py-2 font-semibold text-valle-cream">
          Entrar
        </button>
      </form>
    </main>
  );
}
