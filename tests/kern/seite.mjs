// Zeichnet die echten Ansichten ohne Browser, um zu lesen, was dort steht. Die Ansicht braucht dafür nur wenige Teile des
// Dokuments. Was Browser wirklich daraus machen, prüft weiter ui.mjs.
class Stueck {
  constructor(name) { Object.assign(this, { name, kinder: [], attr: {}, style: { setProperty() {} }, classList: { add() {}, remove() {}, contains: () => false } }) }
  append(...k) { this.kinder.push(...k) }
  setAttribute(n, wert) { this.attr[n] = String(wert) }
  getContext() { return { measureText: (t) => ({ width: t.length * 7 }) } }
  get textContent() { return this.kinder.map((k) => k.textContent ?? k).join('') }
  // Findet nach Name, nach Klasse oder nach beidem, etwa „p.vorzeilen“.
  alle(was) {
    const [name, klasse] = was.split('.')
    return this.kinder.filter((k) => k instanceof Stueck).flatMap((k) => [...((!name || k.name === name) && (!klasse || k.attr.class?.split(' ').includes(klasse)) ? [k] : []), ...k.alle(was)])
  }
  querySelector(was) { return this.alle(was)[0] ?? null }
}
const mache = (name) => new Stueck(name)
Object.assign(globalThis, {
  window: globalThis, Node: Stueck, location: { hash: '' }, ResizeObserver: class { observe() {} },
  document: { documentElement: mache('html'), createElement: mache, createElementNS: (_, name) => mache(name), querySelector: () => null, querySelectorAll: () => [] },
})
const { lage, wahl } = await import('../../src/lage.js')
const { wissen } = await import('../../src/ansicht/wissen.js')
const { zusammenlegen } = await import('../../src/ansicht/verbindung.js')

function stelleEin(w, person) {
  lage.s = { daten: w.daten, eingabe: () => undefined, merke() {} }
  lage.gesehen.clear()
  wahl.person = { eigen: person.id }
}

// Die Seite eines Bausteins unter „Wissen“, so wie diese Person sie sieht.
export function seiteVon(w, b, person) {
  stelleEin(w, person)
  location.hash = '#/wissen/' + b.id
  const e = wissen()
  const teil = e.alle('section').find((s) => s.kinder[0].textContent === 'Wann welcher Weg gilt')
  return {
    text: e.textContent,
    status: e.querySelector('.statuswort').textContent,
    kriterien: e.querySelector('.kriterien')?.textContent ?? '',
    saetze: teil ? teil.alle('p').map((p) => p.textContent) : [], // Das Blatt, also auch der Druck.
    weiter: e.alle('a').find((a) => a.textContent === 'Weiter geht es dort')?.attr.href.slice('#/wissen/'.length) ?? null,
    zu: (x) => e.alle('.verbindung').filter((a) => a.name === 'article' && a.alle('a').some((l) => l.attr.href === '#/wissen/' + x.id)).map((a) => a.querySelector('h3').textContent),
    verlauf: e.querySelector('.verlaufsliste').textContent,
  }
}
// Was dasteht, bevor jemand „Zusammenführen“ antippt.
export function dialogZu(w, v, person) {
  stelleEin(w, person)
  return zusammenlegen(v).textContent
}
