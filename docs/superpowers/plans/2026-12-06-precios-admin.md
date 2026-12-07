# Precios por temporada en el admin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** editar desde el admin el precio de Alta/Media/Baja y a qué temporada pertenece cada mes; Ellie y n8n leen de `/api/precio`.

**Architecture:** la tabla `Tarifas` de Airtable sigue siendo la única fuente. Funciones puras en `lib/facturacion/tarifas.ts` (validar el formulario, armar la lista y las filas a guardar), una server action que escribe Airtable, una pestaña `precios` en `/admin`, y `/api/precio` con modo "lista" y GET JSON.

**Tech Stack:** Next.js (app router, server actions), Vitest, Airtable REST (`lib/facturacion/airtable.ts`).

**Spec:** `docs/superpowers/specs/2026-12-06-precios-admin-design.md` (cambio: es pestaña `/admin?tab=precios`, no ruta aparte).

## Global Constraints
- Temporadas fijas y con este nombre exacto en Airtable: `Alta`, `Media`, `Baja`.
- Campos de `Tarifas`: `Temporada`, `Meses` (multiselect con nombres de mes en español con mayúscula: `Enero`…`Diciembre`), `Precio por noche (ARS)`.
- Precios: enteros > 0.

## Review Focus
- Formulario con precio vacío, 0, negativo o con puntos ("99.900") → "99.900" se acepta como 99900; vacío/0/negativo rechaza sin guardar.
- Mes sin temporada válida en el form → rechaza sin guardar.
- `Tarifas` sin alguna de las 3 filas → se crea al guardar.
- `/api/precio` GET con fechas inválidas → 400 con mensaje, no 500.
- Vapi manda `arguments` como string JSON o vacío → no rompe.

---

### Task 1: Lógica pura de tarifas

**Files:** Modify `lib/facturacion/tarifas.ts`, Test `lib/facturacion/tarifas.test.ts`

**Interfaces — Produces:**
- `TEMPORADAS = ['Alta', 'Media', 'Baja'] as const`
- `tarifasDelFormulario(form: { get(k: string): unknown }): Tarifa[] | null` — lee `precio-Alta|Media|Baja` y `mes-1`…`mes-12` (valor = temporada). Quita puntos de miles. `null` si algo es inválido.
- `textoTarifas(tarifas: Tarifa[]): string` — `"Alta $99.900 por noche: enero, febrero, julio, agosto. Media $79.900 por noche: marzo, septiembre, diciembre. Baja $69.900 por noche: abril, mayo, junio, octubre, noviembre."` (orden Alta, Media, Baja; meses en orden de calendario).
- `camposTarifa(t: Tarifa): { Temporada: string; Meses: string[]; 'Precio por noche (ARS)': number }` — meses capitalizados.

- [ ] Tests: form válido con `precio-Alta="99.900"` → precioNoche 99900; precio `"0"` → null; `mes-5="Otra"` → null; `textoTarifas` del set de prueba → texto exacto de arriba; `camposTarifa` de Alta → `Meses: ['Enero','Febrero','Julio','Agosto']`.
- [ ] Correr `npx vitest run lib/facturacion/tarifas.test.ts` → FAIL; implementar; → PASS.
- [ ] Commit.

### Task 2: `/api/precio` lista + GET

**Files:** Modify `app/api/precio/route.ts`

**Interfaces — Consumes:** `textoTarifas`, `desglosePrecio`, `leerTarifas`.

- [ ] POST: si `desde` y `hasta` vienen vacíos → `textoTarifas(tarifas)`. `arguments` string vacío → `{}`.
- [ ] GET `?desde&hasta` → `desglosePrecio` como JSON; inválidas → 400 `{ error }`; sin tarifa para un mes → 422 `{ error }`.
- [ ] `npx tsc --noEmit` limpio. Commit.

### Task 3: Guardar desde el admin

**Files:** Modify `app/admin/acciones.ts`, `lib/facturacion/sync.ts`

**Interfaces — Produces:** `guardarTarifas(tarifas: Tarifa[]): Promise<void>` en `sync.ts` (lista `Tarifas`, actualiza por `Temporada`, crea las que falten con `camposTarifa`); server action `guardarPrecios(form: FormData)` → `exigirSesion()`, `tarifasDelFormulario`, si null `redirect('/admin?tab=precios&error=precios')`, si no guarda y `redirect('/admin?tab=precios&ok=1')`.

- [ ] Implementar; `npx tsc --noEmit` limpio. Commit.

### Task 4: Pestaña "Precios"

**Files:** Create `components/admin/precios-form.tsx`; Modify `app/admin/page.tsx` (agregar `['precios', 'Precios']` a `PESTANAS` y render), `components/admin/admin-navbar.tsx` (item en grupo `plata`, icono `Tag`, descripción "Precio por noche y meses de cada temporada").

- [ ] Form: 3 inputs numéricos `precio-<Temporada>` con el valor actual; 12 `<select name="mes-N">` con Alta/Media/Baja y el actual seleccionado; botón Guardar → `guardarPrecios`. Mensaje de error/ok según query.
- [ ] `npx tsc --noEmit` y `npx vitest run` limpios; ver la pestaña con `npm run dev`. Commit.

### Task 5: Ellie sin lista en el prompt (Vapi, tras deploy)

- [ ] Deploy (push a `main`); probar `GET /api/precio?desde=2026-12-29&hasta=2027-01-04` → total 539400.
- [ ] En el prompt de Ellie reemplazar el bloque "PRECIOS POR TEMPORADA" por: para el precio por noche llamá a "Precio" sin fechas y usá su respuesta. Descripción de la herramienta "Precio": fechas opcionales.
- [ ] Probar en chat "¿cuánto sale la noche en julio?" → responde con el precio de la herramienta.
