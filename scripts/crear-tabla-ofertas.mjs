// Crea (una sola vez) la tabla "Ofertas" de los días relámpago.
// Uso: node scripts/crear-tabla-ofertas.mjs   (lee AIRTABLE_TOKEN de .env.local)
import { readFileSync } from 'node:fs';

const URL = 'https://api.airtable.com/v0/meta/bases/app7ldgqpXnrsPbmD/tables';
const token = readFileSync('.env.local', 'utf8').match(/^AIRTABLE_TOKEN=(.*)$/m)?.[1]?.trim();
if (!token) throw new Error('Falta AIRTABLE_TOKEN');
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

async function pedir(init) {
  const res = await fetch(URL, { headers, ...init });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json.error));
  return json;
}

const existente = (await pedir()).tables.find((t) => t.name === 'Ofertas');
if (existente) {
  console.log('Ya existía Ofertas:', existente.id);
} else {
  const fecha = { type: 'date', options: { dateFormat: { name: 'iso' } } };
  const tabla = await pedir({
    method: 'POST',
    body: JSON.stringify({
      name: 'Ofertas',
      description: 'Días relámpago: noches sin vender con descuento. Se cargan desde /admin.',
      fields: [
        { name: 'Código', type: 'singleLineText' },
        { name: 'Cabaña', type: 'singleSelect', options: { choices: ['cabana1', 'cabana2', 'cabana3'].map((name) => ({ name })) } },
        { name: 'Check-in', ...fecha },
        { name: 'Check-out', ...fecha },
        { name: 'Descuento (%)', type: 'number', options: { precision: 0 } },
      ],
    }),
  });
  console.log('Ofertas creada:', tabla.id);
}
