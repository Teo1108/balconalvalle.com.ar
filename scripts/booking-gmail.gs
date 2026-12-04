// Script de Google (Apps Script) para tu Gmail: cada hora busca el "resumen
// diario de llegadas" de Booking y se lo manda a la web, que completa el
// nombre del huésped en Airtable. Solo lee mails; no borra ni envía nada.
//
// Instalación (una sola vez):
// 1. Entrá a https://script.google.com con la cuenta donde llegan los mails de Booking → "Nuevo proyecto".
// 2. Borrá lo que haya y pegá este archivo completo. Guardá (ícono de disquete).
// 3. Engranaje "Configuración del proyecto" → "Propiedades del script" → Agregar:
//      SYNC_SECRET = (el mismo valor que SYNC_SECRET de .env.local / Vercel)
// 4. Arriba elegí la función "instalar" y tocá "Ejecutar". Google pide permisos: aceptalos.
//    Eso crea el disparador cada hora y procesa los mails de los últimos 3 días.

const URL_WEB = 'https://balconalvalle.com.ar/api/booking-llegadas';
const BUSQUEDA = 'subject:("arrival date" OR "llegada") from:booking.com newer_than:3d -label:booking-procesado';
const ETIQUETA = 'booking-procesado';

function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('procesarLlegadas').timeBased().everyHours(1).create();
  procesarLlegadas();
}

function procesarLlegadas() {
  const secreto = PropertiesService.getScriptProperties().getProperty('SYNC_SECRET');
  if (!secreto) throw new Error('Falta la propiedad SYNC_SECRET');
  const etiqueta = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);

  GmailApp.search(BUSQUEDA, 0, 20).forEach((hilo) => {
    // El asunto lleva el nombre del aviso de Booking, que dice de qué cabaña es.
    const texto = hilo.getMessages().map((m) => m.getSubject() + '\n' + m.getPlainBody()).join('\n');
    const res = UrlFetchApp.fetch(URL_WEB, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-sync-secret': secreto },
      payload: JSON.stringify({ texto }),
      muteHttpExceptions: true,
    });
    console.log(hilo.getFirstMessageSubject(), res.getResponseCode(), res.getContentText());
    // Solo se marca como procesado si la web respondió bien; si no, se reintenta en una hora.
    if (res.getResponseCode() === 200) hilo.addLabel(etiqueta);
  });
}
