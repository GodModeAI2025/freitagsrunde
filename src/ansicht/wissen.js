// Alle Bausteine: suchen, filtern, einen ganz ansehen.
import { ROLLEN } from '../kern/typen.js'
import { aehnlich, gleicherAnker } from '../kern/worte.js'
import { inhalt } from '../kern/entwurf.js'
import { inSich, sichte, wartende, woche } from '../kern/runde.js'
import { an } from '../kern/sprache.js'
import { bewerte, darfAblegen, darfFreigeben, einordnung, gibFrei, holeHervor, klaerungenVon, legeAb, warumAbgelegt, zaehltNoch } from '../kern/stand.js'
import { h, datum, uhr, zahl, zeichen } from './bau.js'
import { HAND, darin, gefahrenIn, naechster, vorsicht, ziel } from './gang.js'
import { blick, imStreitMit, nenne, verbindungsblock, vergleich, warnung, zuTun } from './verbindung.js'
import { personenwahl } from './versand.js'
import { urteilstext } from './pruefen.js'
import { bearbeiten } from './bearbeiten.js'
import { KRITERIEN, STATUS, abriss, ankerliste, artTitel, blatt, gehoertNichtDazu, kopfseite, name, rolleTitel, siegel, textfeld, verbindungTitel } from './teile.js'
import { aendere, daten, hole, ich, lage, melde, schliesseDialog, weg, zeichne, zeigeDialog, zusammen } from '../lage.js'

const suche = { text: '', status: '', rolle: '', anker: '' }
const alles = (b) => [b.titel, ...b.anker.map((a) => a.wert), ...inhalt(b).map((i) => i.text)].join('\n').toLowerCase()

