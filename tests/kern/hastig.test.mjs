import test from 'node:test'
import assert from 'node:assert/strict'
import { inhalt } from '../../src/kern/entwurf.js'
import { welt } from './hilfe.mjs'

// Notizen, wie man sie im Stehen tippt: klein, verkürzt, vertippt, im Dialekt.

// [Anker, frühere Notiz, neue Notiz, erwartete Einordnung oder null]
const PAARE = [
  // Echte Widersprüche
  ['Pumpe B3', 'Druck schwankt. Zuerst die Steuerung neu gestartet.', 'druck schwankt wieder. erst den bypass geprüft', 'widerspricht'],
  ['Luftfilter 7', 'filter mit druckluft ausgeblasen, läuft wieder', 'filter net ausblasen, gewebe geht kaputt. tauschen', 'widerspricht'],
  ['Getriebe 2', 'Ablassschraube mit 35 Nm angezogen', 'ablassschraube 45 Nm, nicht mehr', 'widerspricht'],
  ['Kühltor 2', 'Laufrollen fetten, aber nicht die Schiene', 'Laufrollen und Schiene gefettet', 'widerspricht'],
  ['Presse 2', 'Öltemperatur max 60 Grad, drüber geht sie in Störung', 'öltemperatur bis 70 grad is ok laut hersteller', 'widerspricht'],
  ['Pumpe P9', 'dichtung mit fett eingesetzt', 'dichtung ohne fett einsetzen, war falsche dichtung drin', 'widerspricht'],
  ['Förderer 3', 'kette alle 6 monate schmieren', 'kette alle 12 monate schmieren', 'widerspricht'],
  ['Objekt 14', 'parken nur hinten', 'parken nur vorne', 'widerspricht'],
  ['Ventil V4', 'deckelschrauben 80 Nm angezogen', 'deckelschrauben 60 Nm angezogen, mehr reisst das gewinde aus', 'widerspricht'],
  ['Ventil V4', 'zuerst steuerung neu gestartet', 'steuerung nie neu starten, zuerst bypass prüfen', 'widerspricht'],
  ['Schieber 4', 'Nach dem Spülen das Handrad langsam zudrehen', 'Nach dem Spülen das Handrad langsam aufdrehen', 'widerspricht'],
  // Eine Bedingung mehr ist kein Widerspruch
  ['Pumpe B3', 'Druck schwankt. Zuerst die Steuerung neu gestartet.', 'Druck schwankt nur beim Anfahren. Zuerst Rampe am Umrichter verlängert.', 'praezisiert'],
  // Dasselbe noch einmal
  ['Kühltor 2', 'Tor bleibt auf halber Höhe stehen. Die Lichtschranke gereinigt.', 'tor bleibt wieder auf halber höhe stehn, lichtschranke gereinigt', 'verwandt'],
  ['Kühltor 2', 'Tor bleibt auf halber Höhe stehen. Die Lichtschranke gereinigt.', 'Tor blieb wieder halb oben hängen. Lichtschranke gereinigt', 'verwandt'],
  // Sieht nach Widerspruch aus, ist keiner
  ['Pumpe B3', 'Druck schwankt. Zuerst die Steuerung neu gestartet.', 'druk schwangt, erst mal steuerung neu gestartet hat nix gebracht', 'verwandt'],
  ['Schaltschrank 4', 'Klemme war heiß. Danach die Klemmen der Einspeisung nachgezogen.', 'klemmen net nachgezogen weil anlage lief, kommt beim nächsten stillstand dran', 'verwandt'],
  ['Presse 2', 'Öltemperatur max 60 Grad, drüber geht sie in Störung', 'Öl war heut bei 65 Grad, kühler verdreckt', null],
  ['Getriebe 2', 'Ablassschraube mit 35 Nm angezogen', 'Deckelschrauben 12 Nm über kreuz', null],
  ['Kompressor 1', 'Enddruck auf 8 bar gestellt', 'stand heut bei 5,2 bar, muss ma beobachten', null],
  ['Pumpe B3', 'Druck schwankt. Zuerst die Steuerung neu gestartet.', 'Dichtung am Flansch tropft. Zuerst die Schrauben nachgezogen.', null],
  ['Förderband 1', 'Band läuft schief. Die Umlenkrolle nachgestellt.', 'band steht. notaus war gedrückt :-) nix kaputt', null],
]

