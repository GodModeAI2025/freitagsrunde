// Prüft src/speicher.js und src/ton.js in echten Browsern per Doppelklick, nacheinander.
// Aufruf: node tests/speicher.mjs [chromium|firefox|webkit] [Teil eines Fallnamens]
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { baue } from '../tools/build.mjs'
import { arten, fall, gewaehlt, lege, profil, schluss } from './treiber.mjs'

const { 'index.html': html } = await baue({
  start: `
    import { oeffne } from './speicher.js'
    import { neu, kennung, leer } from './kern/typen.js'
    import { packe, lies } from './kern/sicherung.js'
    import { beispiel } from './kern/beispiel.js'
    import { aendereInhalt, starte } from './kern/runde.js'
    import { legeAb } from './kern/stand.js'
    import { GRENZE, nimmAuf } from './ton.js'
    const ereignisse = []
    const satz = (sammlung, werte) => { const s = neu(sammlung, werte); return { sammlung, id: s.id, wie: () => s } }
    window.P = {
      neu, kennung, leer, packe, lies, beispiel, starte, aendereInhalt, legeAb, nimmAuf, GRENZE, ereignisse, satz,
      async auf(bereich) {
        P.s = await oeffne(bereich)
        P.s.beobachte((e) => ereignisse.push(e))
      },
      // Eine Person, eine Aufnahme mit Tonnotiz und ein Baustein, der auf die Aufnahme zeigt.
      async grund() {
        const person = satz('person', { name: 'MT 1', rolle: 'monteur' })
        const bytes = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) % 256)
        const ton = satz('ton', { blob: new Blob([bytes], { type: 'audio/webm;codecs=opus' }), typ: 'audio/webm;codecs=opus', dauer: 2.5 })
        const aufnahme = satz('aufnahme', { person: person.id, art: 'stoerung', anker: [{ typ: 'anlage', wert: 'Pumpe B3' }], text: 'Erst den Bypass prüfen.', ton: ton.id, zeitpunkt: new Date().toISOString() })
        const baustein = satz('baustein', { titel: 'Pumpe B3 läuft nicht an', rolle: 'monteur', erfasser: [person.id], aufnahmen: [aufnahme.id] })
        await P.s.zusammen([person, ton, aufnahme, baustein])
        return { person: person.id, ton: ton.id, aufnahme: aufnahme.id, baustein: baustein.id }
      },
      bild: () => JSON.stringify(Object.fromEntries(Object.entries(P.s.daten).map(([n, m]) => [n, [...m.values()].sort((a, b) => (a.id < b.id ? -1 : 1))]))),
      bytes: async (id) => { const t = await P.s.ton(id); return t && { typ: t.typ, art: t.blob.type, summe: [...new Uint8Array(await t.blob.arrayBuffer())].reduce((s, b) => (s * 31 + b) % 1e9, 7), laenge: t.blob.size } },
      versuch: (tue) => tue().then((wert) => ({ wert }), (e) => ({ art: e.art, text: e.message })),
    }`,
})
const adresse = lege('speicher.html', html)

async function fenster(f, { vorher, bereich = 'eigen' } = {}) {
  const p = await f.ctx.newPage()
  if (vorher) await p.addInitScript(vorher)
  await p.goto(adresse)
  await p.waitForFunction(() => window.P)
  await p.evaluate((b) => P.auf(b), bereich)
  return p
}
const bis = (p, fn, wert) => p.waitForFunction(fn, wert, { polling: 20 })
async function mitProfil(name, tue, erlaubt = []) {
  const f = await profil(name)
  try {
    const notiz = await tue(f)
    assert.deepEqual(f.fehler.filter((t) => !erlaubt.some((e) => t.includes(e))), [])
    return notiz
  } finally {
    await f.ctx.close()
    rmSync(f.ort, { recursive: true, force: true })
  }
}
const OHNE_KANAL = () => (window.BroadcastChannel = undefined)
const BLIND = () => {
  window.BroadcastChannel = undefined
  Object.defineProperty(document, 'hidden', { get: () => true })
}

// Beendet nur Prozesse, deren Aufruf dieses Profil nennt oder die darin Dateien offen haben.
const prozesse = (ort) => execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((z) => z.includes(ort)).map((z) => parseInt(z)).filter((pid) => pid !== process.pid)
const haelt = (ort) => spawnSync('lsof', ['-t', '+D', ort], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).map(Number)
const toete = (pids) => {
  for (const pid of pids)
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // Ist mit seinem Elternprozess schon gegangen.
    }
}