export function wissen() {
  const [, id, was] = weg()
  if (id) {
    const b = hole('baustein', id)
    if (!b) return h('main#inhalt.ruhig', h('h1', { tabindex: -1 }, 'Nicht gefunden'), h('p', 'Diesen Baustein gibt es hier nicht.'), h('a.haupt', { href: '#/wissen' }, 'Zum Wissen'))
    return was === 'bearbeiten' ? bearbeiten(b) : seite(b)
  }
  const d = daten()
  const alle = [...d.baustein.values()].map((b) => ({ b, w: bewerte(b, d) }))
  const worte = suche.text.toLowerCase().split(/\s+/).filter(Boolean)
  // Zuerst zählt der Wortlaut. Steht er nirgends, hilft die Ähnlichkeit weiter.
  const treffer = ({ b }) => { if (!worte.length) return 1; const t = alles(b); return worte.every((w) => t.includes(w)) ? 2 : aehnlich(suche.text, t).wert >= 0.4 ? 1 : 0 }
  const liste = alle
    .filter(({ b, w }) => (suche.status === 'ruht' ? b.ruht : !b.ruht && (!suche.status || w.status === suche.status)) && (!suche.rolle || b.rolle === suche.rolle) && (!suche.anker || b.anker.some((a) => gleicherAnker(a.wert, suche.anker))))
    .map((e) => ({ ...e, t: treffer(e) })).filter((e) => e.t).sort((x, y) => y.t - x.t || y.b.erstellt.localeCompare(x.b.erstellt))
  const anker = [...new Set(alle.flatMap(({ b }) => b.anker.map((a) => a.wert)))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
  const wahl = (feld, titel, werte) => h('label.feld', { for: 's' + feld }, titel, h('select', { id: 's' + feld, value: suche[feld], onchange: (e) => { suche[feld] = e.target.value; zeichne() } }, h('option', { value: '' }, 'Alle'), werte.map(([w, t]) => h('option', { value: w }, t))))
  const frei = alle.filter(({ b, w }) => !b.ruht && w.status === 'kuratiert').length
  return h('main#inhalt',
    kopfseite('Wissen', alle.length ? `${zahl(frei, 'Baustein ist', 'Bausteine sind')} geprüft und freigegeben, ${zahl(alle.filter(({ b }) => !b.ruht).length - frei, 'weiterer reift', 'weitere reifen')} noch.` : null),
    alle.length > 0 && h('form.suche', { role: 'search', onsubmit: (e) => e.preventDefault() },
      h('label.feld.haupt-suche', { for: 'suche' }, 'Suchen', h('input#suche', { type: 'search', value: suche.text, autocomplete: 'off', placeholder: 'Anlage, Fehlerbild, Kunde, Werkzeug', oninput: (e) => { suche.text = e.target.value; zeichne() } })),
      wahl('status', 'Status', [...Object.entries(STATUS), ['ruht', 'Abgelegt']]), wahl('rolle', 'Bereich', ROLLEN.map((r) => [r.id, r.titel])), wahl('anker', 'Anker', anker.map((a) => [a, a]))),
    h('p.leise', { role: 'status' }, alle.length > 0 && (liste.length ? zahl(liste.length, 'Baustein', 'Bausteine') : 'Dazu steht hier nichts. Nimm ein Wort weg oder setze einen Filter zurück.')),
    alle.length ? h('ul.register', liste.map(({ b, w }) => h('li', { 'data-k': b.id }, h('a', { href: '#/wissen/' + b.id }, siegel(w), h('span.titel', b.titel), h('span.leise', [b.ruht ? 'Abgelegt' : STATUS[w.status], rolleTitel(b.rolle), b.kritisch && 'sicherheitskritisch', datum(b.erstellt)].filter(Boolean).join(' · '))))))
      : h('div.leerseite', h('p.vorspann', 'Hier sammelt sich, was in den Freitagsrunden besprochen und von anderen bestätigt wurde.'), h('a.haupt', { href: '#/erfassen' }, 'Den Anfang machen')),
  )
}

const WER = { erfasser: 'Das kann, wer es festgehalten hat', peer: 'Das kann jemand aus dem Kollegium', fach: 'Das kann die Fachverantwortung' }
const springe = (id) => { const e = document.getElementById(id); e.scrollIntoView(); e.focus({ preventScroll: true }) }
// Was an „Widerspruchsfrei“ hängt: wer womit verglichen hat, was auffiel und wo der Vergleich aufhört.
function abgleich(b, { andere, verglichen, offen }) {
  const zeilen = verglichen.map(({ mit, art, person, zeit }) => h('li', h('a', { href: '#/wissen/' + mit }, hole('baustein', mit).titel), h('small', `${verbindungTitel(art)}. ${name(person)}, ${datum(zeit)}`)))
  // Was dagegen spricht, steht darunter mit Wortlaut. Der Rest wird nur gezählt, sein Text gehört bis zur Runde der anderen Person.
  const wartet = wartende(b, daten()).filter((a) => !vorsicht(b).some((s) => s.aufnahme === a.id)).length
  const wo = b.anker.map(an).join(' und ')
  return [
    b.anker.length > 0 && !andere.length && !offen.some((o) => o.wohin.sammlung === 'verbindung') && h('p', wartende(b, daten()).length ? `${wo.charAt(0).toUpperCase() + wo.slice(1)} steht noch kein anderer Eintrag.` : `Nichts zu vergleichen: ${wo} steht sonst kein Eintrag.`),
    wartet > 0 && h('p.hinweis', wartet === 1 ? 'Eine Notiz von jemand anderem wartet noch auf ihre Runde.' : `${wartet} Notizen von anderen warten noch auf ihre Runde.`),
    zeilen.length > 0 && [h('p', 'Verglichen mit:'), h('ul', zeilen.slice(0, 3)), zeilen.length > 3 && h('details', h('summary', `${zeilen.length - 3} weitere`), h('ul', zeilen.slice(3)))],
    warnung(vorsicht(b)),
    h('p.leise', 'Verglichen wird nur am selben Anker. Wer denselben Kessel anders benennt, bekommt keinen Vergleich. Der Azubi übersieht Gegensätze, deshalb liest ein Mensch.'),
  ]
}
function kriterium([k, titel], b, w) {
  const { ok, offen } = w.kriterien[k]
  // Fehlt nur die eigene Antwort, steht sie weiter unten auf dieser Seite.
  const hier = (o) => (o.vergleich || (o.wohin.sammlung === 'verbindung' && !hole('verbindung', o.wohin.id).bestaetigt)) && zuTun(b).length > 0
  const wer = (o) => (o.vergleich ? `${o.vergleich.slice(0, 3).map((id) => `„${hole('baustein', id).titel}“`).join(', ')}. Vergleichen kann, wer einen davon festgehalten hat, oder die Fachverantwortung` : o.wohin.sammlung === 'verbindung' ? 'Das kann die Fachverantwortung oder wer es festgehalten hat' : WER[o.wer])
  const pfad = (o) => (o.vergleich || o.wohin.sammlung === 'verbindung' ? null : o.wohin.sammlung === 'karte' ? '#/pruefen' : o.wer === 'erfasser' && b.erfasser.includes(ich().id) ? '#/freitag/' + b.id : null)
  return h('li', { 'data-k': k, class: ok ? 'ok' : 'offen' }, zeichen(ok ? 'check' : 'circle-dot'), h('div', h('b', titel), ok ? h('span.leise', 'erfüllt') : h('ul', offen.map((o) => h('li', o.text, ' ', hier(o) ? h('button.klein', { type: 'button', onclick: () => springe('vergleich') }, 'Jetzt vergleichen') : [h('small', wer(o)), pfad(o) && h('a.klein', { href: pfad(o) }, 'Dorthin')]))), k === 'widerspruchsfrei' && abgleich(b, w.kriterien[k])))
}

function seite(b) {
  const d = daten()
  const w = bewerte(b, d)
  const p = ich()
  const mein = b.erfasser.includes(p.id)
  const frei = darfFreigeben(p, b, d)
  const bestaetigt = Object.values(w.kriterien).every((k) => k.ok)
  // Ging der andere in einem dritten auf, steht dort, was zu ihm gesagt wurde. Hier stünde sonst derselbe Eintrag zweimal.
  const woanders = (x) => ![x, b].includes(ziel(x, d))
  const meine = [...d.verbindung.values()].filter((v) => [v.neu, v.alt].includes(b.id) && !woanders(d.baustein.get(v.neu === b.id ? v.alt : v.neu)))
  const alle = meine.filter((v) => !(b.ruht && !v.bestaetigt))
  const offene = b.ruht ? [] : zuTun(b)
  // Was oben zum Vergleichen steht, steht nicht noch einmal darunter.
  const verbindungen = alle.filter((v) => { const art = einordnung(v, d); return art ? art !== 'keine' : !offene.some((e) => [v.neu, v.alt].includes(e.id)) })
  const abgewiesen = alle.filter((v) => einordnung(v, d) === 'keine')
  // Von früher und ohne Bestätigung: Aufnahmen verschiedener Leute in einem Baustein.
  const zuSichten = !b.ruht && (mein || p.fachverantwortung) && inSich(b, d).length > 0
  const sicht = zuSichten && blick(b.id, [b.id, ...b.aufnahmen], () => 'Dieser Baustein hat sich gerade geändert. Sieh bitte noch einmal hin.')
  const zug = naechster(b, d, new Set())
  const nachfolger = b.ruht && ziel(b, d)
  // Speichern lässt es sich dort nicht mehr, und der Aufgegangene hat keine Taste zum Bearbeiten.
  const angefangen = b.ruht ? [] : darin(b).filter((x) => lage.s.eingabe(`${x.id}/bearbeiten/${p.id}`))
  return h('main#inhalt.baustein', { 'data-k': 'b' + b.id },
    h('a.klein.zurueck', { href: '#/wissen' }, zeichen('chevron-left'), 'Alle Bausteine'),
    angefangen.map((x) => h('p.hinweis.gross', { 'data-k': 'an' + x.id }, h('span', `Du hast an „${x.titel}“ etwas geändert und nicht gespeichert, bevor er mit diesem Baustein zusammengeführt wurde. `), h('a.klein', { href: `#/wissen/${x.id}/bearbeiten` }, 'Deinen Text ansehen'))),
    h('div.zweispaltig',
      h('article.streifen.druck',
        h('p.status', { class: w.status }, b.ruht ? `Abgelegt: ${warumAbgelegt(b, d)}` : STATUS[w.status]),
        ankerliste(b.anker),
        h('h1', { tabindex: -1 }, b.titel),
        nachfolger && nachfolger !== b && h('p', h('a.klein', { href: '#/wissen/' + nachfolger.id }, 'Weiter geht es dort', zeichen('arrow-right'))),
        blatt({ ...b, klaerungen: klaerungenVon(b, d) }, { herkunft: lage.herkunft && b.herkunft, ueberschrift: 'h2', gefahr: gefahrenIn(b) }),
        h('p.leise.wer', `${rolleTitel(b.rolle)}, festgehalten von ${b.erfasser.map(name).join(', ')} am ${datum(b.erstellt)}.`, w.status === 'kuratiert' && ` Freigegeben von ${name(b.freigabe.person)} am ${datum(b.freigabe.zeit)}.`),
        h('p.nurdruck', `Gedruckt am ${datum(new Date())}. ${w.status === 'kuratiert' ? 'Gilt für den Stand dieses Tages.' : 'Noch nicht freigegeben, bitte nicht als geprüftes Wissen verwenden.'}${w.status !== 'kuratiert' ? ' Offen: ' + KRITERIEN.filter(([k]) => !w.kriterien[k].ok).map(([, t]) => t.toLowerCase()).join(', ') + '.' : ''}`),
      ),
      h('aside.stand', { 'aria-label': 'Stand der Prüfung' },
        siegel(w, 'gross'),
        h('p.statuswort', b.ruht ? 'Abgelegt' : STATUS[w.status]),
        !b.ruht && h('ul.kriterien', KRITERIEN.map((k) => kriterium(k, b, w))),
        !b.ruht && bestaetigt && w.status !== 'kuratiert' && (vorsicht(b).length > 0 || wartende(b, d).length > 0) && h('p.hinweis', 'Lies vor der Freigabe, was unter „Widerspruchsfrei“ steht.'),
        !b.ruht && bestaetigt && w.status !== 'kuratiert' && (frei.ok
          ? h('button.haupt', { type: 'button', onclick: async () => { if (await zusammen((x) => [{ sammlung: 'baustein', id: b.id, wie: (y) => gibFrei(y, ich(), x) }])) melde('Freigegeben. Das ist jetzt kuratiertes Erfahrungswissen.') } }, zeichen('check'), 'Freigeben')
          : h('p.hinweis', `Es fehlt nur noch die Freigabe. ${frei.gruende[0]}`)),
        !b.ruht && mein && HAND.has(zug?.art) && zug.art !== 'vergleich' && h('a.haupt', { href: '#/freitag/' + b.id }, zeichen('messages-square'), 'Im Gespräch weitermachen'),
        !b.ruht && w.status !== 'kuratiert' && h('details', h('summary', 'Karte verschicken'), personenwahl(b)),
        h('div.werkzeug',
          !b.ruht && h('a.klein', { href: `#/wissen/${b.id}/bearbeiten` }, zeichen('pencil'), 'Bearbeiten'),
          h('button.klein', { type: 'button', onclick: () => print() }, zeichen('printer'), 'Drucken'),
          darfAblegen(p, b, d) && h('button.klein', { type: 'button', onclick: () => (b.ruht ? aendere('baustein', b.id, (x) => holeHervor(x, ich(), daten())) : ablegen(b.id)) }, zeichen('archive'), b.ruht ? 'Wieder hervorholen' : 'Ablegen'),
        ),
        h('label.haken', h('input', { type: 'checkbox', checked: !!lage.herkunft, onchange: (e) => { lage.herkunft = e.target.checked; zeichne() } }), h('span', 'Bei jedem Satz zeigen, woher er kommt')),
      ),
    ),
    offene.length > 0 && h('section.teil', h('h2#vergleich', { tabindex: -1 }, 'Noch zu vergleichen'), h('div.verbindung', { 'data-k': 'vergleich' }, vergleich(b, { kopf: (text) => h('p.frage', text) }))),
    verbindungen.length + abgewiesen.length > 0 && h('section.teil', h('h2', 'Was damit zusammenhängt'), verbindungen.map((v) => verbindungsblock(v, b)),
      abgewiesen.length > 0 && h('details', { 'data-k': 'abgewiesen' }, h('summary', `${zahl(abgewiesen.length, 'Vermutung', 'Vermutungen')} abgewiesen, kein Zusammenhang`), abgewiesen.map((v) => verbindungsblock(v, b)))),
    h('section.teil', h('h2#quellen', { tabindex: -1 }, 'Woraus es entstanden ist'),
      zuSichten && h('p.hinweis.gross', `Diese Aufnahmen stammen von verschiedenen Leuten. Ob sie zusammengehören, hat noch niemand bestätigt.${w.status === 'kuratiert' ? ' Die Freigabe gilt weiter. Löst du eine heraus, braucht es eine neue.' : ''}`, h('span.wege', h('button.neben', { type: 'button', onclick: () => sicht.antworte((d) => [{ sammlung: 'baustein', id: b.id, wie: (x) => sichte(x, ich(), new Date(), d) }]) }, 'Gehört zusammen'))),
      h('div.abrisse', b.aufnahmen.map((id) => h('div', { 'data-k': id }, abriss(id), zuSichten && hole('aufnahme', id) && gehoertNichtDazu(b, id)))),
      b.gespraech.some((g) => g.zeit) && h('details', h('summary', 'Das Gespräch dazu'), h('dl.nachlesen', b.gespraech.filter((g) => g.zeit).map((g) => [h('dt', g.frage), h('dd', g.antwort || 'Übersprungen')])))),
    h('section.teil', h('h2', 'Verlauf'), h('ol.verlaufsliste', verlauf(b, d, w, meine).map((e) => h('li', h('time', { datetime: e.zeit }, `${datum(e.zeit)}, ${uhr(e.zeit)}`), h('div', e.text, e.zitat && h('blockquote', e.zitat))))),
      h('p.leise', 'Der Verlauf zeigt, was wann geschah. Frühere Fassungen des Textes hebt die App nicht auf.')),
  )
}

function verlauf(b, d, w, verbindungen) {
  const liste = b.aufnahmen.map((id) => d.aufnahme.get(id)).filter(Boolean).map((a) => ({ zeit: a.zeitpunkt, text: `Aufgenommen, ${artTitel(a.art)}, ${rolleTitel(d.person.get(a.person)?.rolle)}` }))
  liste.push({ zeit: b.erstellt, text: `In der Freitagsrunde der Woche ${Number(woche(new Date(b.erstellt)).kennung.slice(6))} zum Baustein geworden` })
  const antworten = b.gespraech.filter((g) => g.antwort)
  if (antworten.length) liste.push({ zeit: antworten.map((g) => g.zeit).sort().at(-1), text: `Im Gespräch ergänzt, ${zahl(antworten.length, 'Antwort', 'Antworten')}` })
  for (const v of verbindungen) {
    const andere = d.baustein.get(v.neu === b.id ? v.alt : v.neu)?.titel
    if (v.bestaetigt) liste.push({ zeit: v.bestaetigt.zeit, text: `${name(v.bestaetigt.person)} vergleicht mit „${andere}“: ${verbindungTitel(v.bestaetigt.art)}` })
    if (v.klaerung) liste.push({ zeit: v.klaerung.zeit, text: `${name(v.klaerung.person)} klärt, wann welcher Weg gilt`, zitat: v.klaerung.text })
  }
  for (const k of d.karte.values()) {
    if (k.baustein !== b.id) continue
    liste.push({ zeit: k.verschickt, text: `Karte an ${name(k.person)}, ${{ app: 'in der App', datei: 'als Datei', nachricht: 'als Nachricht' }[k.weg]}` })
    if (!k.antwort) continue
    liste.push({ zeit: k.antwort.zeit, text: `${name(k.person)} antwortet: ${urteilstext(k.antwort)}${k.antwort.uebertragen ? ' (von Hand übertragen)' : ''}${zaehltNoch(k, k.antwort, b, d) ? '' : '. Bezieht sich auf eine ältere Fassung und zählt nicht mehr'}`, zitat: k.antwort.kommentar })
    if (k.antwort.einwand) liste.push({ zeit: k.antwort.einwand.zeit, text: `${name(k.antwort.einwand.person)} klärt den Einwand`, zitat: k.antwort.einwand.grund })
  }
  if (b.freigabe) liste.push({ zeit: b.freigabe.zeit, text: `Freigegeben von ${name(b.freigabe.person)}${w.status === 'kuratiert' ? '' : b.freigabe.stand === w.stand ? '. Gilt gerade nicht, oben steht, was dafür fehlt' : '. Gilt nicht mehr, weil sich seitdem etwas geändert hat'}` })
  if (b.gesichtet) liste.push({ zeit: b.gesichtet.zeit, text: `${name(b.gesichtet.person)} bestätigt, dass die Aufnahmen zusammengehören` })
  if (b.ruht) liste.push({ zeit: b.ruht.zeit, text: `Abgelegt: ${warumAbgelegt(b, d)}` })
  return liste.sort((x, y) => y.zeit.localeCompare(x.zeit))
}

function ablegen(id) {
  const ort = `${id}/ruht/${ich().id}`
  // Was abgelegt ist, hält niemanden mehr auf. Das soll niemand aus Versehen auslösen.
  const hinweis = (weg) => weg.length > 0 && h('p.hinweis', `Offen ist noch ein Widerspruch zu ${nenne(weg)}. Mit dem Ablegen fällt er weg, ohne dass ihn jemand geklärt hat.`)
  zeigeDialog(() => h('form', { onsubmit: async (e) => {
    e.preventDefault()
    if (await zusammen((d) => [{ sammlung: 'baustein', id, wie: (b) => legeAb(b, lage.s.eingabe(ort) ?? '', ich(), d) }], { erledigt: [ort] })) schliesseDialog()
  } },
    h('h2', 'Baustein ablegen'), h('p', 'Er verschwindet aus Suche und Abgleich, lässt sich aber wieder hervorholen.'), hinweis(imStreitMit(hole('baustein', id))),
    h('label.feld', { for: 'grund' }, 'Warum gilt er nicht mehr?', textfeld({ id: 'grund', ort, max: 500 })),
    h('div.dialogfuss', h('button.haupt', 'Ablegen'), h('button.neben', { type: 'button', onclick: schliesseDialog }, 'Abbrechen'))))
}
