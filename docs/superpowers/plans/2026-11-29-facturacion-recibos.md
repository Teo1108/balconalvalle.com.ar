# Facturación y recibos (prueba) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sincronizar semanalmente las reservas de los calendarios a Airtable y darle al dueño una página `/admin` con gráfico de facturación y emisión de recibos.

**Architecture:** Lógica pura y testeada en `lib/facturacion/*` (precios, eventos iCal, plan de sincronización, reporte). Un cliente REST mínimo de Airtable. Ruta `/api/sync-reservas` protegida por secreto, disparada por GitHub Actions. `/admin` protegido por contraseña con cookie firmada (jose, ya instalado) vía `middleware.ts`.

**Tech Stack:** Next.js 14 App Router, TypeScript, Airtable REST API, vitest 2.1.9 (nuevo, dev), recharts 2.15.4 (nuevo), jose (existente).

**Spec:** `docs/superpowers/specs/2026-11-29-facturacion-recibos-design.md`

## Global Constraints

- Base Airtable `app7ldgqpXnrsPbmD`. Tablas existentes: `Tarifas` (`tblQ7LXKYDdzXJGth`), `Appointments` (`tbl4SzJ2YhwNopydb`, solo lectura).
- No modificar Vapi, n8n, ni `Appointments`.
- Precio = precio por noche del **mes de check-in** × noches (regla de Ellie).
- Montos futuros y pre-reservas siempre rotulados **"aprox."**.
- Pie de recibo exacto: `Comprobante interno. No válido como factura.`
- Zona horaria: Argentina, UTC-3 fijo (reusar `todayAR()` de `lib/disponibilidad.ts`).
- Secretos solo en servidor: `AIRTABLE_TOKEN`, `SYNC_SECRET`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`.
- `/admin` y `/api/` fuera del índice: `Disallow` en `app/robots.ts` y `noindex` en `/admin`.
- Montos en ARS enteros. Formato `$99.900` (`Intl.NumberFormat('es-AR')`).

## Review Focus

- Un feed iCal caído durante la sincronización: no debe marcar como `Cancelada` las reservas de esa cabaña (abortar esa cabaña, no cancelar). → test en Task 3.
- Reserva que cruza de mes (28/7 → 3/8): todas las noches valen el precio de julio. → test en Task 1.
- Evento de Google y bloqueo de Booking superpuestos en la misma cabaña: se cuenta una vez. → test en Task 2.
- Más de 100 filas en Airtable (paginación) y escrituras de más de 10 registros (lotes de 10). → test en Task 2b (cliente).
- Contraseña de `/admin` incorrecta o cookie vencida: redirige a `/admin/login`, nunca muestra datos. → test en Task 5.

---

### Task 0: Tablas de Airtable y dependencias

**Files:**
- Create: `scripts/crear-tablas-facturacion.mjs`
- Modify: `package.json` (vitest, recharts, script `"test": "vitest run"`)
- Create: `vitest.config.ts` (alias `@` → raíz)

- [ ] **Step 1:** `npm i recharts@2.15.4 && npm i -D vitest@2.1.9`
- [ ] **Step 2:** Script que crea vía Meta API (lee `AIRTABLE_TOKEN` de `.env.local`) las tablas:
  - `Reservas calendario`: `UID` (singleLineText, primario), `Cabaña` (singleSelect: `cabana1`,`cabana2`), `Origen` (singleSelect: `Google`,`Booking`), `Huésped` (singleLineText), `Check-in` (date), `Check-out` (date), `Noches` (number), `Precio aprox (ARS)` (currency 0, `$`), `Estado` (singleSelect: `Futura`,`Realizada`,`Cancelada`), `Última sincronización` (dateTime, America/Argentina/Buenos_Aires).
  - `Recibos`: `Número` (singleLineText, primario), `Fecha` (date), `Huésped`, `Cabaña` (singleSelect igual), `Check-in`, `Check-out` (date), `Total (ARS)`, `Monto recibido (ARS)` (currency 0), `Reserva UID` (singleLineText).
  - Imprime los IDs; se guardan como constantes en `lib/facturacion/airtable.ts`.
- [ ] **Step 3:** Correrlo una vez: `node scripts/crear-tablas-facturacion.mjs` → imprime dos `tbl…`. Pedir OK al usuario antes (escribe en su Airtable).
- [ ] **Step 4:** `npm test` corre (0 tests) sin error. Commit `chore: tablas de facturación y deps de test/gráfico`.

### Task 1: Precios

**Files:** Create `lib/facturacion/tarifas.ts`, Test `lib/facturacion/tarifas.test.ts`

**Interfaces:**
- Produces: `type Tarifa = { temporada: string; meses: number[] /*1-12*/; precioNoche: number }`; `precioNoche(checkIn: string, tarifas: Tarifa[]): number`; `precioEstadia(checkIn: string, checkOut: string, tarifas: Tarifa[]): { noches: number; total: number }`; `noches(checkIn, checkOut): number`; `tarifaDesdeAirtable(fields): Tarifa` (mapea nombres de mes en español a 1-12).

- [ ] **Step 1: Tests**
  - `precioEstadia('2027-03-10','2027-03-12', T)` → `{ noches: 2, total: 159800 }`
  - `precioEstadia('2027-07-28','2027-08-03', T)` → `{ noches: 6, total: 599400 }` (todo a precio de julio)
  - `precioNoche('2027-11-01', T)` → `69900`
  - mes sin tarifa → lanza `Error` con el mes en el mensaje.
- [ ] **Step 2:** `npx vitest run lib/facturacion/tarifas.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** PASS. Commit `feat(facturacion): cálculo de precios por temporada`.

