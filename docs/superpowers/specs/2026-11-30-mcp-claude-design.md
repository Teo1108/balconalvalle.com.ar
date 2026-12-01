# Conector MCP para Claude — diseño

## Para qué
Que el dueño le pregunte a Claude (claude.ai, app) por los datos de `/admin` en lenguaje natural y reciba respuestas con tablas o gráficos.

## Qué hace
Servidor MCP remoto dentro de la web (Next.js en Vercel), **solo lectura**, con los mismos cálculos que `/admin` (`lib/facturacion/*`), así los números coinciden.

Herramientas:
- `facturacion`: realizado, aprox. y cobrado por día/semana/mes, con totales y saldo. Filtros: desde, hasta, agrupación, cabaña.
- `ocupacion`: % de ocupación por período y cabaña, estadía promedio, noches libres próximos 30 días y huecos.
- `reservas`: lista de reservas del período (huésped, fechas, noches, precio aprox., montos reales ARS/USD, estado, notas).
- `origen`: reservas/noches/facturado por canal, anticipación por temporada y pre-reservas.
- `gastos`: gastos del período por categoría y ganancia.
- `comparacion_anual`: noches y facturado mes a mes, año vs año anterior.

## Seguridad
- URL secreta: `/api/mcp/<MCP_SECRET>` (claude.ai no permite cabeceras propias en conectores; la URL con secreto es la credencial). Se compara en tiempo constante; sin secreto configurado, 404.
- Solo lectura: ninguna herramienta escribe en Airtable.
- `noindex`, fuera del sitemap; `/api/` ya está en `Disallow`.
- Si la URL se filtra, se cambia `MCP_SECRET` en Vercel y se vuelve a agregar el conector.

## Protocolo
MCP "Streamable HTTP" sin estado: cada POST trae un mensaje JSON-RPC (`initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`) y se responde en JSON. GET/DELETE → 405. Implementado a mano (sin dependencias nuevas), con la lógica pura testeable.

## No objetivos
- Escribir datos (gastos, recibos): siguen en `/admin`.
- Conectar Ellie: queda separado.
- Conversión USD→ARS: se informan los montos reales en su moneda.
