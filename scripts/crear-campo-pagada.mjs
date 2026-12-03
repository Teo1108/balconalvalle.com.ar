// Crea (una sola vez) la casilla "Pagada" en "Reservas calendario".
// La marca el botón "Pagada" del Resumen en /admin; la sincronización no la toca.
// Uso: node scripts/crear-campo-pagada.mjs   (lee AIRTABLE_TOKEN de .env.local)
import { readFileSync } from 'node:fs';

const BASE_ID = 'app7ldgqpXnrsPbmD';
const RESERVAS = 'tbl9BNPVF1g8VlLYW';
const token = readFileSync('.env.local', 'utf8').match(/^AIRTABLE_TOKEN=(.*)$/m)?.[1]?.trim();
if (!token) throw new Error('Falta AIRTABLE_TOKEN');

const res = await fetch(`https://api.airtable.com/v0/meta/bases/${BASE_ID}/tables/${RESERVAS}/fields`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'Pagada',
    type: 'checkbox',
    description: 'Marcada desde /admin (Resumen) cuando el huésped pagó.',
    options: { icon: 'check', color: 'greenBright' },
  }),
});
const json = await res.json();
if (!res.ok) throw new Error(JSON.stringify(json.error));
console.log('Campo Pagada:', json.id);
