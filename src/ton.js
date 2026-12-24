// Nimmt eine kurze Tonnotiz auf und gibt das Mikrofon sofort wieder frei.
export const GRENZE = 60 // Sekunden

const DIKTAT = 'Du kannst die Notiz auch tippen, am Telefon geht das Diktat der Tastatur.'
const TEXTE = {
  NotAllowedError: 'Das Mikrofon ist für diese Seite nicht freigegeben.',
  NotFoundError: 'Hier ist kein Mikrofon angeschlossen.',
  NotReadableError: 'Das Mikrofon ist gerade belegt.',
}
const lage = (fehler) => new Error(`${TEXTE[fehler?.name] ?? 'Die Tonaufnahme geht in diesem Browser nicht.'} ${DIKTAT}`)

// Startet die Aufnahme und liefert {stopp, fertig}. fertig löst mit {blob, typ, dauer} auf, von selbst nach 60 Sekunden.
// signal bricht ab und verwirft, auch solange die Frage nach dem Mikrofon noch offen ist. fertig und nimmAuf
// scheitern dann mit signal.reason, sonst mit einem Fehler, dessen Text für Menschen ist.
export async function nimmAuf(signal) {
  let strom
  try {
    strom = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
    signal?.throwIfAborted()
    const rekorder = new MediaRecorder(strom, { audioBitsPerSecond: 24000 })
    return laufend(rekorder, strom, signal)
  } catch (fehler) {
    gibFrei(strom)
    throw signal?.aborted ? signal.reason : lage(fehler)
  }
}

const gibFrei = (strom) => strom?.getTracks().forEach((spur) => spur.stop())

function laufend(rekorder, strom, signal) {
  const teile = []
  const stopp = () => {
    if (rekorder.state !== 'inactive') rekorder.stop()
    gibFrei(strom)
  }
  let uhr
  const fertig = new Promise((ok, nein) => {
    let beginn = performance.now()
    let ende
    rekorder.onstart = () => (beginn = performance.now())
    rekorder.ondataavailable = (e) => {
      ende ??= performance.now()
      if (e.data.size) teile.push(e.data)
    }
    rekorder.onstop = () => {
      clearTimeout(uhr)
      gibFrei(strom)
      const typ = rekorder.mimeType || teile[0]?.type || 'audio/mp4' // Ohne Typ nähme die Sicherung den Ton nicht an.
      const blob = new Blob(teile, { type: typ })
      if (signal?.aborted) nein(signal.reason)
      else if (!blob.size) nein(new Error(`Es kam kein Ton an. ${DIKTAT}`))
      else ok({ blob, typ, dauer: Math.min(GRENZE, Math.round(((ende ?? performance.now()) - beginn) / 100) / 10) })
    }
    rekorder.onerror = (e) => {
      nein(lage(e.error))
      stopp()
    }
    signal?.addEventListener('abort', stopp, { once: true })
  })
  fertig.catch(() => {}) // Wer selbst abbricht, muss auf fertig nicht mehr warten.
  rekorder.start()
  uhr = setTimeout(stopp, GRENZE * 1000)
  return { stopp, fertig }
}
