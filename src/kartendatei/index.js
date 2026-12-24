import { alsNachricht } from '../kern/karte.js'

const EINSATZ = {
  // Im JSON kann nur ein < den Block verlassen.
  KARTE: (inhalt) => JSON.stringify(inhalt).replace(/</g, '\\u003c'),
  TEXT: (inhalt) => alsNachricht(inhalt).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
}

// Macht aus dem Inhalt von karteAus() eine eigenständige HTML-Datei. KARTENHUELLE setzt der Bau ein.
export const kartendatei = (inhalt) => KARTENHUELLE.replace(/%%(KARTE|TEXT)%%/g, (_, name) => EINSATZ[name](inhalt))
