// Eine Karte auf den Weg bringen. Gespeichert wird genau die Karte aus der Vorschau, und zwar bevor etwas hinausgeht,
// sonst fände der Antwortcode später nichts.
import { alsNachricht, karteAus } from '../kern/karte.js'
import { gleicherAnker } from '../kern/worte.js'
import { darfPruefen, stand } from '../kern/stand.js'
import { kartendatei } from '../kartendatei/index.js'
import { h, ladeHerunter, zeichen } from './bau.js'
import { ankerliste, blatt, kopiere, rolleTitel } from './teile.js'
import { daten, eigen, hole, imBeispiel, lege, leute, melde, satzZu, schliesseDialog, tue, zeichne, zeigeDialog, zusammen } from '../lage.js'
import { personDialog } from './kollegium.js'
import { imStreitMit, nenne } from './verbindung.js'

const dateiname = (art, titel, endung) =>
  `${imBeispiel() ? 'Beispiel-' : ''}${art}-${titel.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '')}.${endung}`

const WEGE = [['app', 'In der App', 'Erscheint hier unter „Prüfen“, wenn die Person gewählt ist'], ['datei', 'Als Datei', 'Eine kleine HTML-Datei zum Verschicken. Doppelklick genügt'], ['nachricht', 'Als Nachricht', 'Lesbarer Text für Mail oder Teamkanal, die Antwort trägst du ein']]

// Ein Nein bleibt stehen, auch wenn seither geklärt ist, wann welcher Weg gilt. Dann genügt eine neue Karte.
export function nachfrage(k) {
  const heute = stand(hole('baustein', k.baustein), daten())
  const p = hole('person', k.person)
  if (k.stand === heute || !p.aktiv) return null
  const da = [...daten().karte.values()].some((x) => x.baustein === k.baustein && x.person === p.id && !x.antwort && x.stand === heute)
  return h('div.nachfrage', h('p', 'Inzwischen ist geklärt, wann welcher Weg gilt. ', da ? `Die neue Karte dazu liegt schon bei ${p.name}.` : `Frag ${p.name} mit einer neuen Karte, ob es so stimmt.`),
    !da && h('div.wege', h('button.haupt', { type: 'button', onclick: () => versandDialog(k.baustein, p.id) }, `Neue Karte an ${p.name}`)))
}

const passt = (p, b) => b.anker.some((a) => p.gebiete.some((g) => gleicherAnker(g, a.wert)))
function kandidaten(b) {
  const da = new Set([...daten().karte.values()].filter((k) => k.baustein === b.id && k.stand === stand(b, daten())).map((k) => k.person))
  return leute().filter((p) => darfPruefen(p, b, daten()).ok && !da.has(p.id)).map((p) => ({ p, passt: passt(p, b) })).sort((a, c) => c.passt - a.passt || (c.p.rolle === b.rolle) - (a.p.rolle === b.rolle))
}
export const personenwahl = (b) => {
  const k = kandidaten(b)
  return h('div.personen',
    k.map(({ p, passt }) => h('button.person', { type: 'button', 'data-k': p.id, onclick: () => versandDialog(b.id, p.id) }, h('b', p.name), h('span', passt ? 'kennt sich hier aus' : rolleTitel(p.rolle), p.rekorder ? '' : ', ohne Rekorder'))),
    h('button.person.neu', { type: 'button', onclick: () => personDialog(null, (neu) => versandDialog(b.id, neu.id)) }, h('b', zeichen('plus'), 'Jemand anderes'), h('span', 'ins Kollegium aufnehmen')),
  )
}

