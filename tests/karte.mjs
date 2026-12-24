// Prüft die Kartendatei so, wie das fertige Programm sie erzeugt, per Doppelklick in einem frischen Fenster.
// Aufruf: node tests/karte.mjs [chromium|firefox|webkit] [Teil eines Fallnamens]
import assert from 'node:assert/strict'
import { baue } from '../tools/build.mjs'
import { liesAntwort } from '../src/kern/karte.js'
import { arten, barrieren, fall, gewaehlt, lege, masse, protokolliere, schluss } from './treiber.mjs'

const { 'index.html': html } = await baue({ start: `import { kartendatei } from './kartendatei/index.js'; window.kartendatei = kartendatei` })
const erzeuger = lege('erzeuger.html', html)

const boese = ['</script><script>window.pwned=1</script>', '<!-- <script>', '<img src=x onerror="window.pwned=1">', '</noscript><b>frei</b>', 'Zeile\u2028Trenner\u2029Ende', "$& $' $` %%KARTE%% %%TEXT%%", '&lt;kein&gt; "Zitat" \\ \\u003c', '\u0000\ud800 halbes Zeichen', 'Donaudampfschifffahrtsgesellschaft'.repeat(12)]
const ALLES = boese.join('\n')
const muster = {
  kennung: 'freitagsrunde-karte/1',
  karte: '0123456789abcdef'.repeat(2),
  stand: '0123456789abcdef',
  titel: 'Pumpe B3 läuft nach Frost nicht an',
  anker: [{ typ: 'anlage', wert: 'Pumpe B3' }],
  ausloeser: 'Die Pumpe brummt, dreht aber nicht.',
  schritte: [{ text: 'Pumpe freischalten und sichern.', woran: '' }, { text: 'Zuerst den Bypass prüfen.', woran: 'Das Rohr dahinter ist warm.' }],
  hilfsmittel: { keine: true, liste: [] },
  sicherheit: { keine: false, liste: ['Spannung abschalten und prüfen, dass keine mehr anliegt.'] },
  bedingungen: '',
  stolperstellen: '',
  kritisch: true,
  klaerungen: [],
  erfasser: [],
}
const feindlich = {
  ...muster,
  titel: boese[0] + boese.at(-1).slice(0, 100) + ' \ud800 $&',
  anker: boese.slice(0, 6).map((wert) => ({ typ: 'anlage', wert })),
  ausloeser: ALLES,
  schritte: boese.map((text) => ({ text, woran: text })),
  hilfsmittel: { keine: false, liste: boese },
  sicherheit: { keine: false, liste: boese },
  bedingungen: ALLES,
  stolperstellen: ALLES,
  klaerungen: [ALLES],
  erfasser: boese,
}