### Task 2: Eventos iCal con UID y deduplicación

**Files:** Modify `lib/disponibilidad.ts` (exportar `parseIcsEvents`; `parseIcsRanges` pasa a usarla), Create `lib/facturacion/eventos.ts`, Test `lib/facturacion/eventos.test.ts`

**Interfaces:**
- Produces: `type IcsEvent = { uid: string; summary: string; start: string; end: string }` y `parseIcsEvents(ics: string): IcsEvent[]` en `lib/disponibilidad.ts` (misma lógica de fechas/cancelados que hoy, más `UID` y `SUMMARY`).
- Produces: `type EventoCabana = IcsEvent & { cabana: 'cabana1'|'cabana2'; origen: 'Google'|'Booking' }`; `deduplicar(eventos: EventoCabana[]): EventoCabana[]` — si un `Booking` se superpone (`a.start < b.end && b.start < a.end`) con un `Google` de la misma cabaña, se descarta el de Booking.
- Produces: `leerEventosCabanas(): Promise<{ eventos: EventoCabana[]; cabanasFallidas: Array<'cabana1'|'cabana2'> }>` — usa `CABINS` (feeds en orden Google, Booking); una cabaña con algún feed caído va a `cabanasFallidas` y no aporta eventos.

- [ ] **Step 1: Tests** — `parseIcsEvents` con un VEVENT de Google (UID, SUMMARY, DTSTART;VALUE=DATE) y uno CANCELLED (excluido); `deduplicar` con Google 10→12 y Booking 10→12 misma cabaña → 1 evento Google; mismo par en cabañas distintas → 2; los tests existentes de disponibilidad (`/calendario`) siguen dando las mismas noches (assert `parseIcsRanges` == rangos de `parseIcsEvents`).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS + `npm run build` OK. Commit `feat(facturacion): eventos iCal con UID y deduplicación`.

### Task 2b: Cliente Airtable

**Files:** Create `lib/facturacion/airtable.ts`, Test `lib/facturacion/airtable.test.ts`

**Interfaces:**
- Produces: constantes `BASE_ID`, `TABLAS = { tarifas, appointments, reservas, recibos }`; `listar<T>(tabla: string): Promise<Array<{ id: string; fields: T }>>` (sigue `offset`); `crear(tabla, filas: object[]): Promise<void>` y `actualizar(tabla, filas: {id, fields}[]): Promise<void>` (lotes de 10, `typecast: true`). Lanza si falta `AIRTABLE_TOKEN`.

- [ ] **Step 1: Tests** con `fetch` mockeado (`vi.stubGlobal`): `listar` con dos páginas (offset) devuelve la unión; `crear` con 23 filas hace 3 POST (10,10,3).
- [ ] **Step 2–4:** FAIL → implementar → PASS. Commit `feat(facturacion): cliente REST de Airtable`.