export function versandDialog(id, person) {
  const wahl = { weg: hole('person', person)?.rekorder ? 'app' : 'datei', namen: false }
  let karte // Bleibt dieselbe, solange sich weder Wahl noch Baustein ändern.
  let fuer = ''
  zeigeDialog(() => {
    const b = hole('baustein', id)
    const p = hole('person', person)
    const schluessel = JSON.stringify([wahl, stand(b, daten())])
    if (schluessel !== fuer) {
      try {
        karte = karteAus(b, daten(), { person: p, ...wahl })
      } catch (fehler) {
        return h('div', h('h2', 'Das geht gerade nicht'), h('p', satzZu(fehler)), h('div.dialogfuss', h('button.neben', { type: 'button', onclick: schliesseDialog }, 'Schließen')))
      }
      fuer = schluessel
    }
    const { satz, inhalt, hinweise } = karte
    const text = alsNachricht(inhalt)
    const gegner = imStreitMit(b)
    const schicke = async (danach) => {
      const gut = await zusammen((d) => {
        const frisch = d.baustein.get(id)
        if (stand(frisch, d) !== satz.stand) throw eigen('Der Baustein hat sich gerade geändert. Sieh dir die Vorschau noch einmal an.')
        karteAus(frisch, d, { person: d.person.get(person), ...wahl }) // wirft, wenn es inzwischen nicht mehr erlaubt ist
        return [lege('karte', satz)]
      })
      if (!gut) return
      schliesseDialog()
      if (wahl.weg === 'app') melde(`Die Karte liegt jetzt bei ${p.name}.`)
      await tue(async () => danach?.())
    }
    return h('div.versand',
      h('h2', `Karte für ${p.name}`),
      h('fieldset', h('legend', 'Wie kommt sie an?'), h('div.wahl.breit', WEGE.map(([w, titel, was]) => h('label', h('input', { type: 'radio', name: 'weg', value: w, checked: wahl.weg === w, onchange: () => { wahl.weg = w; zeichne() } }), h('span', h('b', titel), h('small', was)))))),
      h('label.haken', h('input', { type: 'checkbox', checked: wahl.namen, onchange: (e) => { wahl.namen = e.target.checked; zeichne() } }), h('span', 'Dazuschreiben, wer es festgehalten hat')),
      hinweise.length > 0 && h('p.hinweis.persoenlich', zeichen('eye'), h('span', h('b', 'Hinweis auf Persönliches: '), hinweise.map((f) => `„${f.fund}“`).join(', '), '. Soll das wirklich mit hinaus?')),
      gegner.length > 0 && h('p.hinweis', `Offen ist noch ein Widerspruch zu ${nenne(gegner)}. Die Karte sagt davon nichts. Kommt ein Satz zur Klärung dazu, braucht es eine neue.`),
      h('h3', 'Genau das geht hinaus'),
      wahl.weg === 'nachricht' ? h('pre.nachricht', { tabindex: 0, 'aria-label': 'Text der Nachricht' }, text) : h('div.streifen.vorschau', { tabindex: 0, role: 'group', 'aria-label': 'Vorschau der Karte' }, ankerliste(inhalt.anker), h('p.titel', inhalt.titel), blatt(inhalt, { ueberschrift: 'h4' }), inhalt.erfasser.length > 0 && h('p.leise', `Festgehalten von ${inhalt.erfasser.join(', ')}`)),
      h('p.leise.abstand', 'Aufnahmen, Tonnotizen, das Gespräch und andere Namen bleiben hier. ', wahl.weg !== 'app' && 'Karte und Antwort sind lesbar, nicht verschlüsselt.'),
      h('div.dialogfuss',
        wahl.weg === 'app' && h('button.haupt', { type: 'button', onclick: () => schicke() }, 'Karte hinlegen'),
        wahl.weg === 'datei' && h('button.haupt', { type: 'button', onclick: () => schicke(() => ladeKarte(inhalt)) }, zeichen('download'), 'Datei speichern'),
        wahl.weg === 'nachricht' && [h('button.haupt', { type: 'button', onclick: () => schicke(() => kopiere(text)) }, zeichen('copy'), 'Text kopieren'), h('button.neben', { type: 'button', onclick: () => schicke(() => maile(inhalt, text)) }, zeichen('mail'), 'Mail öffnen')],
        h('button.neben', { type: 'button', onclick: schliesseDialog }, 'Abbrechen'),
      ),
    )
  }, true)
}

function maile(inhalt, text) {
  const heil = (t) => t.replace(/[\ud800-\udfff]/gu, '\ufffd') // Ein halbes Emoji ließe encodeURIComponent scheitern.
  h('a', { href: `mailto:?subject=${encodeURIComponent('Stimmt das so? ' + heil(inhalt.titel))}&body=${encodeURIComponent(heil(text).replace(/\n/g, '\r\n'))}` }).click()
}
function ladeKarte(inhalt) {
  ladeHerunter(dateiname('karte', inhalt.titel, 'html'), kartendatei(inhalt), 'text/html')
  melde('Die Kartendatei liegt bei deinen Downloads. Häng sie an eine Mail oder leg sie in den Teamkanal.')
}
// Dieselbe Karte noch einmal, solange der Baustein sich nicht geändert hat. Ihre Kennung bleibt, sonst fände die Antwort nicht heim.
export function nochEinmal(k) {
  const karte = new Map(daten().karte)
  karte.delete(k.id)
  const { inhalt } = karteAus(hole('baustein', k.baustein), { ...daten(), karte }, { person: hole('person', k.person), weg: k.weg })
  ladeKarte({ ...inhalt, karte: k.id })
}
