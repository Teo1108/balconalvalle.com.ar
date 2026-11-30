# Indicadores de ocupación + carga de historial — diseño

## Para qué
Que el dueño vea en `/admin`, además de la facturación, cómo se ocupan las cabañas y dónde pierde noches vendibles. Bloque A de la lista de ideas; los bloques B, C y D quedan para después.

## Qué se agrega
Todo se calcula con código a partir de la tabla `Reservas calendario` (reservas no canceladas), respetando el filtro de cabaña y el rango de fechas de `/admin`.

1. **Ocupación %** por mes y por cabaña: noches ocupadas / noches del mes. Gráfico de barras por mes y un total del período.
2. **Noches libres en los próximos 30 días**, por cabaña (cantidad y lista de fechas).
3. **Huecos sueltos:** tramos libres de 1 o 2 noches entre dos reservas de la misma cabaña, desde hoy hasta 90 días adelante. Lista con cabaña y fechas.
4. **Estadía promedio:** promedio de noches de las reservas con check-in dentro del rango.

## Carga de historial (una sola vez)
- La sincronización hoy ignora eventos ya terminados. Se agrega un modo "historial" que también carga los pasados, ya como `Realizada`, con el precio de `Tarifas` (aprox.).
- Se corre una vez a mano. Escribe en Airtable: **se pide permiso explícito antes de correrlo**.
- Siguen aplicando las reglas actuales (deduplicar Google/Booking, ignorar bloqueos de Booking de más de 30 noches).

## No objetivos
- Origen de reservas, anticipación, pre-reservas caídas, huéspedes que vuelven, comparación anual, gastos (bloques B, C y D).
- No se toca Vapi, n8n ni la web pública.

## Decisiones (mías, corregibles)
- Ocupación cuenta noches, no días: una reserva 10→12 ocupa las noches del 10 y 11.
- Un hueco es un tramo libre con reserva antes y después; los días libres al final del horizonte no cuentan como hueco.
- Nada se publica ni se despliega sin pedido explícito.
