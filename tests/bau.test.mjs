import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { baue } from '../tools/build.mjs'

const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`
const csp = (html) => html.match(/^<meta http-equiv="Content-Security-Policy" content="(.*)">$/m)?.[1]
const stil = (html) => html.match(/<style>([\s\S]*?)<\/style>/)[1]

test('CSP im Wortlaut aus Vertrag 10, ein Skript, keine style-Attribute', async () => {
  const { 'index.html': html, 'THIRD_PARTY_NOTICES.md': notizen } = await baue()
  const [, skript] = html.match(/<script>([\s\S]*?)<\/script>/)
  assert.equal(csp(html), `default-src 'none'; script-src ${hash(skript)}; style-src ${hash(stil(html))}; img-src data:; media-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`)
  assert.ok(skript.startsWith('"use strict";'))
  const ohneSkript = html.replace(skript, '')
  assert.equal(ohneSkript.match(/<script/g).length, 1)
  assert.doesNotMatch(ohneSkript, /\sstyle=|%%[A-Z]+%%/)
  assert.match(ohneSkript, /<symbol id="z-mic"/)
  assert.match(notizen, /lucide-static 1\.94\.0[\s\S]*ISC License/)
})

// Führt nur den Erzeuger aus, so wie er im Programm steckt. Der Weg durch echte Browser steht in karte.mjs.
test('Kartendatei: eigene Hashes, Daten nur im JSON-Block, Hülle bleibt gleich', async () => {
  const { 'index.html': html } = await baue({ start: "import { kartendatei } from './kartendatei/index.js'; globalThis.kartendatei = kartendatei" })
  const [, skript] = html.match(/<script>([\s\S]*?)<\/script>/)
  assert.doesNotMatch(skript, /<!--/)
  const vorher = Object.keys(globalThis)
  ;(0, eval)(skript)
  const karte = { titel: '</script><!-- $& %%TEXT%%', anker: [], ausloeser: '</noscript>', schritte: [], hilfsmittel: { keine: true, liste: [] }, sicherheit: { keine: true, liste: [] }, bedingungen: '', stolperstellen: '', kritisch: null, klaerungen: [], erfasser: [] }
  const text = globalThis.kartendatei(karte)
  for (const name of Object.keys(globalThis)) if (!vorher.includes(name)) delete globalThis[name]
  const [, json] = text.match(/<script type="application\/json" id="karte">([\s\S]*?)<\/script>/)
  assert.deepEqual(JSON.parse(json), karte)
  const [, innen] = text.match(/<script>([\s\S]*?)<\/script>/)
  assert.equal(csp(text), `default-src 'none'; script-src ${hash(innen)}; style-src ${hash(stil(text))}; img-src data:; base-uri 'none'; form-action 'none'`)
  assert.equal(text.match(/<script/g).length, 2)
  assert.equal(text.match(/<\/noscript>/g).length, 1)
  assert.doesNotMatch(text, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/)
})

test('unbekanntes Symbol bricht ab', () => assert.rejects(baue({ symbole: 'mic gibtesnicht' }), /Unbekanntes Symbol: gibtesnicht/))
test('fremdes Paket im Programm bricht ab', () => assert.rejects(baue({ start: "import 'axe-core'" }), /Fremdes Paket im Programm/))

// Als eigener Prozess an einer Kopie, aufgerufen über einen Verweis wie /tmp auf dem Mac.
test('--check erkennt veraltete Dateien, der Kern bleibt für sich, ein Tippfehler baut nichts', (t) => {
  const wurzel = fileURLToPath(new URL('../', import.meta.url))
  mkdirSync('/tmp/freitagsrunde', { recursive: true })
  const ordner = mkdtempSync('/tmp/freitagsrunde/check-')
  t.after(() => rmSync(ordner, { recursive: true }))
  for (const name of ['src', 'tools', 'package.json']) cpSync(wurzel + name, `${ordner}/echt/${name}`, { recursive: true })
  symlinkSync(wurzel + 'node_modules', ordner + '/echt/node_modules')
  symlinkSync(ordner + '/echt', ordner + '/verweis')
  const lauf = (...schalter) => spawnSync(process.execPath, [ordner + '/verweis/tools/build.mjs', ...schalter], { encoding: 'utf8' })

  appendFileSync(ordner + '/echt/src/app.js', "\nimport * as karte from './kartendatei/index.js'\nglobalThis.karte = karte\n")
  assert.match(lauf('--check').stderr, /index\.html passt nicht zu den Quellen/)
  assert.equal(lauf().status, 0)
  const gebaut = readFileSync(ordner + '/echt/index.html', 'utf8')
  const frisch = lauf('--check')
  assert.equal(frisch.status, 0, frisch.stderr)
  const vertippt = lauf('--chek')
  assert.match(vertippt.stderr, /Unbekannter Schalter --chek/)
  appendFileSync(ordner + '/echt/src/kartendatei/stil.css', '\nbody { color: red }\n')
  assert.match(lauf('--check').stderr, /index\.html passt nicht zu den Quellen/, 'auch die eingebettete Karte zählt')
  assert.equal(readFileSync(ordner + '/echt/index.html', 'utf8'), gebaut)
  appendFileSync(ordner + '/echt/src/kern/typen.js', "\nimport '../ton.js'\n")
  assert.match(lauf().stderr, /Der Kern bleibt für sich: src\/kern\/typen\.js importiert src\/ton\.js/)
})
