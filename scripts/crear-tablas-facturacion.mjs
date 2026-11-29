// Crea (una sola vez) las tablas de la prueba de facturación en Airtable.
// Uso: node scripts/crear-tablas-facturacion.mjs   (lee AIRTABLE_TOKEN de .env.local)
import { readFileSync } from 'node:fs';

const BASE_ID = 'app7ldgqpXnrsPbmD';
const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^"|"$/g, '')]),
);
const token = process.env.AIRTABLE_TOKEN ?? env.AIRTABLE_TOKEN;
if (!token) throw new Error('Falta AIRTABLE_TOKEN');

const cabana = { type: 'singleSelect', options: { choices: [{ name: 'cabana1' }, { name: 'cabana2' }] } };
const fecha = { type: 'date', options: { dateFormat: { name: 'iso' } } };
const pesos = { type: 'currency', options: { precision: 0, symbol: '$' } };

const TABLAS = [
  {
    name: 'Reservas calendario',
    description: 'Reservas leídas de los calendarios (Google + Booking) por la sincronización semanal. Precio aproximado según Tarifas.',
    fields: [
      { name: 'UID', type: 'singleLineText' },
      { name: 'Cabaña', ...cabana },
      { name: 'Origen', type: 'singleSelect', options: { choices: [{ name: 'Google' }, { name: 'Booking' }] } },
      { name: 'Huésped', type: 'singleLineText' },
      { name: 'Check-in', ...fecha },
      { name: 'Check-out', ...fecha },
      { name: 'Noches', type: 'number', options: { precision: 0 } },
      { name: 'Precio aprox (ARS)', ...pesos },
      { name: 'Estado', type: 'singleSelect', options: { choices: [{ name: 'Futura' }, { name: 'Realizada' }, { name: 'Cancelada' }] } },
      { name: 'Última sincronización', type: 'dateTime', options: { dateFormat: { name: 'iso' }, timeFormat: { name: '24hour' }, timeZone: 'America/Argentina/Buenos_Aires' } },
    ],
  },
  {
    name: 'Recibos',
    description: 'Comprobantes internos emitidos desde /admin. No válidos como factura.',
    fields: [
      { name: 'Número', type: 'singleLineText' },
      { name: 'Fecha', ...fecha },
      { name: 'Huésped', type: 'singleLineText' },
      { name: 'Cabaña', ...cabana },
      { name: 'Check-in', ...fecha },
      { name: 'Check-out', ...fecha },
      { name: 'Total (ARS)', ...pesos },
      { name: 'Monto recibido (ARS)', ...pesos },
      { name: 'Reserva UID', type: 'singleLineText' },
    ],
  },
];

for (const tabla of TABLAS) {
  const res = await fetch(`https://api.airtable.com/v0/meta/bases/${BASE_ID}/tables`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(tabla),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${tabla.name}: ${JSON.stringify(json.error)}`);
  console.log(`${tabla.name}: ${json.id}`);
}
