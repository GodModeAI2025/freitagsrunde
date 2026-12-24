// Baut index.html und THIRD_PARTY_NOTICES.md. --check vergleicht nur.
import { build, transform } from 'esbuild'
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const wurzel = fileURLToPath(new URL('../', import.meta.url))
const lies = (p) => readFile(resolve(wurzel, p), 'utf8')
const browser = ['chrome123', 'firefox126', 'safari17.5']
const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`
const bild = async (p) => 'data:image/svg+xml;base64,' + Buffer.from((await lies(p)).trim()).toString('base64')
// Ein Durchgang mit einer Funktion: weder $& noch %%NAME%% im Bündel richten etwas an.
const fuelle = (text, werte) =>
  text.replace(/%%([A-Z]+)%%/g, (_, name) => {
    if (!(name in werte)) throw Error('Unbekannter Platzhalter ' + name)
    return werte[name]
  })

// start und symbole ersetzen die Quellen, nur für die Tests.
export async function baue({ start, symbole } = {}) {
  const { version } = JSON.parse(await lies('package.json'))
  const zeichen = await lizenz('lucide-static')
  const csp = (js, css, mehr) => `default-src 'none'; script-src ${hash(js)}; style-src ${hash(css)}; img-src data:;${mehr} base-uri 'none'; form-action 'none'`

  // Die Kartendatei steckt als fertige Hülle im Programm, offen bleiben %%KARTE%% und %%TEXT%%.
  const karteJs = await skript(await lies('src/kartendatei/karte.js'), 'src/kartendatei', {})
  const karteCss = await stil('src/kartendatei/stil.css')
  const KARTENHUELLE = fuelle(await lies('src/kartendatei/seite.html'), {
    CSP: csp(karteJs, karteCss, ''),
    MARKE: await bild('src/marke.svg'),
    STIL: karteCss,
    SKRIPT: karteJs,
    KARTE: '%%KARTE%%',
    TEXT: '%%TEXT%%',
  })

  const js = await skript(start ?? (await lies('src/app.js')), 'src', { FASSUNG: version, LIZENZEN: zeichen, KARTENHUELLE })
  const css = await stil('src/stil.css')
  const seite = fuelle(await lies('src/seite.html'), {
    CSP: csp(js, css, " media-src blob:; connect-src 'none';"),
    MARKE: await bild('src/marke.svg'),
    STIL: css,
    SKRIPT: js,
    SYMBOLE: await zeichenvorrat(symbole ?? (await lies('src/symbole.txt'))),
  })
  return {
    'index.html': seite,
    'THIRD_PARTY_NOTICES.md': `# Fremde Bestandteile\n\n\`\`\`text\n${zeichen}\n\`\`\`\n`,
  }
}

async function skript(quelle, ordner, werte) {
  const { outputFiles, metafile } = await build({
    absWorkingDir: wurzel,
    stdin: { contents: quelle, resolveDir: resolve(wurzel, ordner), sourcefile: 'start.js' },
    bundle: true,
    format: 'iife',
    // Module sind streng, ein iife ist es nicht mehr. Ohne das verpufft ein Schreiben auf eingefrorene Sätze lautlos.
    banner: { js: '"use strict";' },
    charset: 'utf8',
    minify: true,
    legalComments: 'none',
    target: browser,
    write: false,
    metafile: true,
    logLevel: 'silent',
    define: Object.fromEntries(Object.entries(werte).map(([name, wert]) => [name, JSON.stringify(wert)])),
  })
  for (const [von, { imports }] of Object.entries(metafile.inputs)) {
    if (von.includes('node_modules/')) throw Error(`Fremdes Paket im Programm: ${von}. Dann braucht der Bau auch dessen Lizenztext.`)
    for (const { path: nach } of imports) if (von.startsWith('src/kern/') && !nach.startsWith('src/kern/')) throw Error(`Der Kern bleibt für sich: ${von} importiert ${nach}`)
  }
  return outputFiles[0].text.trim().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '\\x3c!--')
}

async function stil(pfad) {
  const css = (await transform(await lies(pfad), { loader: 'css', minify: true, charset: 'utf8', target: browser })).code.trim()
  if (/<\/style/i.test(css)) throw Error('Endmarke im Stil ' + pfad)
  return css
}

async function lizenz(paket) {
  const ordner = 'node_modules/' + paket
  const datei = (await readdir(resolve(wurzel, ordner))).find((n) => /^licen[cs]e(\.|$)/i.test(n))
  if (!datei) throw Error('Lizenztext fehlt: ' + paket)
  const { version } = JSON.parse(await lies(ordner + '/package.json'))
  return `${paket} ${version}, einzelne Symbole der Oberfläche\n\n${(await lies(`${ordner}/${datei}`)).replaceAll('\r\n', '\n').trim()}`
}

async function zeichenvorrat(liste) {
  const teile = liste.trim().split(/\s+/).map(async (name) => {
    const svg = await lies(`node_modules/lucide-static/icons/${name}.svg`).catch(() => {
      throw Error('Unbekanntes Symbol: ' + name)
    })
    return `<symbol id="z-${name}" viewBox="0 0 24 24">${svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1].replace(/\s*\n\s*/g, ' ').trim()}</symbol>`
  })
  return (await Promise.all(teile)).join('')
}

// realpath, weil der Aufruf über einen Verweis kommen kann, etwa /tmp auf dem Mac.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const schalter = process.argv[2]
  if (schalter && schalter !== '--check') throw Error(`Unbekannter Schalter ${schalter}. Es gibt nur --check.`)
  for (const [name, text] of Object.entries(await baue())) {
    if (schalter) {
      if ((await lies(name).catch(() => '')) !== text) throw Error(`${name} passt nicht zu den Quellen. Bitte npm run build ausführen.`)
    } else await writeFile(resolve(wurzel, name), text)
    console.log(schalter ? 'aktuell' : 'gebaut', resolve(wurzel, name), Buffer.byteLength(text), 'Bytes')
  }
}
