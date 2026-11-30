# Facturación y recibos — diseño (prueba)

## Para qué
El dueño quiere ver cuánto facturó por día, semana o mes y emitir recibos simples. No es facturación legal. Es una **prueba**: los precios oficiales siguen en el prompt de Vapi; cuando la prueba esté bien se unifican en la tabla `Tarifas`.

## Objetivos
- Cargar cada semana en Airtable las reservas de hoy en adelante, tomadas de los calendarios de la web (Google Calendar + Booking, por cabaña).
- Página `/admin` con contraseña: gráfico de barras por día/semana/mes con **realizado**, **pre-reservas y futuras (aprox.)** y **cobrado**; totales del período y saldo pendiente.
- Emitir recibos desde `/admin` y guardarlos en Airtable.

## No objetivos
- No se modifica Vapi ni el workflow de n8n del bot.
- No es factura legal (AFIP).
- No se leen precios reales de Booking ni de Mercado Pago.

## Anti-objetivos
- Mostrar montos aproximados como facturación firme.
- Duplicar una reserva que aparece en dos fuentes.
- Exponer datos de huéspedes fuera de `/admin`.

## Enfoque elegido: A (desde la web)
- **A (elegido):** ruta `/api/sync-reservas` en el proyecto Next.js, que reutiliza la lectura de iCal de `lib/disponibilidad.ts`. Disparador semanal: GitHub Actions (cron gratis, queda en el repo) que llama la ruta con un secreto.
- B (descartado): workflow nuevo en n8n — habría que rehacer la lectura de iCal y no hay acceso a la API de n8n en esta sesión.

## Datos (Airtable, base `Cabanias`)
- `Tarifas` (ya creada): Temporada, Meses, Precio por noche (ARS). Precio = mes de check-in × noches (misma regla que Ellie).
- `Reservas calendario` (nueva): UID del evento iCal (clave única), Cabaña, Origen (Google / Booking), Huésped (título del evento de Google; vacío en Booking), Check-in, Check-out, Noches, Precio aprox. (ARS), Estado (`Futura` / `Realizada` / `Cancelada`), Última sincronización.
- `Recibos` (nueva): Número (REC-0001…), Fecha, Huésped, Cabaña, Check-in, Check-out, Total (ARS), Monto recibido (ARS), Saldo (fórmula), Vínculo a la reserva.
- `Appointments` (de Ellie, solo lectura): estados `confirmed` / `pending_payment` / `Canceled`.

## Sincronización semanal
1. Lee los iCal de cada cabaña y se queda con los eventos cuyo check-out es hoy o posterior.
2. Por cada evento: crea o actualiza la fila por UID y recalcula noches y precio aprox. con `Tarifas`.
3. Una fila `Futura` cuyo UID ya no está en el calendario pasa a `Cancelada`.
4. Filas con check-out pasado pasan a `Realizada` (no se vuelven a tocar).
5. Responde un resumen (creadas, actualizadas, canceladas).

## Reglas del reporte (calculadas con código)
- **Realizado:** noches ya pasadas de reservas no canceladas, a precio aprox. de `Tarifas`.
- **Pre-reservas y futuras (aprox.):** noches futuras + pre-reservas de los calendarios "pre-reservas cabaña1/2" (Airtable `pending_payment` queda como fuente alternativa desactivada). Una pre-reserva superpuesta con una reserva de la misma cabaña se cuenta una vez. Siempre rotulado "aprox.".
- **Cobrado:** suma de `Monto recibido` de `Recibos`, en la fecha del recibo.
- **Saldo pendiente:** total de reservas con recibo − cobrado.
- Agrupación por día, semana (lunes a domingo) o mes, en hora de Argentina.

## Recibo
Huésped, cabaña, fechas, total, monto recibido y saldo. Pie fijo: "Comprobante interno. No válido como factura." Se ve e imprime desde `/admin`.

## Seguridad
- `/admin` con contraseña (`ADMIN_PASSWORD` en Render), cookie de sesión firmada, `noindex` y fuera del sitemap.
- `/api/sync-reservas` solo responde con el header `SYNC_SECRET`.
- `AIRTABLE_TOKEN` solo del lado del servidor.

## Limitaciones conocidas
- Booking no distingue reserva de fecha bloqueada a mano: todo bloqueo de Booking cuenta como reserva.
- Una reserva de Ellie que también está en Google Calendar se cuenta una sola vez (se cruza por `eventId`).
- Si un evento de Google y un bloqueo de Booking son de la misma cabaña y se superponen en fechas, se cuenta una sola vez (gana Google, que trae el nombre). Así funciona tanto si el dueño copia las reservas de Booking a Google como si no.
- Montos de Booking y Google son aproximados (precio de lista, no lo cobrado real).

## Decisiones tomadas por el builder
- Disparador: GitHub Actions, lunes 06:00 ART.
- Gráfico: Recharts (biblioteca de React).
- Número de recibo correlativo REC-0001.
