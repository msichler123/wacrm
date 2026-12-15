// Kept beside the composer instead of in messages/*.json: the signature is
// specific to this fork, and the catalogues change with every upstream
// update.

const de = {
  turnOn: 'Antworten mit Namen unterschreiben',
  turnOff: 'Signatur ausschalten',
  active: 'Antworten werden unterschrieben:',
  saveFailed: 'Die Signatur-Einstellung konnte nicht gespeichert werden',
};

const en: typeof de = {
  turnOn: 'Sign replies with your name',
  turnOff: 'Stop signing replies',
  active: 'Replies are signed:',
  saveFailed: 'Could not save the signature setting',
};

export function signatureStrings(locale: string): typeof de {
  return locale.startsWith('de') ? de : en;
}
