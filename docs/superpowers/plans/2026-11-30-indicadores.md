# Indicadores de ocupación + historial Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar en `/admin` ocupación %, noches libres, huecos y estadía promedio, y permitir una carga única del historial de reservas.

**Architecture:** Funciones puras en `lib/facturacion/indicadores.ts` sobre `FilaReserva[]`; `planificarSync` gana un modo historial; `/admin` agrega una sección con un gráfico de ocupación (recharts).

**Tech Stack:** Next.js 14, TypeScript, vitest, recharts (ya instalados).

**Spec:** `docs/superpowers/specs/2026-11-30-indicadores-design.md`

## Global Constraints

- Solo reservas con `estado !== 'Cancelada'`. Respetar filtro `cabana` y rango `desde`/`hasta` de `/admin`.
- Noches, no días: reserva 10→12 ocupa 10 y 11.
- Cabañas: `cabana1`, `cabana2` (tipo `CabinId`).
- Nada se publica ni se despliega sin pedido explícito. La carga de historial en Airtable requiere OK explícito.

## Review Focus

- Reserva que cruza el borde del rango o del mes: solo cuentan las noches dentro. → test Task 1.
- Reservas superpuestas en la misma cabaña (datos sucios): una noche no cuenta dos veces. → test Task 1.
- Hueco al final del horizonte sin reserva posterior: no es hueco. → test Task 1.
- Historial: evento pasado ya existente como Futura pasa a Realizada, no se duplica. → test Task 2.

---

### Task 1: Indicadores

**Files:** Create `lib/facturacion/indicadores.ts`, Test `lib/facturacion/indicadores.test.ts`

**Interfaces:**
- Consumes: `FilaReserva` (`lib/facturacion/sync.ts`), `CabinId`.
- Produces:
  - `ocupacionPorMes(p: { reservas: FilaReserva[]; desde: string; hasta: string; cabana?: CabinId }): { meses: Array<{ mes: string; cabana1: number; cabana2: number }>; total: number }` — porcentajes 0–100 con 1 decimal; `total` = noches ocupadas / noches disponibles del período (de las cabañas consideradas).
  - `nochesLibres(reservas: FilaReserva[], hoy: string, dias = 30): Record<CabinId, string[]>` — noches de `hoy` a `hoy+dias-1` sin reserva.
  - `huecos(reservas: FilaReserva[], hoy: string, dias = 90, maxNoches = 2): Array<{ cabana: CabinId; desde: string; hasta: string; noches: number }>` — tramos libres entre el check-out de una reserva y el check-in de la siguiente de la misma cabaña, dentro de `[hoy, hoy+dias)`, de 1 a `maxNoches` noches.
  - `estadiaPromedio(reservas: FilaReserva[], desde: string, hasta: string, cabana?: CabinId): number` — promedio de `noches` con check-in en el rango, 1 decimal; 0 si no hay.

- [ ] **Step 1: Tests**
  - marzo 2027 con una reserva 10→13 en cabana1 → `meses[0]` = `{ mes: '2027-03', cabana1: 9.7, cabana2: 0 }` (3/31), `total` = 4.8 (3/62).
  - reserva 30/3→2/4 con rango marzo → cuenta 2 noches.
  - dos reservas superpuestas 10→13 y 11→12 en cabana1 → 3 noches, no 4.
  - cancelada no cuenta.
  - `nochesLibres` con reserva 2→4 y hoy=1, dias=5 → cabana1 `['2027-03-01','2027-03-04','2027-03-05']`.
  - `huecos`: reservas 1→5 y 6→9 → hueco `{desde:'2027-03-05', hasta:'2027-03-06', noches:1}`; 1→5 y 10→12 (4 noches) → ninguno; solo 1→5 → ninguno.
  - `estadiaPromedio` de 2 y 5 noches → 3.5; sin reservas → 0.
- [ ] **Step 2:** `npx vitest run lib/facturacion/indicadores.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** PASS + suite completa. Commit `feat(indicadores): ocupación, noches libres, huecos y estadía promedio`.

### Task 2: Modo historial en la sincronización

**Files:** Modify `lib/facturacion/sync.ts`, `app/api/sync-reservas/route.ts`; Test `lib/facturacion/sync.test.ts`

**Interfaces:**
- Produces: `planificarSync(existentes, eventos, hoy, tarifas, cabanasFallidas, opciones?: { historial?: boolean })` — con `historial`, los eventos con `end <= hoy` también se crean, con `estado: 'Realizada'`; una fila existente `Futura` que coincide con un evento pasado pasa a `Realizada` con datos actualizados. Sin la opción, comportamiento actual intacto.
- Produces: `ejecutarSync(opciones?: { historial?: boolean })`; la ruta acepta `?historial=1` (sigue exigiendo `x-sync-secret`).

- [ ] **Step 1: Tests** — evento pasado nuevo con historial → creado `Realizada` con precio; sin historial → ignorado (test existente); existente `Futura` con evento pasado y historial → `Realizada`, sin duplicar; bloqueo de Booking > 30 noches sigue ignorado con historial.
- [ ] **Step 2–4:** FAIL → implementar → PASS. Commit `feat(sync): modo historial`.
- [ ] **Step 5 (requiere OK del usuario):** correr una vez local (`next dev` + `curl -X POST -H "x-sync-secret: …" "localhost:PORT/api/sync-reservas?historial=1"`) y mostrar el resumen.

### Task 3: Sección "Indicadores" en /admin

**Files:** Create `components/admin/grafico-ocupacion.tsx` (client, recharts, barras `cabana1`/`cabana2` en %, eje Y 0–100); Modify `app/admin/page.tsx`.

**Interfaces:** Consumes Task 1.

- [ ] **Step 1:** Sección debajo de la facturación: tarjetas "Ocupación del período", "Estadía promedio (noches)", "Noches libres próximos 30 días" (por cabaña); gráfico de ocupación por mes; lista de huecos ("Cabaña 1 · 05/03 → 06/03 · 1 noche") o "No hay huecos sueltos".
- [ ] **Step 2:** `npx tsc --noEmit`, `npm test`, `npm run build` OK. Verificación local en `next dev` con sesión: la sección muestra números coherentes con Airtable.
- [ ] **Step 3:** Commit `feat(admin): sección de indicadores`. No push.