### Task 3: Sincronización semanal

**Files:** Create `lib/facturacion/sync.ts`, `app/api/sync-reservas/route.ts`, `.github/workflows/sync-reservas.yml`, Test `lib/facturacion/sync.test.ts`

**Interfaces:**
- Consumes: Task 1 `precioEstadia`, Task 2 `leerEventosCabanas`, Task 2b `listar/crear/actualizar`.
- Produces: `type FilaReserva = { id?: string; uid: string; cabana; origen; huesped: string; checkIn: string; checkOut: string; noches: number; precio: number; estado: 'Futura'|'Realizada'|'Cancelada' }`.
- Produces: `planificarSync(existentes: FilaReserva[], eventos: EventoCabana[], hoy: string, tarifas: Tarifa[], cabanasFallidas: string[]): { crear: FilaReserva[]; actualizar: FilaReserva[] }` (pura).
- Produces: `ejecutarSync(): Promise<{ creadas: number; actualizadas: number; canceladas: number; realizadas: number; cabanasFallidas: string[] }>`.

Reglas de `planificarSync`: solo eventos con `checkOut > hoy`; UID nuevo → crear `Futura`; UID existente `Futura` con cambio de fechas/huésped → actualizar con precio recalculado; existente `Futura` con `checkOut <= hoy` → `Realizada`; existente `Futura` con `checkOut > hoy` cuyo UID no está → `Cancelada`, **salvo** que su cabaña esté en `cabanasFallidas`; `Realizada`/`Cancelada` no se tocan. `huesped` = `summary` si origen Google, `''` si Booking.

- [ ] **Step 1: Tests** de `planificarSync`: crea nueva; recalcula precio al cambiar fechas; marca Realizada; marca Cancelada; **no** cancela si la cabaña falló; no toca Realizada.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Ruta `POST /api/sync-reservas`: 401 si `x-sync-secret` ≠ `SYNC_SECRET`; si no, `ejecutarSync()` y JSON del resumen; `export const dynamic = 'force-dynamic'`.
- [ ] **Step 6:** Workflow GitHub Actions: `cron: '0 9 * * 1'` (lunes 06:00 ART) + `workflow_dispatch`; `curl -fsS -X POST -H "x-sync-secret: ${{ secrets.SYNC_SECRET }}" https://balconalvalle.com.ar/api/sync-reservas`.
- [ ] **Step 7:** Prueba local: `npm run dev` y `curl -X POST -H "x-sync-secret: $SYNC_SECRET" localhost:3000/api/sync-reservas` → resumen con `creadas > 0`; revisar filas en Airtable. Commit `feat(facturacion): sincronización semanal de reservas`.

### Task 4: Reporte

**Files:** Create `lib/facturacion/reporte.ts`, Test `lib/facturacion/reporte.test.ts`

**Interfaces:**
- Consumes: `FilaReserva`, `precioNoche`.
- Produces: `type Agrupacion = 'dia'|'semana'|'mes'`; `type FilaRecibo = { id?: string; numero: string; fecha: string; huesped: string; cabana: string; checkIn: string; checkOut: string; total: number; recibido: number; reservaUid: string }`; `type PreReserva = { eventId: string; checkIn: string; checkOut: string }` (de `Appointments` con estado `pending_payment`).
- Produces: `armarReporte(p: { reservas: FilaReserva[]; preReservas: PreReserva[]; recibos: FilaRecibo[]; tarifas: Tarifa[]; desde: string; hasta: string; agrupacion: Agrupacion; hoy: string }): { barras: Array<{ clave: string; realizado: number; aprox: number; cobrado: number }>; totales: { realizado: number; aprox: number; cobrado: number; saldoPendiente: number } }`.

Reglas: cada noche de una reserva no `Cancelada` vale `precioNoche(checkIn)` y cae en el balde de su fecha; noche `< hoy` → `realizado`, `>= hoy` → `aprox`. Pre-reservas cuyo `eventId` no aparece en ningún `uid` de reservas (UID Google = `eventId@google.com`) suman a `aprox`. `cobrado` por `fecha` del recibo. Semana = lunes; clave `YYYY-MM-DD` (día/semana) o `YYYY-MM`. `saldoPendiente` = Σ por `reservaUid` de (`total` del último recibo − Σ `recibido`), mínimo 0.

