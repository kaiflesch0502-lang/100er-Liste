// Reine Lernlogik ohne Oberfläche: Antworten prüfen, Fragen auswählen, Fortschritt.
(function (root) {
  const ARTICLES = /^(der|die|das|den|dem|ein|eine|einen|mein|meine|dein|deine)\s+/;

  // "Der Fuß-Ball" -> "fussball"; ä, ae und a gelten als gleich.
  function normalize(text) {
    return String(text).toLowerCase().trim()
      .replace(ARTICLES, '')
      .replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')
      .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
  }

  // Anzahl Tippfehler; ein Buchstabendreher zählt als einer.
  function distance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[a.length][b.length];
  }

  // Abstand, falls er noch als Tippfehler durchgeht, sonst Infinity.
  function typoDistance(input, target) {
    if (input === target) return 0;
    if (target.length < 4) return Infinity;
    const dist = distance(input, target);
    if (target.length === 4) {
      // Bei kurzen Wörtern ergibt ein getauschter Buchstabe oft ein anderes Wort (Hand/Hund).
      const sameLetters = [...input].sort().join() === [...target].sort().join();
      return dist === 1 && (input.length !== target.length || sameLetters) ? 1 : Infinity;
    }
    return dist <= (target.length >= 9 ? 2 : 1) ? dist : Infinity;
  }

  function closest(input, answers) {
    return Math.min(Infinity, ...answers.map(a => typoDistance(input, normalize(a))));
  }

  // extra: { Zahl: [selbst ergänzte Antworten] }
  function checkWord(text, item, items, extra = {}) {
    const answersOf = it => it.answers.concat(extra[it.n] || []);
    return [text, ...String(text).split(/\/|,|\boder\b/i)].some(part => {
      const input = normalize(part);
      if (!input) return false;
      const own = closest(input, answersOf(item));
      if (own === 0) return true;
      if (own === Infinity) return false;
      // "Bauch" ist kein Tippfehler für "Buch", sondern ein anderer Begriff der Liste.
      return !items.some(o => o.n !== item.n && closest(input, answersOf(o)) < own);
    });
  }

  function checkNumber(text, item) {
    const t = String(text).trim();
    if (!/^\d{1,3}$/.test(t)) return false;
    const n = Number(t);
    return n === item.n || (item.n === 100 && n === 0);
  }

  // Stufe 0 = neu, 1 = wackelt, 2 = wird, 3 und 4 = sitzt
  const WEIGHT = [5, 8, 4, 2, 1];
  const KNOWN = 3;
  function nextLevel(level, correct, usedHint) {
    if (!correct) return 1;
    if (usedHint) return Math.max(level, 1);
    return Math.min(4, Math.max(level, 1) + 1);
  }

  // Zieht ohne Wiederholung, schwache Begriffe mit höherer Wahrscheinlichkeit.
  function pick(items, levels, count, random = Math.random) {
    const pool = items.slice();
    const out = [];
    while (pool.length && out.length < count) {
      const weights = pool.map(it => WEIGHT[levels[it.n] || 0]);
      let r = random() * weights.reduce((a, b) => a + b, 0);
      let i = 0;
      while (i < pool.length - 1 && (r -= weights[i]) >= 0) i++;
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }

  const api = { normalize, distance, checkWord, checkNumber, nextLevel, pick, KNOWN };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
