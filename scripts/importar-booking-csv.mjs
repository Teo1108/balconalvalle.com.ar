// Importa los CSV mensuales de Booking ("reservation_statements_overview_AAAA-MM.csv")
// a "Reservas calendario": huésped, personas, monto y comisión en USD, número de
// reserva y canceladas. Empareja por número de Booking o por cabaña + fechas.
//
// Uso (lee AIRTABLE_TOKEN de .env.local):
//   node --experimental-strip-types scripts/importar-booking-csv.mjs --crear-campos     (una sola vez)
//   node --experimental-strip-types scripts/importar-booking-csv.mjs a.csv b.csv ...    (simula, no escribe)
//   node --experimental-strip-types scripts/importar-booking-csv.mjs a.csv ... --aplicar
import { readFileSync } from 'node:fs';
import { parsearCsvBooking, planificarImportBooking } from '../lib/facturacion/booking-csv.ts';

const BASE_ID = 'app7ldgqpXnrsPbmD';
const RESERVAS = 'tbl9BNPVF1g8VlLYW';
const token = readFileSync('.env.local', 'utf8').match(/^AIRTABLE_TOKEN=(.*)$/m)?.[1]?.trim();
if (!token) throw new Error('Falta AIRTABLE_TOKEN');

const args = process.argv.slice(2);
const aplicar = args.includes('--aplicar');
const archivos = args.filter((a) => !a.startsWith('--'));

async function pedir(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const json = await res.json();
  if (!res.ok) throw new Error(`Airtable ${res.status}: ${JSON.stringify(json.error)}`);
  return json;
}
const urlTabla = `https://api.airtable.com/v0/${BASE_ID}/${RESERVAS}`;

if (args.includes('--crear-campos')) {
  for (const campo of [
    { name: 'Nro Booking', type: 'singleLineText', description: 'Número de reserva de Booking (importado del CSV).' },
    { name: 'Comisión (USD)', type: 'number', options: { precision: 2 }, description: 'Comisión de Booking (importada del CSV).' },
  ]) {
    const json = await pedir(`https://api.airtable.com/v0/meta/bases/${BASE_ID}/tables/${RESERVAS}/fields`, {
      method: 'POST', body: JSON.stringify(campo),
    });
    console.log('Campo creado:', campo.name, json.id);
  }
  process.exit(0);
}

if (!archivos.length) {
  console.error('Pasá uno o más CSV de Booking.');
  process.exit(1);
}

const csv = archivos.flatMap((a) => parsearCsvBooking(readFileSync(a, 'utf8')));

const registros = [];
let offset;
do {
  const json = await pedir(`${urlTabla}?pageSize=100${offset ? `&offset=${encodeURIComponent(offset)}` : ''}`);
  registros.push(...json.records);
  offset = json.offset;
} while (offset);

const num = (v) => (typeof v === 'number' ? v : undefined);
const existentes = registros.map(({ id, fields: f }) => ({
  id,
  uid: String(f.UID ?? ''),
  cabana: f['Cabaña'],
  origen: f.Origen,
  huesped: String(f['Huésped'] ?? ''),
  checkIn: String(f['Check-in'] ?? ''),
  checkOut: String(f['Check-out'] ?? ''),
  noches: Number(f.Noches ?? 0),
  precio: Number(f['Precio aprox (ARS)'] ?? 0),
  estado: f.Estado ?? 'Futura',
  personas: num(f.Personas),
  montoUsd: num(f['Monto (USD)']),
  comisionUsd: num(f['Comisión (USD)']),
  ...(f['Nro Booking'] ? { nroBooking: String(f['Nro Booking']) } : {}),
}));

const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const plan = planificarImportBooking(existentes, csv, hoy);

console.log(`CSV: ${csv.length} filas | actualizar: ${plan.actualizar.length} | crear: ${plan.crear.length} | sin cambios: ${plan.sinCambios.length} | a consultar: ${plan.consultar.length}`);
for (const a of plan.actualizar) console.log('  ~', a.numero, a.id, JSON.stringify(a.fields));
for (const c of plan.crear) console.log('  +', c.numero, c.fields['Check-in'], c.fields['Huésped'], c.fields.Estado);
for (const q of plan.consultar) console.log('  ?', q.numero, q.checkIn, '→', q.checkOut, q.huesped, '|', q.motivo);

if (!aplicar) {
  console.log('\nSimulación: no se escribió nada. Agregá --aplicar para guardar.');
  process.exit(0);
}

const lotes = (arr) => Array.from({ length: Math.ceil(arr.length / 10) }, (_, i) => arr.slice(i * 10, i * 10 + 10));
for (const l of lotes(plan.actualizar)) {
  await pedir(urlTabla, { method: 'PATCH', body: JSON.stringify({ typecast: true, records: l.map((a) => ({ id: a.id, fields: a.fields })) }) });
}
for (const l of lotes(plan.crear)) {
  await pedir(urlTabla, { method: 'POST', body: JSON.stringify({ typecast: true, records: l.map((c) => ({ fields: c.fields })) }) });
}
console.log('Listo: cambios guardados en Airtable.');
