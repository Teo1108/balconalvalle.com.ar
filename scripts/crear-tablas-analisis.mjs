// Crea (una sola vez) lo que necesitan los análisis: campo "Creada" en
// "Reservas calendario" y las tablas "Pre-reservas registro" y "Gastos".
// Uso: node scripts/crear-tablas-analisis.mjs   (lee AIRTABLE_TOKEN de .env.local)
import { readFileSync } from 'node:fs';

const BASE_ID = 'app7ldgqpXnrsPbmD';
const RESERVAS = 'tbl9BNPVF1g8VlLYW';
const token = readFileSync('.env.local', 'utf8').match(/^AIRTABLE_TOKEN=(.*)$/m)?.[1]?.trim();
if (!token) throw new Error('Falta AIRTABLE_TOKEN');

const fecha = { type: 'date', options: { dateFormat: { name: 'iso' } } };
const pesos = { type: 'currency', options: { precision: 0, symbol: '$' } };
const opciones = (...n) => ({ type: 'singleSelect', options: { choices: n.map((name) => ({ name })) } });

async function pedir(path, body) {
  const res = await fetch(`https://api.airtable.com/v0/meta/bases/${BASE_ID}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${JSON.stringify(json.error)}`);
  return json;
}

console.log('Campo Creada:', (await pedir(`tables/${RESERVAS}/fields`, { name: 'Creada', ...fecha })).id);
console.log('Pre-reservas registro:', (await pedir('tables', {
  name: 'Pre-reservas registro',
  description: 'Pre-reservas vistas en los calendarios de pre-reservas. Pagada o Vencida cuando desaparecen.',
  fields: [
    { name: 'UID', type: 'singleLineText' },
    { name: 'Cabaña', ...opciones('cabana1', 'cabana2') },
    { name: 'Check-in', ...fecha },
    { name: 'Check-out', ...fecha },
    { name: 'Precio aprox (ARS)', ...pesos },
    { name: 'Estado', ...opciones('Pendiente', 'Pagada', 'Vencida') },
  ],
})).id);
console.log('Gastos:', (await pedir('tables', {
  name: 'Gastos',
  description: 'Gastos del complejo, cargados desde /admin. Se restan para calcular la ganancia.',
  fields: [
    { name: 'Concepto', type: 'singleLineText' },
    { name: 'Fecha', ...fecha },
    { name: 'Categoría', ...opciones('Limpieza', 'Luz', 'Gas', 'Agua', 'Internet', 'Comisión', 'Ellie/Vapi', 'Mantenimiento', 'Otros') },
    { name: 'Cabaña', ...opciones('cabana1', 'cabana2', 'Ambas') },
    { name: 'Monto (ARS)', ...pesos },
  ],
})).id);