// Weder gleich noch Widerspruch: Gemeint sind verschiedene Teile, Orte oder Mengen.
const ANDERES = [
  ['Flansch DN80', 'schrauben M12 mit 80 Nm angezogen', 'flansch schrauben M16 mit 200 Nm angezogen'],
  ['Verteiler 1', 'Ventil V3 auf 2 bar eingestellt', 'Ventil V5 auf 4 bar eingestellt'],
  ['Trockner 2', 'Abluft 40 Grad einstellen', 'Zuluft 75 Grad einstellen'],
]
// Vielleicht zwei Fälle, vielleicht zwei Meinungen. Das weiß nur der Mensch, also fragt der Azubi.
const VIELLEICHT = [
  ['Schweißgerät 1', 'dicke Folie mit 180 Grad schweißen', 'dünne Folie mit 150 Grad schweißen'],
  ['Angebote', 'Bei 10 Stück 5 % Rabatt gegeben', 'Bei 50 Stück 8 % Rabatt gegeben'],
  ['Presse 2', 'Filter links gereinigt', 'Filter rechts gereinigt'],
]
const vorschlaege = (wert, alt, neu) => {
  const w = welt()
  w.notiz(w.a, alt, { wert, art: 'handgriff', tag: 14 })
  w.runde(w.a, new Date(2026, 11, 18, 9))
  w.notiz(w.b, neu, { wert, art: 'handgriff' })
  return w.verbindungen(w.runde(w.b)[0]).map((v) => v.vorschlag)
}
for (const [wert, alt, neu] of ANDERES) test(`Abgleich: „${neu}“ meint anderes als „${alt}“`, () => {
  const da = vorschlaege(wert, alt, neu)
  assert.ok(!da.some((v) => ['widerspricht', 'gleich'].includes(v.art)), JSON.stringify(da))
})
for (const [wert, alt, neu] of VIELLEICHT) test(`Abgleich: Bei „${neu}“ und „${alt}“ fragt der Azubi`, () => {
  assert.deepEqual(vorschlaege(wert, alt, neu).map((v) => [v.art, v.unsicher]), [['widerspricht', true]])
})

for (const [wert, alt, neu, soll] of PAARE) test(`Abgleich: „${neu}“ gegen „${alt}“`, () => {
  const w = welt()
  w.notiz(w.a, alt, { wert, tag: 14 })
  w.runde(w.a, new Date(2026, 11, 18, 9))
  w.notiz(w.b, neu, { wert })
  const [b] = w.runde(w.b)
  assert.deepEqual(w.verbindungen(b).map((v) => v.vorschlag.art), soll ? [soll] : [])
  // Derselbe Text an einer anderen Anlage ist nie mehr als verwandt.
  w.notiz(w.c, neu, { wert: 'Mischer 9' })
  const [fremd] = w.runde(w.c)
  assert.ok(w.verbindungen(fremd).every((v) => v.vorschlag.art === 'verwandt'))
})