for (const name of gewaehlt) {
  await fall(`${name}: zwei Fenster ändern verschiedene Felder desselben Satzes`, () =>
    mitProfil(name, async (f) => {
      const zeiten = []
      for (const vorher of [undefined, OHNE_KANAL]) {
        const p = await fenster(f, { vorher })
        const id = await p.evaluate(() => P.grund())
        const q = await fenster(f, { vorher })
        const blind = await fenster(f, { vorher: BLIND })
        const eintraege = (x, wer) =>
          x.evaluate(async ([id, wer]) => {
            for (let n = 1; n <= 15; n++) {
              await P.s.aendere('aufnahme', id.aufnahme, (s) => ({ ...s, ...(wer === 'p' ? { text: 'p' + n } : wer === 'q' ? { anker: [{ typ: 'anlage', wert: 'q' + n }] } : { freigabe: 'freitag' }) }))
              await P.s.aendere('person', id.person, (s) => ({ ...s, gebiete: [...s.gebiete, wer + n] }))
            }
          }, [id, wer])
        await Promise.all([eintraege(p, 'p'), eintraege(q, 'q'), eintraege(blind, 'b')])
        const beginn = performance.now()
        const da = (i) => P.s.daten.person.get(i.person).gebiete.length === 45 && P.s.daten.aufnahme.get(i.aufnahme).rev === 46
        await Promise.all([bis(p, da, id), bis(q, da, id)])
        zeiten.push(Math.round(performance.now() - beginn))
        for (const x of [p, q]) {
          const { text, anker, freigabe } = await x.evaluate((i) => P.s.daten.aufnahme.get(i), id.aufnahme)
          assert.deepEqual([text, anker[0].wert, freigabe], ['p15', 'q15', 'freitag'])
        }
        // Das blinde Fenster hat von allem nichts erfahren und schreibt trotzdem auf dem frischen Stand.
        await p.evaluate((i) => P.s.aendere('aufnahme', i, (s) => ({ ...s, text: 'neuer Text' })), id.aufnahme)
        assert.equal((await blind.evaluate((i) => P.s.daten.aufnahme.get(i).text, id.aufnahme)) === 'neuer Text', false, 'das blinde Fenster ist nicht blind')
        await blind.evaluate((i) => P.s.aendere('aufnahme', i, (s) => ({ ...s, freigabe: 'privat' })), id.aufnahme)
        assert.deepEqual(await blind.evaluate((i) => [P.s.daten.aufnahme.get(i).text, P.s.daten.aufnahme.get(i).freigabe], id.aufnahme), ['neuer Text', 'privat'])
        for (const x of [p, q, blind]) await x.close()
      }
      return `90 Änderungen aus drei Fenstern, keine verloren, Abgleich nach ${zeiten[0]} ms, ohne Kanal nach ${zeiten[1]} ms`
    }))

  await fall(`${name}: Eingabe übersteht fremde Änderung und Neuladen, zählt nicht als Änderung`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      const id = await p.evaluate(() => P.grund())
      const q = await fenster(f)
      await p.evaluate((i) => P.s.merke(i.aufnahme + '/text', { text: 'halb getippt', basis: 'Erst den Bypass prüfen.' }), id)
      await new Promise((ok) => setTimeout(ok, 2500))
      assert.deepEqual(await q.evaluate(() => P.ereignisse), [], 'Tippen weckt das andere Fenster nicht')
      await q.evaluate((i) => P.s.aendere('aufnahme', i.aufnahme, (s) => ({ ...s, text: 'fremd geändert' })), id)
      await bis(p, (i) => P.s.daten.aufnahme.get(i.aufnahme).text === 'fremd geändert', id)
      assert.equal(await p.evaluate((i) => P.s.eingabe(i.aufnahme + '/text').text, id), 'halb getippt')
      await p.reload()
      await p.evaluate(() => P.auf('eigen'))
      assert.deepEqual(await p.evaluate((i) => P.s.eingabe(i.aufnahme + '/text'), id), { text: 'halb getippt', basis: 'Erst den Bypass prüfen.' })

      // Letzter Buchstabe und Speichern im selben Augenblick: Die Eingabe darf danach nicht wieder auftauchen.
      await p.evaluate(async (i) => {
        const ort = i.aufnahme + '/text'
        for (const text of ['a', 'ab', 'abc']) P.s.merke(ort, { text })
        await P.s.aendere('aufnahme', i.aufnahme, (s) => ({ ...s, text: P.s.eingabe(ort).text }), { erledigt: [ort] })
      }, id)
      await p.reload()
      await p.evaluate(() => P.auf('eigen'))
      assert.deepEqual(await p.evaluate((i) => [P.s.eingabe(i.aufnahme + '/text') ?? null, P.s.daten.aufnahme.get(i.aufnahme).text], id), [null, 'abc'])

      await p.evaluate((i) => P.s.merke(i.aufnahme + '/text', 'weg damit'), id)
      await p.evaluate((i) => P.s.merke(i.aufnahme + '/text', undefined), id)
      await p.reload()
      await p.evaluate(() => P.auf('eigen'))
      assert.equal(await p.evaluate((i) => P.s.eingabe(i.aufnahme + '/text') ?? null, id), null, 'verworfen')
    }))

  await fall(`${name}: Löschen gegen Tippen, Ton geht mit, Verweis bleibt`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      const id = await p.evaluate(() => P.grund())
      const q = await fenster(f, { vorher: BLIND })
      await p.evaluate((i) => P.s.merke(i.aufnahme + '/text', 'Entwurf'), id)
      assert.equal((await p.evaluate((i) => P.bytes(i.ton), id)).laenge, 5000)
      await p.evaluate((i) => P.s.aendere('aufnahme', i.aufnahme, () => null), id)
      assert.deepEqual(await p.evaluate(async (i) => [(await P.s.alles()).ton.size, P.s.daten.aufnahme.size, P.s.daten.baustein.get(i.baustein).aufnahmen[0] === i.aufnahme], id), [0, 0, true])
      for (const wie of ['(s) => ({ ...s, text: "x" })', '(s) => ({ ...s, anker: s.anker.slice(1) })'])
        assert.equal((await q.evaluate(([i, w]) => P.versuch(() => P.s.aendere('aufnahme', i.aufnahme, w === 0 ? (s) => ({ ...s, text: 'x' }) : (s) => ({ ...s, anker: s.anker.slice(1) }))), [id, wie.includes('slice') ? 1 : 0])).art, 'weg')
      const r = await fenster(f)
      assert.deepEqual(await r.evaluate((i) => [P.s.daten.aufnahme.size, P.s.eingabe(i.aufnahme + '/text') ?? null], id), [0, null], 'mit dem Satz geht auch seine Eingabe')
      const { ok, fehler } = await r.evaluate(async () => P.lies(await P.packe(await P.s.alles(), new Date())))
      assert.deepEqual([ok, fehler], [true, []], 'Sicherung mit gelöschter Aufnahme bleibt lesbar')
    }))

  await fall(`${name}: eine Änderung wirft, nichts geschieht`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      const id = await p.evaluate(() => P.grund())
      const vorher = await p.evaluate(() => P.bild())
      const faelle = await p.evaluate(async (i) => {
        'use strict'
        const gut = { sammlung: 'person', id: i.person, wie: (s) => ({ ...s, name: 'geändert' }) }
        const mit = (wie, sammlung = 'aufnahme') => P.versuch(() => P.s.zusammen([gut, { sammlung, id: i[sammlung], wie }]))
        return [
          await mit(() => { throw Error('Regel sagt nein') }),
          await mit((s) => ({ ...s, fremdes: 1 })),
          await mit((s) => ({ ...s, art: 'gibt es nicht' })),
          await mit((s) => { s.text = 'heimlich'; return s }),
          await mit((s) => { s.anker.push({}); return { ...s } }),
        ]
      }, id)
      assert.deepEqual(faelle.map((x) => x.art ?? 'eigen'), ['eigen', 'ungueltig', 'ungueltig', 'eigen', 'eigen'])
      assert.equal(faelle[0].text, 'Regel sagt nein')
      assert.equal(await p.evaluate(() => P.bild()), vorher)
      const q = await fenster(f)
      assert.equal(await q.evaluate(() => P.bild()), vorher)
      // Nichts darf ins Leere zeigen, sonst wird die eigene Sicherung unlesbar.
      const leere = await p.evaluate(async (i) => {
        const alt = P.s.daten.aufnahme.get(i.aufnahme)
        const raus = [
          await P.versuch(() => P.s.aendere('person', i.person, () => null)),
          await P.versuch(() => P.s.zusammen([P.satz('karte', { baustein: '0'.repeat(32), stand: 'x', person: i.person, weg: 'app', verschickt: new Date().toISOString() })])),
          await P.versuch(() => P.s.aendere('aufnahme', i.aufnahme, (s) => ({ ...s, ton: '0'.repeat(32) }))),
        ]
        const ton = await P.s.ton(i.ton)
        await P.s.aendere('aufnahme', i.aufnahme, () => null)
        const zurueck = { sammlung: 'aufnahme', id: alt.id, wie: () => alt }
        raus.push(await P.versuch(() => P.s.zusammen([zurueck])))
        await P.s.zusammen([{ sammlung: 'ton', id: ton.id, wie: () => ton }, zurueck])
        return [...raus.map((r) => r.art), P.lies(await P.packe(await P.s.alles(), new Date())).ok, (await P.bytes(i.ton)).laenge]
      }, id)
      assert.deepEqual(leere, ['verweis', 'verweis', 'verweis', 'verweis', true, 5000])
      // Die Funktionsform rechnet auf dem frischesten Stand, auch im Fenster, das nichts mitbekommen hat.
      const blind = await fenster(f, { vorher: BLIND })
      await p.evaluate((i) => P.s.aendere('person', i.person, (s) => ({ ...s, name: 'MT 2' })), id)
      assert.equal(await blind.evaluate(async (i) => {
        let gesehen
        await P.s.zusammen((daten) => (gesehen = daten.person.get(i.person).name, []))
        return gesehen
      }, id), 'MT 2')
    }))

  await fall(`${name}: beschädigter Satz wird genannt, bleibt liegen und hält nichts auf`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      const id = await p.evaluate(() => P.grund())
      // Schreibt am Speicher vorbei, wie eine fremde Fassung es täte.
      await p.evaluate((i) => new Promise((ok, nein) => {
        const r = indexedDB.open('freitagsrunde')
        r.onsuccess = () => {
          const t = r.result.transaction('baustein', 'readwrite')
          t.objectStore('baustein').put({ id: i.baustein, titel: 7 })
          t.oncomplete = () => (r.result.close(), ok())
          t.onabort = nein
        }
      }), id)
      const q = await fenster(f)
      const r = await q.evaluate(async (i) => {
        await P.s.aendere('aufnahme', i.aufnahme, () => null)
        await P.s.aendere('person', i.person, () => null)
        return { unlesbar: P.s.unlesbar.map((u) => [u.sammlung, u.satz.titel, u.grund.length > 5]), rest: P.s.daten.baustein.size + P.s.daten.person.size }
      }, id)
      assert.deepEqual(r, { unlesbar: [['baustein', 7, true]], rest: 0 })
      const s = await fenster(f)
      assert.equal(await s.evaluate(() => P.s.unlesbar.length), 1)
    }))

  await fall(`${name}: Absturz mitten in der Eingabe`, async () => {
    // Die Testbauten von Chromium verwerfen nach Abstürzen manchmal die ganze Datenbank, deshalb das ausgelieferte Chrome.
    const mehr = name === 'chromium' ? { channel: 'chrome' } : {}
    const f = await profil(name, mehr)
    let p = await fenster(f)
    const id = await p.evaluate(() => P.grund())
    let ort
    for (let n = 1; n <= 3; n++) {
      let gesichert = 0
      await p.exposeFunction('melde', (zahl) => void (gesichert = zahl))
      p.evaluate(async (i) => {
        for (let zahl = 1; ; zahl++) if (await P.s.merke(i.aufnahme + '/text', { text: 'x'.repeat(200), zahl })) await melde(zahl)
      }, id).catch(() => {}) // Endet mit dem Browser.
      while (gesichert < 5) await new Promise((ok) => setTimeout(ok, 5))
      ort = f.ort
      const zu = new Promise((ok) => f.ctx.once('close', ok))
      toete([...new Set([...prozesse(ort), ...haelt(ort)])])
      await zu
      for (const ende = Date.now() + 30000; prozesse(ort).length || haelt(ort).length; ) {
        assert.ok(Date.now() < ende, 'Prozesse bleiben offen')
        toete(haelt(ort))
        await new Promise((ok) => setTimeout(ok, 100))
      }
      Object.assign(f, await profil(name, { ort, ...mehr }))
      p = await fenster(f)
      const { eingabe, text, ton } = await p.evaluate(async (i) => ({ eingabe: P.s.eingabe(i.aufnahme + '/text'), text: P.s.daten.aufnahme.get(i.aufnahme)?.text, ton: (await P.bytes(i.ton))?.laenge }), id)
      assert.ok(eingabe?.zahl >= gesichert, `bestätigt war ${gesichert}, da ist ${eingabe?.zahl}`)
      assert.deepEqual([text, ton], ['Erst den Bypass prüfen.', 5000])
    }
    assert.deepEqual(f.fehler, [])
    await f.ctx.close()
    rmSync(ort, { recursive: true, force: true })
    return '3 Abstürze, jede bestätigte Eingabe war danach da'
  })

  await fall(`${name}: volle Datenbank`, () =>
    mitProfil(name, async (f) => {
      const vorher = () => {
        const echt = IDBObjectStore.prototype.put
        const kein = () => new DOMException('kein Platz', 'QuotaExceededError')
        IDBObjectStore.prototype.put = function (...werte) {
          if (window.voll === 'wirft') throw kein()
          const r = echt.apply(this, werte)
          // WebKit bricht so ab: später und ohne Grund.
          if (window.voll === 'bricht') this.transaction.abort()
          return r
        }
      }
      const p = await fenster(f, { vorher })
      const id = await p.evaluate(() => P.grund())
      const bild = await p.evaluate(() => P.bild())
      for (const [art, erwartet] of [['wirft', 'voll'], ['bricht', 'browser']]) {
        const r = await p.evaluate(async ([i, art]) => {
          const ort = i.aufnahme + '/text'
          P.ereignisse.length = 0
          await P.s.merke(ort, 'vor dem Vollwerden')
          window.voll = art
          const gemerkt = await P.s.merke(ort, 'lange Notiz')
          const { art: grund, text } = await P.versuch(() => P.s.aendere('aufnahme', i.aufnahme, (s) => ({ ...s, text: 'lange Notiz' }), { erledigt: [ort] }))
          const ersetzt = await P.versuch(() => P.s.ersetze(P.leer()))
          return { gemerkt, grund, text, ersetzt: ersetzt.art, eingabe: P.s.eingabe(ort), arten: P.ereignisse.map((e) => e.was) }
        }, [id, art])
        assert.deepEqual([r.gemerkt, r.grund, r.ersetzt, r.eingabe, r.arten], [false, erwartet, erwartet, 'lange Notiz', ['eingabe']], art)
        assert.match(r.text, /nicht gespeichert, deine Eingabe steht noch da/)
        assert.equal(await p.evaluate(() => P.bild()), bild)
        // Platz geschafft, im selben Fenster geht es weiter.
        await p.evaluate(async (i) => {
          window.voll = undefined
          await P.s.merke(i.aufnahme + '/text', 'lange Notiz, weiter')
        }, id)
        const q = await fenster(f)
        assert.deepEqual(await q.evaluate((i) => [P.bild(), P.s.eingabe(i.aufnahme + '/text')], id), [bild, 'lange Notiz, weiter'])
        await q.close()
      }
    }))

  await fall(`${name}: Sicherung hin und zurück mit Tonnotiz, zweites Fenster zieht nach`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      const id = await p.evaluate(() => P.grund())
      await p.evaluate((i) => P.s.merke(i.aufnahme + '/text', 'alt'), id)
      const q = await fenster(f)
      const vorher = await p.evaluate(async (i) => ({ bild: P.bild(), ton: await P.bytes(i.ton) }), id)
      const text = await p.evaluate(async () => P.packe(await P.s.alles(), new Date()))
      await p.evaluate((i) => P.s.aendere('aufnahme', i.aufnahme, () => null), id)
      await p.evaluate(() => P.grund())
      const gelesen = await p.evaluate(async (t) => {
        const r = P.lies(t)
        if (!r.ok) return r.fehler
        await P.s.ersetze(r.daten)
        return r.zahlen
      }, text)
      assert.deepEqual([gelesen.person, gelesen.aufnahme, gelesen.ton, gelesen.baustein], [1, 1, 1, 1], JSON.stringify(gelesen))
      const nachher = (x) => x.evaluate(async (i) => ({ bild: P.bild(), ton: await P.bytes(i.ton) }), id)
      assert.deepEqual(await nachher(p), vorher)
      await bis(q, (b) => P.bild() === b, vorher.bild)
      assert.deepEqual(await nachher(q), vorher)
      const r = await fenster(f)
      assert.deepEqual(await nachher(r), vorher)
      assert.deepEqual(await r.evaluate(async () => (await P.s.alles()).ton.size), 1, 'kein alter Ton bleibt liegen')
      // Der Beispielbereich ist eine eigene Datenbank.
      const b = await fenster(f, { bereich: 'beispiel' })
      assert.equal(await b.evaluate(() => P.s.daten.person.size), 0)
      await b.evaluate(() => P.grund())
      assert.deepEqual(await nachher(r), vorher)
      return `${text.length} Zeichen`
    }))

  await fall(`${name}: kaputte Sicherungen`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      await p.evaluate(() => P.grund())
      const { urteile, gleich, unversehrt } = await p.evaluate(async () => {
        const bild = P.bild()
        const text = await P.packe(await P.s.alles(), new Date())
        const mit = (tue) => {
          const j = JSON.parse(text)
          tue(j)
          return JSON.stringify(j)
        }
        const erster = (j, s) => j.daten[s][0]
        const kaputt = {
          leer: '',
          'kein JSON': 'Hallo',
          abgeschnitten: text.slice(0, -40),
          null: 'null',
          'fremde Datei': '{"a":1}',
          'andere App': mit((j) => (j.app = 'andere')),
          'andere Fassung': mit((j) => (j.fassung = 2)),
          'fremder Teil': mit((j) => (j.daten.skripte = [])),
          'Ton als Webseite': mit((j) => (j.daten.ton[0].typ = 'text/html')),
          'unbekanntes Feld': mit((j) => (erster(j, 'person').hintertuer = 1)),
          'fehlendes Feld': mit((j) => delete erster(j, 'aufnahme').art),
          'Verweis ins Leere': mit((j) => (erster(j, 'aufnahme').person = '0'.repeat(32))),
          'Ton fehlt': mit((j) => (j.daten.ton = [])),
          'Ton kein base64': mit((j) => (erster(j, 'ton').blob = '%%%')),
          'doppelte id': mit((j) => j.daten.person.push(j.daten.person[0])),
          '__proto__': text.replace('"rolle"', '"__proto__":{"x":1},"rolle"'),
        }
        const urteile = {}
        for (const [art, t] of Object.entries(kaputt)) {
          try {
            const r = P.lies(t)
            urteile[art] = r.ok ? 'angenommen' : r.fehler.length && r.fehler.every((x) => typeof x === 'string' && x.length > 5) ? 'abgelehnt' : 'ohne Grund'
          } catch (e) {
            urteile[art] = 'wirft ' + e.message
          }
        }
        return { urteile, gleich: P.bild() === bild, unversehrt: P.lies(text).ok }
      })
      assert.ok(gleich)
      assert.ok(unversehrt, 'die unveränderte Sicherung muss durchgehen')
      assert.deepEqual(Object.entries(urteile).filter(([, u]) => u !== 'abgelehnt'), [])
      return `${Object.keys(urteile).length} abgelehnt`
    }))

  await fall(`${name}: Bausteine der vorigen Fassung lassen sich freigeben, ändern und ablegen`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      const id = await p.evaluate(() => P.grund())
      const r = await p.evaluate(async (i) => {
        const alt = JSON.parse(await P.packe(await P.s.alles(), new Date()))
        delete alt.daten.baustein[0].bearbeitet
        await P.s.ersetze(P.lies(JSON.stringify(alt)).daten)
        const person = P.s.daten.person.get(i.person)
        const da = () => P.s.daten.baustein.get(i.baustein)
        const fehlte = !('bearbeitet' in da())
        const fehler = []
        for (const tue of [
          () => P.s.aendere('baustein', i.baustein, (b) => ({ ...b, freigabe: { stand: 'x', person: i.person, zeit: new Date().toISOString() } })),
          () => P.s.aendere('baustein', i.baustein, (b) => P.legeAb(b, 'Veraltet', person, P.s.daten)),
          () => P.s.zusammen(P.aendereInhalt(P.s.daten, i.baustein, { titel: 'Pumpe B3 steht' }, person)),
        ]) fehler.push((await P.versuch(tue)).text ?? '')
        return { fehlte, fehler }
      }, id)
      assert.deepEqual(r, { fehlte: true, fehler: ['', '', ''] })
      const q = await fenster(f)
      const b = await q.evaluate((i) => P.s.daten.baustein.get(i.baustein), id)
      assert.deepEqual([b.titel, b.freigabe.stand, b.ruht.grund, b.bearbeitet], ['Pumpe B3 steht', 'x', 'Veraltet', []])
    }))

  await fall(`${name}: ohne IndexedDB im Arbeitsspeicher`, () =>
    mitProfil(name, async (f) => {
      const sperren = [
        () => Object.defineProperty(window, 'indexedDB', { value: undefined }),
        () => (IDBFactory.prototype.open = () => { throw new DOMException('gesperrt', 'InvalidStateError') }),
        () => (IDBFactory.prototype.open = () => { const r = { error: new DOMException('gesperrt', 'UnknownError') }; setTimeout(() => r.onerror()); return r }),
      ]
      for (const vorher of sperren) {
        const p = await fenster(f, { vorher })
        const id = await p.evaluate(() => P.grund())
        const r = await p.evaluate(async (i) => {
          await P.s.merke(i.aufnahme + '/text', 'x')
          await P.s.aendere('person', i.person, (s) => ({ ...s, name: 'MT 9' }))
          const text = await P.packe(await P.s.alles(), new Date())
          const fehler = await P.versuch(() => P.s.zusammen([{ sammlung: 'aufnahme', id: i.aufnahme, wie: () => null }, { sammlung: 'baustein', id: i.baustein, wie: () => { throw Error('nein') } }]))
          const danach = P.s.daten.aufnahme.size
          await P.s.aendere('aufnahme', i.aufnahme, () => null)
          const toene = (await P.s.alles()).ton.size
          await P.s.ersetze(P.lies(text).daten)
          return { ersatz: P.s.ersatz, fehler: fehler.text, danach, toene, name: P.s.daten.person.get(i.person).name, ton: (await P.bytes(i.ton)).laenge }
        }, id)
        assert.match(r.ersatz, /^Der Browser gibt keinen Speicher frei/)
        assert.deepEqual([r.fehler, r.danach, r.toene, r.name, r.ton], ['nein', 1, 0, 'MT 9', 5000])
        // Ein Blick ins Beispiel und zurück.
        const wechsel = await p.evaluate(async (i) => {
          await P.s.merke(i.aufnahme + '/text', 'angefangen')
          const zahlen = []
          for (const bereich of ['beispiel', 'eigen']) {
            await P.s.schliesse()
            await P.auf(bereich)
            zahlen.push(P.s.daten.person.size)
          }
          return [...zahlen, P.s.eingabe(i.aufnahme + '/text'), (await P.bytes(i.ton)).laenge]
        }, id)
        assert.deepEqual(wechsel, [0, 1, 'angefangen', 5000])
        await p.close()
      }
    }))

  await fall(`${name}: Beispielwoche, zwei Fenster starten dieselbe Runde`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f, { bereich: 'beispiel' })
      await p.evaluate(() => P.s.ersetze(P.beispiel(new Date())))
      const q = await fenster(f, { bereich: 'beispiel', vorher: BLIND })
      const los = (x) =>
        x.evaluate(async () => {
          const person = [...P.s.daten.person.values()].find((m) => m.rolle === 'monteur' && m.rekorder)
          let zahl
          await P.s.zusammen((daten) => {
            const liste = P.starte(daten, person, new Date())
            zahl = liste.length
            return liste
          })
          return zahl
        })
      const zahlen = await Promise.all([los(p), los(q)])
      assert.ok(Math.max(...zahlen) > 0 && Math.min(...zahlen) === 0, `nur ein Fenster darf die Runde anlegen: ${zahlen}`)
      const r = await p.evaluate(async () => {
        await P.s.zusammen([])
        const { ok, fehler } = P.lies(await P.packe(await P.s.alles(), new Date()))
        const doppelt = [...P.s.daten.aufnahme.keys()].filter((id) => [...P.s.daten.baustein.values()].filter((b) => b.aufnahmen.includes(id)).length > 1)
        return { ok, fehler, doppelt, unlesbar: P.s.unlesbar.length }
      })
      assert.deepEqual(r, { ok: true, fehler: [], doppelt: [], unlesbar: 0 })
      // Zurücksetzen erreicht auch das andere Fenster.
      const bausteine = await q.evaluate(async () => {
        await P.s.ersetze(P.beispiel(new Date()))
        return P.s.daten.baustein.size
      })
      await bis(p, (zahl) => P.s.daten.baustein.size === zahl, bausteine)
      return `${Math.max(...zahlen)} Änderungen in einer Transaktion`
    }))

  // WebKit lehnt Blobs in einem privaten Fenster ab, deshalb liegen Töne als Bytes in der Datenbank.
  await fall(`${name}: Tonnotiz im privaten Fenster`, async () => {
    const browser = await arten[name].launch()
    const p = await fenster({ ctx: await browser.newContext() })
    const id = await p.evaluate(() => P.grund())
    const q = await p.context().newPage()
    await q.goto(adresse)
    await q.evaluate(() => P.auf('eigen'))
    const r = await q.evaluate(async (i) => ({ ersatz: P.s.ersatz ?? null, ton: await P.bytes(i.ton) }), id)
    await browser.close()
    assert.deepEqual([r.ersatz, r.ton.laenge, r.ton.typ], [null, 5000, 'audio/webm;codecs=opus'])
  })

  await fall(`${name}: Datenbank verschwindet unter dem offenen Fenster`, () =>
    mitProfil(name, async (f) => {
      const p = await fenster(f)
      const id = await p.evaluate(() => P.grund())
      const q = await f.ctx.newPage()
      await q.goto(adresse)
      await q.evaluate(() => new Promise((ok, nein) => Object.assign(indexedDB.deleteDatabase('freitagsrunde'), { onsuccess: ok, onerror: nein })))
      await bis(p, () => P.ereignisse.some((e) => e.was === 'veraltet' || e.was === 'verloren'))
      const r = await p.evaluate(async (i) => ({ fehler: await P.versuch(() => P.s.aendere('person', i.person, (s) => ({ ...s, name: 'x' }))), da: P.s.daten.person.size }), id)
      assert.ok(['veraltet', 'verloren'].includes(r.fehler.art))
      assert.equal(r.da, 1, 'der letzte Stand bleibt sichtbar')
    }))

  await fall(`${name}: Tonaufnahme`, async () => {
    // Ein falsches Mikrofon gibt es nur in Chromium und Firefox. WebKit prüft hier den Weg ohne Mikrofon.
    const optionen = {
      chromium: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
      firefox: { prefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } },
    }[name]
    const f = await profil(name, optionen)
    try {
      const p = await fenster(f)
      const zaehle = () => {
        const echt = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
        window.stroeme = []
        navigator.mediaDevices.getUserMedia = async (w) => {
          const s = await echt(w)
          stroeme.push(s)
          return s
        }
      }
      const ohne = await p.evaluate(async () => {
        const echt = navigator.mediaDevices.getUserMedia
        const texte = []
        for (const art of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'SonstwasError']) {
          navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', art) }
          texte.push((await P.versuch(() => P.nimmAuf())).text)
        }
        delete navigator.mediaDevices.getUserMedia
        if (navigator.mediaDevices.getUserMedia !== echt) texte.push('nicht zurückgesetzt')
        return texte
      })
      assert.ok(ohne.length === 4 && new Set(ohne).size === 4 && ohne.every((t) => t.includes('tippen')), ohne.join('\n'))
      if (!optionen) return 'nur die Meldungen, hier gibt es kein falsches Mikrofon'
      await p.evaluate(zaehle)
      const r = await p.evaluate(async () => {
        const a = await P.nimmAuf()
        await new Promise((ok) => setTimeout(ok, 3000))
        a.stopp()
        const sofortFrei = stroeme[0].getTracks().every((t) => t.readyState === 'ended')
        const { blob, typ, dauer } = await a.fertig
        const ton = P.satz('ton', { blob, typ, dauer })
        await P.s.zusammen([ton])
        const { blob: zurueck } = await P.s.ton(ton.id)
        const lesbar = P.lies(await P.packe(await P.s.alles(), new Date())).ok
        const audio = new Audio(URL.createObjectURL(zurueck))
        const spielbar = await new Promise((ok) => Object.assign(audio, { onloadeddata: () => ok(true), onerror: () => ok(audio.error.message || 'Fehler ' + audio.error.code) }))
        const abbruch = new AbortController()
        const b = await P.nimmAuf(abbruch.signal)
        abbruch.abort()
        const verworfen = await P.versuch(() => b.fertig)
        const frueh = new AbortController()
        const c = P.versuch(() => P.nimmAuf(frueh.signal))
        frueh.abort()
        const { text } = await c
        return { lesbar, groesse: blob.size, typ, dauer, sofortFrei, spielbar, verworfen: !!verworfen.text, frueh: !!text, alleFrei: stroeme.length === 3 && stroeme.every((s) => s.getTracks().every((t) => t.readyState === 'ended')) }
      })
      assert.deepEqual([r.lesbar, r.sofortFrei, r.spielbar, r.verworfen, r.frueh, r.alleFrei], [true, true, true, true, true, true], JSON.stringify(r))
      assert.ok(r.dauer >= 2 && r.dauer <= 10, JSON.stringify(r))
      assert.ok(r.groesse > 1000 && r.groesse < 60000, JSON.stringify(r))
      assert.deepEqual(f.fehler, [])
      return `${r.dauer} s, ${r.groesse} Bytes, ${r.typ}`
    } finally {
      await f.ctx.close()
      rmSync(f.ort, { recursive: true, force: true })
    }
  })
}
schluss()
