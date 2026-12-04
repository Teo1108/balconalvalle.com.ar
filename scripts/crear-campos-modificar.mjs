// Crea (una sola vez) los campos que edita el botón "Modificar" de /admin en
// "Reservas calendario": Personas y Total real (ARS). La sincronización no los toca.
// Uso: node scripts/crear-campos-modificar.mjs   (lee AIRTABLE_TOKEN de .env.local)
import { readFileSync } from 'node:fs';

const BASE_ID = 'app7ldgqpXnrsPbmD';
const RESERVAS = 'tbl9BNPVF1g8VlLYW';
const token = readFileSync('.env.local', 'utf8').match(/^AIRTABLE_TOKEN=(.*)$/m)?.[1]?.trim();
if (!token) throw new Error('Falta AIRTABLE_TOKEN');

async function crearCampo(campo) {
  const res = await fetch(`https://api.airtable.com/v0/meta/bases/${BASE_ID}/tables/${RESERVAS}/fields`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(campo),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${campo.name}: ${JSON.stringify(json.error)}`);
  console.log(campo.name, json.id);
}

await crearCampo({ name: 'Personas', type: 'number', options: { precision: 0 }, description: 'Cargado desde /admin (Modificar).' });
await crearCampo({
  name: 'Total real (ARS)',
  type: 'currency',
  options: { precision: 0, symbol: '$' },
  description: 'Total real cobrado, cargado desde /admin. Manda sobre el precio de la nota y la tarifa.',
});
