// Se ejecuta cuando arranca una instancia del servidor en Vercel (producción).
// Espera unos minutos a que la versión nueva esté sirviendo tráfico y
// después avisa a Bing por IndexNow.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.VERCEL_ENV !== 'production') return; // solo en producción (Vercel), no en previews ni local

  const { submitIndexNow } = await import('./lib/indexnow');
  setTimeout(() => {
    void submitIndexNow();
  }, 3 * 60 * 1000);
}