- [ ] **Step 1: Tests:** reserva 3 noches cruzando hoy reparte realizado/aprox; agrupación semanal arranca en lunes; reserva `Cancelada` no suma; pre-reserva ya presente en calendario no se duplica; dos recibos de la misma reserva (seña + resto) → saldo 0.
- [ ] **Step 2–4:** FAIL → implementar → PASS. Commit `feat(facturacion): cálculo del reporte`.

### Task 5: Acceso a /admin

**Files:** Create `lib/admin-auth.ts`, `middleware.ts`, `app/admin/login/page.tsx`, `app/admin/layout.tsx` (metadata `robots: { index: false }`); Modify `app/robots.ts` (`disallow: ['/admin', '/api/']`); Test `lib/admin-auth.test.ts`

**Interfaces:**
- Produces: `crearSesion(): Promise<string>` (JWT HS256 con `ADMIN_SESSION_SECRET`, vence 30 días); `sesionValida(token?: string): Promise<boolean>`; cookie `admin_session` (httpOnly, secure, sameSite lax). Login = server action que compara `ADMIN_PASSWORD` con `timingSafeEqual`.
- `middleware.ts` con `matcher: ['/admin/:path*']`, excluye `/admin/login`, redirige si `!sesionValida`.

- [ ] **Step 1: Tests:** token recién creado es válido; token firmado con otro secreto inválido; `undefined` inválido.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Manual: `/admin` sin cookie → redirige a `/admin/login`; clave mala → mensaje de error; clave buena → entra. `curl -s localhost:3000/robots.txt` muestra los `Disallow`. Commit `feat(admin): acceso con contraseña`.

### Task 6: Página /admin (gráfico, totales, recibos)

**Files:** Create `app/admin/page.tsx`, `components/admin/grafico-facturacion.tsx` (client, recharts `BarChart` con 3 `Bar`), `app/admin/acciones.ts` (server actions), `app/admin/recibos/[numero]/page.tsx` (recibo imprimible), `lib/facturacion/recibos.ts`, Test `lib/facturacion/recibos.test.ts`

**Interfaces:**
- Consumes: `listar`, `crear`, `armarReporte`, `TABLAS`.
- Produces: `siguienteNumero(existentes: string[]): string` (`REC-0001`, `REC-0002`…); server action `emitirRecibo(form: FormData)` (campos: `reservaUid`, `recibido`, `fecha`) que copia huésped/cabaña/fechas/total desde la reserva, crea la fila y redirige al recibo.

- [ ] **Step 1: Tests** `siguienteNumero([])` → `REC-0001`; `siguienteNumero(['REC-0009','REC-0010'])` → `REC-0011`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Página: selector Día/Semana/Mes y rango (query params `agrupacion`, `desde`, `hasta`; default mes actual ±3 meses); gráfico con leyenda "Realizado", "Pre-reservas y futuras (aprox.)", "Cobrado"; tarjetas de totales con "aprox." en la de futuras; tabla de próximas reservas con botón "Emitir recibo" (formulario con monto y fecha).
- [ ] **Step 6:** Recibo: huésped, cabaña, check-in/out, total, monto recibido, saldo, número y fecha; pie exacto `Comprobante interno. No válido como factura.`; botón imprimir (`window.print`, CSS `@media print` sin navegación).
- [ ] **Step 7:** Verificación: `npm test` todo PASS, `npx tsc --noEmit` y `npm run build` OK; manual con datos reales: emitir un recibo de prueba, verlo en Airtable, borrarlo a mano después.
- [ ] **Step 8:** Commit `feat(admin): reporte de facturación y recibos`.

### Task 7: Puesta en producción

- [ ] **Step 1:** El usuario carga en Render: `AIRTABLE_TOKEN`, `SYNC_SECRET`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` (generar con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Y en GitHub → Settings → Secrets: `SYNC_SECRET`.
- [ ] **Step 2:** Push; esperar despliegue; correr el workflow a mano (`workflow_dispatch`) y verificar el resumen en el log de Actions.
- [ ] **Step 3:** Entrar a `https://balconalvalle.com.ar/admin` y verificar gráfico con datos.