// [Rolle, Art, Anker, Notiz, muss vorkommen, darf nicht vorkommen]
const NOTIZEN = [
  ['a', 'stoerung', 'Pumpe B3', 'pumpe b3 druck schwankt wieder. bypass zu, sensor ok, war luft drin. entlüftet', /drucklos/, /bei Pumpe B3 entlüftet/],
  ['a', 'hilfsmittel', 'Dachlüfter 3', '13er schlüssel und stirnlampe mitnehmen, unterm dach is kein licht', /was machst du damit\?/, /Woran merkst/],
  ['a', 'stoerung', 'Förderband 1', 'band steht. notaus war gedrückt :-) nix kaputt', /Was machst du dann als Erstes\?/, /als du/],
  ['a', 'grenzwert', 'Kompressor 1', 'stand heut bei 5,2 bar, muss ma beobachten', /Ab welchem Wert wird es ernst\?/, /Wann passt/],
  ['a', 'stoerung', null, 'i woiß ned was des war, isch von allein wieder ganga', /An welcher Anlage/, /als du/],
  ['a', 'sicherheit', 'Halle 2', 'nicht unter der last durchlaufen!! kran hat ruckler', /Bei welcher Arbeit/, /Wie sorgst du/],
  ['a', 'loesung', 'Halle 2', 'beleuchtung hinten flackert manchmal. starter getauscht, 3 stk mitnehmen', /Du schreibst „manchmal“/, /woran merkst/i],
  ['b', 'stoerung', 'Pumpe B3', 'druk schwangt, erst mal steuerung neu gestartet hat nix gebracht', /Was hat am Ende geholfen\?/, /zuerst die Steuerung/],
  ['b', 'loesung', 'Schaltschrank 4', 'Lüftermatte getauscht (Strom aus), schrank war 48 grad', /keine Spannung mehr/, /48 grad“ nicht/],
  ['b', 'grenzwert', 'Kompressor 1', 'vordruck 6 bar, enddruck 9,5 bar', /Wobei brauchst du diese Werte\?/, /drucklos/],
  ['b', 'entscheidung', 'Schaltschrank 4', 'klemmen net nachgezogen weil anlage lief, kommt beim nächsten stillstand dran', /stattdessen/, /als du/],
  // Was schon dasteht, wird nicht noch einmal gefragt.
  ['b', 'stoerung', 'Rolltor 4', 'rolltor geht nimmer zu, endschalter verbogen. grad gebogen, geht wieder', /grad gebogen/, /Was machst du dann als Erstes/],
  ['b', 'stoerung', 'Aufzug 1', 'fu geht auf überstrom beim hochfahren, bremse hat net aufgemacht', /Was machst du dann als Erstes/, /dass das nötig ist/],
  ['b', 'stoerung', 'Pumpe B3', 'druck schwankt. morgen nochmal schaun', /Was machst du dann als Erstes/, /diesem Schritt/],
  ['b', 'loesung', 'SPS Linie 2', 'abschlusswiderstand stand auf on mitten in der linie -> aus, bus läuft', /„aus, bus läuft“. Wenn das nicht hilft/, /mitten in der linie“/],
  ['a', 'handgriff', 'Kühler 2', 'innenreinigung', /Wie gehst du dabei vor\?/, /diesem Schritt/],
  ['a', 'handgriff', 'Rohrbrücke 1', 'bogen 90 grad gedreht, dann passt die halterung', /Wann steht das an\?/, /Hitze/],
  ['c', 'handgriff', 'Lüfter 3', 'deckel geht nur ab wenn man die 2 schrauben hinten zuerst löst, sonst verkantet', /zuerst löst/, /„nur ab wenn man“/],
  ['buero', 'hindernis', 'Demokunde 07', 'aufzug kaputt, alles in 4. stock getragen', /beim nächsten Mal anders\?/, /damit umgegangen/],
  ['buero', 'sonderfall', 'Retouren', 'retoure ohne ls, kd nochmal angerufen wg auftragsnr', /vertritt|Wann geht das so nicht/, /anläuft|drucklos|Spannung/],
  ['buero', 'rueckfrage', 'Demokunde 01', 'kd fragt immer nach zeugnis 3.1, liegt im ordner qualität', /Was antwortest du darauf\?/, /3\.1“ nicht/],
]

for (const [wer, art, wert, text, muss, nie] of NOTIZEN) test(`Fragen zu „${text}“`, () => {
  const w = welt()
  w.notiz(w[wer], text, { art, wert, typ: wert === 'Retouren' ? 'prozess' : wert?.startsWith('Demokunde') ? 'kunde' : 'anlage' })
  const [b] = w.runde(w[wer])
  const alle = b.gespraech.map((g) => g.frage).join('\n')
  assert.ok(b.gespraech.length >= 1 && b.gespraech.length <= 3)
  assert.match(alle, muss)
  assert.doesNotMatch(alle, nie)
  // Nichts dazugedichtet und nichts verloren.
  for (const s of inhalt(b)) assert.ok(text.includes(s.text), s.text)
  const drin = inhalt(b).map((s) => s.text).join(' ')
  for (const wort of text.match(/\p{L}{4,}/gu)) assert.ok(drin.includes(wort), `„${wort}“ fehlt im Baustein`)
})

test('Derselbe Schritt in anderen Worten führt nicht zu „Wann braucht es beides?“', () => {
  const w = welt()
  const kunde = { typ: 'kunde', wert: 'Demokunde 02', art: 'erwartung' }
  w.notiz(w.a, 'Will zuerst die alte Anlage gezeigt haben. Zeit dafür einplanen, sonst wird der Termin zu knapp.', { ...kunde, tag: 14 })
  w.runde(w.a, new Date(2026, 11, 18, 9))
  w.notiz(w.b, 'will die alte anlage zeigen, eine halbe std einplanen', kunde)
  assert.doesNotMatch(w.runde(w.b)[0].gespraech.map((g) => g.frage).join(), /beides/)
  const v = welt()
  v.notiz(v.a, 'Druck schwankt. Die Steuerung neu gestartet.', { tag: 14 })
  v.runde(v.a, new Date(2026, 11, 18, 9))
  v.notiz(v.b, 'druck schwankt wieder. war luft drin. entlüftet')
  assert.match(v.runde(v.b)[0].gespraech.map((g) => g.frage).join(), /beides/)
})