for (const name of gewaehlt) {
  const browser = await arten[name].launch()
  const erzeuge = async (inhalt) => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await p.goto(erzeuger)
    const text = await p.evaluate((i) => kartendatei(i), inhalt)
    await ctx.close()
    return text
  }
  async function oeffne(adresse, optionen) {
    const ctx = await browser.newContext({ locale: 'de-DE', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', ...optionen })
    ctx.setDefaultTimeout(30000)
    const fehler = protokolliere(ctx)
    const p = await ctx.newPage()
    await p.goto(adresse)
    return { p, fehler, zu: async () => { await ctx.close(); assert.deepEqual(fehler, []) } }
  }
  const karte = lege('karte.html', await erzeuge(muster))
  const boeseKarte = lege('karte-boese.html', await erzeuge(feindlich))

  await fall(`${name}: nur mit der Tastatur ausfüllen, Code kommt an`, async () => {
    const { p, zu } = await oeffne(karte)
    await p.locator('#los').focus()
    await p.keyboard.press('Enter')
    assert.match(await p.locator('#fehlt').textContent(), /^Hier fehlt noch etwas: Könnte jemand/)
    assert.equal(await p.locator('#fertig').isVisible(), false)
    // Der Fokus steht jetzt auf der ersten offenen Frage. Leertaste wählt, Pfeil wechselt.
    assert.equal(await p.evaluate(() => document.activeElement.name), 'nachvollziehbar')
    await p.keyboard.press('Space')
    for (const frage of ['passt', 'richtig', 'erfahrung']) {
      await p.locator(`input[name=${frage}]`).first().focus()
      await p.keyboard.press('Space')
      if (frage === 'passt') await p.keyboard.press('ArrowRight')
    }
    assert.match(await p.locator('#wunsch').textContent(), /Was stimmt nicht/)
    await p.locator('#kommentar').focus()
    await p.keyboard.type('Bei uns größer: „30 mm“')
    await p.locator('#los').focus()
    await p.keyboard.press('Enter')
    assert.equal(await p.evaluate(() => document.activeElement.id), 'danke')
    const code = await p.inputValue('#code')
    const { ok, antwort, grund } = liesAntwort(`Hallo,\n\nhier ist sie:\n${code.replace(/(.{60})/g, '$1\n> ')}\n\nViele Grüße`)
    assert.ok(ok, grund)
    const { zeit, ...rest } = antwort
    assert.ok(Math.abs(Date.now() - Date.parse(zeit)) < 60000)
    assert.deepEqual(rest, { karte: muster.karte, stand: muster.stand, nachvollziehbar: 'ja', passt: 'nein', richtig: 'ja', erfahrung: 'selbst', kommentar: 'Bei uns größer: „30 mm“' })
    // Eine spätere Änderung landet ohne weiteren Knopf im Code und in der Mail.
    await p.locator('input[name=richtig][value=unsicher]').check()
    const neuer = await p.inputValue('#code')
    assert.equal(liesAntwort(neuer).antwort.richtig, 'unsicher')
    const mail = new URL(await p.getAttribute('#mail', 'href'))
    assert.equal(mail.protocol, 'mailto:')
    assert.ok(mail.searchParams.get('body').includes(neuer))
    // Mit Stellvertretern, damit der Test nicht die Zwischenablage des Rechners überschreibt.
    const kopiere = async (geht) => {
      await p.evaluate((geht) => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: geht ? { writeText: async (t) => void (window.abgelegt = t) } : undefined })
        document.execCommand = () => false
      }, geht)
      await p.locator('#stand').evaluate((e) => (e.textContent = ''))
      await p.locator('#kopieren').click()
      await p.waitForFunction(() => document.getElementById('stand').textContent)
      return p.locator('#stand').textContent()
    }
    assert.match(await kopiere(true), /^Kopiert/)
    assert.equal(await p.evaluate(() => window.abgelegt), neuer)
    assert.match(await kopiere(false), /^Der Code ist markiert/)
    assert.equal(await p.evaluate(() => { const c = document.getElementById('code'); return c.selectionEnd - c.selectionStart }), neuer.length)
    await zu()
    return `${neuer.length} Zeichen Code`
  })

  await fall(`${name}: feindlicher Text bleibt Text`, async () => {
    const { p, zu } = await oeffne(boeseKarte, { viewport: { width: 320, height: 640 } })
    await p.locator('#blatt').waitFor()
    const r = await p.evaluate(() => ({
      pwned: window.pwned ?? null,
      gelesen: JSON.parse(document.getElementById('karte').textContent),
      skripte: document.scripts.length,
      fremd: document.querySelectorAll('img, b, iframe').length,
      h2: document.querySelector('.streifen h2').textContent,
      schritte: [...document.querySelectorAll('.schritte li > p:first-child')].map((e) => e.textContent),
      titel: document.title,
      ende: !!document.querySelector('footer'),
    }))
    assert.deepEqual([r.pwned, r.skripte, r.fremd, r.ende], [null, 2, 0, true])
    // Ein halbes Zeichen kann auf dem Weg durch die Datei nur als Ersatzzeichen ankommen.
    const heil = (x) => JSON.parse(JSON.stringify(x).replace(/\\ud800/g, '\ufffd'))
    assert.deepEqual(heil(r.gelesen), heil(feindlich))
    assert.deepEqual(heil(r.schritte), heil(boese))
    assert.deepEqual(heil(r.h2), heil(feindlich.titel))
    await masse(p)
    for (const [n, w] of [['nachvollziehbar', 'ja'], ['passt', 'ja'], ['richtig', 'unsicher'], ['erfahrung', 'kenne']]) await p.locator(`input[name=${n}][value=${w}]`).check()
    await p.fill('#kommentar', '😀ü'.repeat(300).slice(0, 500))
    await p.locator('#los').click()
    const code = await p.inputValue('#code')
    assert.ok(code.length < 8192)
    assert.equal(liesAntwort(code).antwort.kommentar.length, 500)
    assert.ok((await p.getAttribute('#mail', 'href')).startsWith('mailto:'))
    await masse(p)
    await zu()
    return `voller Kommentar ergibt ${code.length} Zeichen Code`
  })

  await fall(`${name}: ohne Skripte lesbar, etwa in der Mailvorschau`, async () => {
    for (const adresse of [karte, boeseKarte]) {
      const { p, zu } = await oeffne(adresse, { javaScriptEnabled: false })
      const text = await p.locator('body').innerText()
      for (const teil of ['Oder lies hier', 'Zuerst den Bypass prüfen', 'fachlich richtig']) assert.ok(text.includes(adresse === karte ? teil : teil.replace('Zuerst den Bypass prüfen', '<img src=x onerror')), teil)
      assert.equal(await p.locator('img, b').count(), 0)
      await zu()
    }
  })

  await fall(`${name}: Die Einstufung steht auch da, wenn sie „nicht kritisch“ lautet, und die Zahl der Fragen stimmt`, async () => {
    const { p, zu } = await oeffne(lege('karte-harmlos.html', await erzeuge({ ...muster, kritisch: false })))
    await p.getByText('Als nicht sicherheitskritisch eingestuft').first().waitFor()
    assert.match(await p.locator('body').innerText(), /beantworte vier Fragen/)
    assert.equal(await p.locator('fieldset').count(), 4)
    await zu()
  })

  await fall(`${name}: Barrieren und Maße, hell und dunkel`, async () => {
    for (const colorScheme of ['light', 'dark'])
      for (const width of [320, 390, 768, 1440]) {
        const { p, zu } = await oeffne(karte, { colorScheme, viewport: { width, height: 800 } })
        await masse(p)
        if (width === 390 || width === 1440) {
          await barrieren(p)
          for (const n of ['nachvollziehbar', 'passt', 'richtig', 'erfahrung']) await p.locator(`input[name=${n}]`).first().check()
          await p.locator('#los').click()
          await masse(p)
          await barrieren(p)
        }
        await zu()
      }
  })
  await browser.close()
}
schluss()
