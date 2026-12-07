# Precios por temporada en el admin

**Por qué:** los precios estaban escritos en el prompt de Ellie y ella calculaba mal los totales. Ahora el total sale de `/api/precio` (tabla Tarifas de Airtable). Falta poder cambiar precios y meses sin tocar Airtable a mano ni el prompt.

**Objetivo:** desde el admin, cambiar el precio por noche de las 3 temporadas fijas (Alta, Media, Baja) y mover cada mes a una de ellas. Ellie, el panel y n8n leen siempre lo mismo.

**No objetivo:** crear o borrar temporadas, precios por cabaña, precios con fecha de vigencia.

## Enfoques
- **Elegido: Airtable como única fuente.** El admin escribe las 3 filas de `Tarifas`; todo lo demás ya lee de ahí con `leerTarifas()`.
- Descartado: precios en el código o en un JSON del repo (cada cambio exige deploy).

## Diseño
1. **Página `/admin/precios`:** 3 campos de precio + 12 selectores (un mes → una temporada). Un mes siempre queda en una sola temporada. "Guardar" actualiza las 3 filas de `Tarifas` (`Precio por noche (ARS)`, `Meses`). Si falta alguna de las 3 filas, la crea. Link en la barra del admin.
2. **`/api/precio` (POST de Vapi):** sin fechas devuelve la lista vigente ("Alta $99.900 por noche: enero, febrero, julio, agosto. …"). Con fechas, el total con desglose (como hoy).
3. **`/api/precio` (GET):** `?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` → JSON `{ noches, total, tramos, texto }` para que BookSlot (n8n) lo use.
4. **Ellie (Vapi):** se saca la lista de precios del prompt; para precio por noche llama a "Precio" sin fechas.

## Pendiente del usuario
- Revisar en n8n si BookSlot tiene precios propios y, si es así, que use el GET de `/api/precio`.
