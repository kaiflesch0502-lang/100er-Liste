// Ausführen mit: node --test tests/logic.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ITEMS, ROOMS } = require('../data.js');
const L = require('../logic.js');

const item = n => ITEMS.find(i => i.n === n);
const ok = (n, text, extra) => L.checkWord(text, item(n), ITEMS, extra);

test('Liste ist vollständig', () => {
  assert.deepStrictEqual(ITEMS.map(i => i.n), Array.from({ length: 100 }, (_, i) => i + 1));
  assert.ok(ITEMS.every(i => i.icon && i.word && i.hint && i.room));
  assert.strictEqual(ROOMS.length, 9);
  assert.strictEqual(new Set(ITEMS.map(i => i.icon)).size, 100, 'Symbole eindeutig');
});

test('Alle hinterlegten Antworten zählen', () => {
  for (const it of ITEMS) for (const a of it.answers) assert.ok(ok(it.n, a), `${it.n}: ${a}`);
});

test('Kein Hauptbegriff zählt bei einer anderen Zahl', () => {
  for (const a of ITEMS) for (const b of ITEMS) {
    if (a !== b) assert.ok(!ok(b.n, a.word), `${a.word} zählt bei ${b.word}`);
  }
});

test('Synonyme, Artikel und Schreibweisen', () => {
  for (const [n, t] of [[94, 'Po'], [94, 'der Hintern'], [94, 'GESAESS'], [94, 'Gesäß / Gesäßtasche'],
    [6, 'wuerfel'], [6, 'Wurfel'], [51, 'die Couch'], [13, 'Lift'], [91, 'fuesse'], [11, 'Fuß-Ball'],
    [94, 'Po oder Hintern']]) assert.ok(ok(n, t), `${n}: ${t}`);
});

test('Tippfehler ja, andere Wörter nein', () => {
  for (const [n, t] of [[43, 'Geschirspühlmaschine'], [38, 'Zahnbürtse'], [21, 'Bet'], [9, 'Kazte']]) {
    assert.ok(ok(n, t), `${n}: ${t}`);
  }
  for (const [n, t] of [[26, 'Bauch'], [95, 'Buch'], [5, 'Hund'], [14, 'Herd'], [65, 'Rasen'], [1, ''], [1, '  '], [94, 'Pa']]) {
    assert.ok(!ok(n, t), `${n}: ${t}`);
  }
});

test('Eigene Antworten zählen', () => {
  assert.ok(!ok(94, 'Sitzfleisch'));
  assert.ok(ok(94, 'Sitzfleisch', { 94: ['Sitzfleisch'] }));
});

test('Zahlen', () => {
  assert.ok(L.checkNumber('1', item(1)) && L.checkNumber('01', item(1)));
  assert.ok(['100', '00', '0'].every(t => L.checkNumber(t, item(100))));
  assert.ok(!L.checkNumber('', item(100)) && !L.checkNumber('43', item(34)));
});

test('Lernstufen', () => {
  assert.strictEqual(L.nextLevel(0, true), 2);
  assert.strictEqual(L.nextLevel(4, true), 4);
  assert.strictEqual(L.nextLevel(4, false), 1);
  assert.strictEqual(L.nextLevel(2, true, true), 2);
});

test('Auswahl: ohne Doppelte, Schwaches häufiger', () => {
  const all = L.pick(ITEMS, {}, 500);
  assert.strictEqual(new Set(all).size, 100);
  let weak = 0;
  for (let i = 0; i < 2000; i++) if (L.pick([item(1), item(2)], { 1: 1, 2: 4 }, 1)[0].n === 1) weak++;
  assert.ok(weak > 1600, String(weak));
});
