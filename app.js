(function () {
  const { ROOMS, ITEMS } = Data;
  const KEY = 'hunderter-liste-v1';
  const view = document.getElementById('view');
  const dialog = document.getElementById('dialog');
  const byNumber = n => ITEMS.find(i => i.n === n);
  const itemsOf = room => ITEMS.filter(i => i.room === room);

  // ---------- Speicher ----------
  const emptyState = () => ({ levels: {}, hints: {}, extra: {}, setup: { rooms: [0], mode: 'word', count: 10 } });

  // Übernimmt nur gültige Werte, auch aus importierten Dateien.
  function clean(raw) {
    const s = emptyState();
    if (!raw || typeof raw !== 'object') return s;
    for (const { n } of ITEMS) {
      const level = raw.levels?.[n];
      if (Number.isInteger(level) && level >= 0 && level <= 4) s.levels[n] = level;
      const hint = raw.hints?.[n];
      if (typeof hint === 'string' && hint.trim()) s.hints[n] = hint.slice(0, 300);
      const extra = raw.extra?.[n];
      if (Array.isArray(extra)) {
        const words = extra.filter(w => typeof w === 'string' && w.trim()).map(w => w.slice(0, 60));
        if (words.length) s.extra[n] = words;
      }
    }
    const setup = raw.setup || {};
    if (Array.isArray(setup.rooms)) s.setup.rooms = ROOMS.map(r => r.id).filter(id => setup.rooms.includes(id));
    if (['word', 'number', 'mixed'].includes(setup.mode)) s.setup.mode = setup.mode;
    if ([10, 20, 100].includes(setup.count)) s.setup.count = setup.count;
    return s;
  }
  function load() {
    try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return emptyState(); }
  }
  let storageFailed = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); storageFailed = false; } catch { storageFailed = true; }
  }
  let state = load();
  let run = null; // laufende Quizrunde

  const level = it => state.levels[it.n] || 0;
  const isKnown = it => level(it) >= Logic.KNOWN;
  const hintOf = it => state.hints[it.n] || it.hint;

  // ---------- DOM-Helfer ----------
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...children.flat().filter(c => c != null && c !== false));
    return el;
  }
  const show = (...els) => view.replaceChildren(...els.filter(Boolean));
  const plate = (text, cls = '') => h('span', { class: `plate ${cls}` }, text);
  const icon = it => h('span', { class: 'icon', 'aria-hidden': 'true' }, it.icon);

  // ---------- Haus (Übersicht) ----------
  function viewHouse() {
    const known = ITEMS.filter(isKnown).length;
    const learning = ITEMS.filter(it => level(it) && !isKnown(it)).length;
    const started = known + learning > 0;
    show(
      h('header', { class: 'intro' },
        h('h1', {}, 'Die 100er-Liste'),
        h('p', {}, started
          ? `${known} von 100 Begriffen gelernt, ${learning} angefangen. Als gelernt zählt ein Begriff, wenn du ihn im Quiz zweimal hintereinander ohne Tipp gewusst hast. Dann leuchtet sein Fenster.`
          : 'Jeder Begriff ist ein Fenster. Es leuchtet, sobald du ihn gelernt hast. Fang ganz unten mit der Baumliste an.'),
        h('a', { class: 'button', href: started ? '#/quiz' : '#/lernen/0' }, started ? 'Quiz starten' : 'Baumliste lernen')),
      h('div', { class: 'house' },
        h('div', { class: 'roof', 'aria-hidden': 'true' }),
        ROOMS.slice().reverse().map(room => {
          const items = itemsOf(room);
          return h('a', { class: 'floor', href: `#/lernen/${room.id}` },
            h('span', { class: 'floor-name' }, room.name,
              h('small', {}, `Zahlen ${String(room.from).padStart(2, '0')}–${room.to}`),
              h('small', {}, `${items.filter(isKnown).length} von ${items.length} gelernt`)),
            h('span', { class: 'windows', 'aria-hidden': 'true' },
              items.map(it => h('i', { class: isKnown(it) ? 'lit' : level(it) ? 'dim' : '' }))));
        })),
    );
  }

  // ---------- Lernen ----------
  let covered = false;
  function viewLearn(id) {
    const index = Math.max(0, ROOMS.findIndex(r => String(r.id) === id));
    const room = ROOMS[index];
    const next = ROOMS[index + 1];
    show(
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'Raum wählen' }, ROOMS.map(r =>
        h('a', { href: `#/lernen/${r.id}`, 'aria-current': r === room && 'page' }, r.name))),
      h('h1', {}, room.name),
      h('p', { class: 'lead' }, room.id === 0
        ? 'Lerne diese Bilder zuerst. Die 1 bis 9 brauchst du für jeden weiteren Raum.'
        : `Die ${room.id} vorne steht für den Raum. Die hintere Ziffer bringt das Bild aus der Baumliste mit.`),
      h('label', { class: 'switch' },
        h('input', { type: 'checkbox', checked: covered, onchange: e => { covered = e.target.checked; viewLearn(id); } }),
        'Begriffe verdecken'),
      h('ul', { class: 'cards' }, itemsOf(room).map(it => learnCard(it))),
      h('div', { class: 'actions' },
        h('button', { class: 'button', onclick: () => startRun([room.id], 100) }, `${room.name} abfragen`),
        next && h('a', { class: 'button quiet', href: `#/lernen/${next.id}` }, `Weiter: ${next.name}`)),
    );
    const tab = view.querySelector('.tabs [aria-current]');
    tab.parentNode.scrollLeft = tab.offsetLeft - 60;
  }

  function learnCard(it) {
    const li = h('li', { class: 'card' });
    const fill = hidden => li.replaceChildren(plate(it.label), hidden
      ? h('button', { class: 'cover', onclick: () => { fill(false); li.querySelector('button').focus(); } }, 'Aufdecken')
      : h('div', { class: 'card-text' },
        h('strong', {}, icon(it), it.word),
        h('p', {}, hintOf(it)),
        h('button', { class: 'link', 'aria-label': `Eselsbrücke für ${it.word} ändern`, onclick: () => editHint(it, () => fill(false)) }, 'Ändern')));
    fill(covered);
    return li;
  }

  function editHint(it, done) {
    const area = h('textarea', { id: 'hint', rows: 3, maxlength: 300 });
    area.value = hintOf(it);
    const extras = (state.extra[it.n] || []).slice();
    const chips = h('div', { class: 'chips' });
    const drawChips = () => chips.replaceChildren(...extras.map(w =>
      h('button', { type: 'button', class: 'chip', 'aria-label': `${w} entfernen`, onclick: () => { extras.splice(extras.indexOf(w), 1); drawChips(); } }, `${w} ✕`)));
    drawChips();
    const store = text => {
      if (text && text !== it.hint) state.hints[it.n] = text; else delete state.hints[it.n];
      if (extras.length) state.extra[it.n] = extras; else delete state.extra[it.n];
      save(); dialog.close(); done();
    };
    dialog.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); store(area.value.trim()); } },
      h('h2', { id: 'dialog-title' }, `${it.label} ${it.word}`),
      h('label', { for: 'hint' }, 'Deine Eselsbrücke'), area,
      extras.length > 0 && h('p', {}, 'Von dir ergänzte Antworten:'), chips,
      h('div', { class: 'actions' },
        h('button', { class: 'button' }, 'Speichern'),
        state.hints[it.n] && h('button', { type: 'button', class: 'button quiet', onclick: () => store('') }, 'Original zurückholen'),
        h('button', { type: 'button', class: 'button quiet', onclick: () => dialog.close() }, 'Abbrechen'))));
    dialog.showModal();
  }

  // ---------- Quiz ----------
  function viewQuiz() {
    if (run) return run.pos < run.queue.length ? viewQuestion() : viewResult();
    const { setup } = state;
    const choice = (type, name, value, label, checked, onchange) =>
      h('label', { class: 'choice' }, h('input', { type, name, value, checked, onchange }), h('span', {}, label));
    const start = h('button', { class: 'button', onclick: () => startRun(setup.rooms, setup.count) }, 'Los geht’s');
    const update = () => { save(); start.disabled = setup.rooms.length === 0; };
    const setRooms = ids => { setup.rooms = ids; save(); viewQuiz(); };
    start.disabled = setup.rooms.length === 0;
    show(
      h('h1', {}, 'Quiz'),
      h('p', { class: 'lead' }, 'Synonyme und kleine Tippfehler zählen als richtig. Was noch wackelt, kommt öfter dran.'),
      h('fieldset', {}, h('legend', {}, 'Räume'),
        h('div', { class: 'choices' }, ROOMS.map(r => choice('checkbox', 'room', r.id, r.name, setup.rooms.includes(r.id), e => {
          setup.rooms = ROOMS.map(x => x.id).filter(x => x === r.id ? e.target.checked : setup.rooms.includes(x));
          update();
        }))),
        h('button', { class: 'link', onclick: () => setRooms(ROOMS.map(r => r.id)) }, 'Alle wählen'), ' ',
        h('button', { class: 'link', onclick: () => setRooms([]) }, 'Keinen')),
      h('fieldset', {}, h('legend', {}, 'Richtung'),
        h('div', { class: 'choices' }, [['word', 'Zahl → Begriff'], ['number', 'Begriff → Zahl'], ['mixed', 'Gemischt']]
          .map(([v, l]) => choice('radio', 'mode', v, l, setup.mode === v, () => { setup.mode = v; update(); })))),
      h('fieldset', {}, h('legend', {}, 'Fragen'),
        h('div', { class: 'choices' }, [[10, '10'], [20, '20'], [100, 'Alle']]
          .map(([v, l]) => choice('radio', 'count', v, l, setup.count === v, () => { setup.count = v; update(); })))),
      start,
    );
  }

  function toQuestion(item) {
    const mode = state.setup.mode;
    return { item, asks: mode === 'mixed' ? (Math.random() < 0.5 ? 'word' : 'number') : mode };
  }
  function startItems(items) {
    run = { queue: items.map(toQuestion), pos: 0, total: items.length, right: 0, missed: [] };
    if (location.hash === '#/quiz') viewQuiz(); else location.hash = '#/quiz';
  }
  function startRun(roomIds, count) {
    startItems(Logic.pick(ITEMS.filter(i => roomIds.includes(i.room.id)), state.levels, count));
  }

  // Der Tipp führt zum Bild hin, ohne den Begriff zu nennen.
  function clue({ item, asks }) {
    if (asks === 'number') return item.n === 100 ? 'Raum: Fitnessraum, ganz am Ende' : `Raum: ${item.room.name}`;
    const digit = n => `${byNumber(n).word} ${byNumber(n).icon}`;
    if (item.n < 20 || item.n === 100) return `So sieht es aus: ${item.icon}`;
    if (item.n % 10 === 0) return `Ein Raum, und die ${item.n / 10} ist: ${digit(item.n / 10)}`;
    return `${item.room.name}, und die ${item.n % 10} ist: ${digit(item.n % 10)}`;
  }

  function viewQuestion() {
    const q = run.queue[run.pos];
    const { item } = q;
    const asksWord = q.asks === 'word';
    let answered = false, answeredAt = 0, hinted = false;

    const input = h('input', {
      id: 'answer', type: 'text', inputmode: asksWord ? 'text' : 'numeric', autocomplete: 'off',
      autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: 60, enterkeyhint: 'go',
    });
    const submit = h('button', { class: 'button' }, 'Prüfen');
    const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
    const hintButton = h('button', { type: 'button', class: 'button quiet', onclick: () => {
      hinted = true;
      hintButton.hidden = true;
      feedback.replaceChildren(h('p', { class: 'clue' }, clue(q)));
      input.focus();
    } }, 'Tipp');

    function answer() {
      const text = input.value.trim();
      const correct = asksWord ? Logic.checkWord(text, item, ITEMS, state.extra) : Logic.checkNumber(text, item);
      const before = level(item);
      answered = true;
      answeredAt = Date.now();
      input.readOnly = true;
      hintButton.hidden = true;
      submit.textContent = 'Weiter';

      const settle = good => {
        state.levels[item.n] = Logic.nextLevel(before, good, hinted);
        if (good && !q.repeat) run.right++;
        save();
      };
      settle(correct);
      let again = null;
      if (!correct) {
        if (!run.missed.includes(item)) run.missed.push(item);
        again = { ...q, repeat: true };
        run.queue.splice(Math.min(run.pos + 4, run.queue.length), 0, again);
      }

      const render = good => {
        feedback.className = `feedback ${good ? 'good' : 'bad'}`;
        feedback.replaceChildren(...[
          h('p', { class: 'verdict' }, good ? 'Richtig!' : text ? 'Leider nicht.' : 'Hier ist die Lösung:'),
          h('div', { class: 'solution' }, plate(item.label, 'small'), h('strong', {}, icon(item), item.word)),
          h('p', {}, hintOf(item)),
          !good && asksWord && text && h('button', { type: 'button', class: 'link', onclick: () => {
            run.queue.splice(run.queue.indexOf(again), 1);
            if (!q.repeat) run.missed.splice(run.missed.indexOf(item), 1);
            (state.extra[item.n] = state.extra[item.n] || []).push(text);
            settle(true);
            render(true);
            submit.focus();
          } }, `„${text}“ war trotzdem richtig`)].filter(Boolean));
      };
      render(correct);
      submit.scrollIntoView({ block: 'nearest' });
    }

    const form = h('form', { class: 'question', onsubmit: e => {
      e.preventDefault();
      if (!answered) return answer();
      if (Date.now() - answeredAt < 300) return; // versehentliches Doppel-Enter
      run.pos++;
      viewQuiz();
    } },
      h('label', { for: 'answer' }, q.repeat ? 'Noch einmal: ' : '', asksWord ? 'Welcher Begriff gehört zu' : 'Welche Zahl gehört zu'),
      asksWord ? plate(item.label, 'big') : h('div', { class: 'big-word' }, icon(item), item.word),
      input, feedback,
      h('div', { class: 'actions' }, submit, hintButton));

    show(
      h('div', { class: 'run-head' },
        h('progress', { max: run.queue.length, value: run.pos, 'aria-label': 'Fortschritt der Runde' }),
        h('span', {}, `${run.pos + 1} / ${run.queue.length}`),
        h('button', { class: 'link', onclick: () => { run = null; viewQuiz(); } }, 'Beenden')),
      form);
    input.focus();
  }

  function viewResult() {
    const { right, total, missed } = run;
    show(
      h('h1', {}, `${right} von ${total} auf Anhieb richtig`),
      h('p', { class: 'lead' }, missed.length ? 'Diese Begriffe schaust du dir am besten noch einmal an:' : 'Fehlerfrei. Trau dich an den nächsten Raum!'),
      missed.length > 0 && h('ul', { class: 'cards' }, missed.map(learnCardOpen)),
      h('div', { class: 'actions' },
        missed.length > 0 && h('button', { class: 'button', onclick: () => startItems(missed) }, 'Fehler wiederholen'),
        h('button', { class: missed.length ? 'button quiet' : 'button', onclick: () => { run = null; viewQuiz(); } }, 'Neue Runde'),
        h('a', { class: 'button quiet', href: '#/haus', onclick: () => { run = null; } }, 'Zum Haus')));
  }
  function learnCardOpen(it) {
    const was = covered;
    covered = false;
    const card = learnCard(it);
    covered = was;
    return card;
  }

  // ---------- Mehr ----------
  function viewMore(message) {
    const status = h('p', { role: 'status', class: 'status' }, message || (storageFailed ? 'Achtung: Dein Browser speichert den Fortschritt gerade nicht.' : ''));
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      try {
        const data = JSON.parse(await file.files[0].text());
        if (!data || typeof data.levels !== 'object') throw new Error();
        if (!confirm('Der Fortschritt auf diesem Gerät wird durch die Datei ersetzt. Fortfahren?')) return;
        state = clean(data);
        run = null;
        save();
        viewMore('Fortschritt geladen.');
      } catch { status.textContent = 'Diese Datei passt nicht. Wähle eine Datei, die du hier gesichert hast.'; }
      file.value = '';
    } });
    show(
      h('h1', {}, 'Mehr'), status,
      h('section', {}, h('h2', {}, 'Aufs Handy legen'),
        h('p', {}, h('strong', {}, 'iPhone: '), 'In Safari auf Teilen tippen, dann „Zum Home-Bildschirm“.'),
        h('p', {}, h('strong', {}, 'Android: '), 'In Chrome das Menü öffnen, dann „Zum Startbildschirm hinzufügen“ oder „App installieren“.'),
        h('p', {}, 'Nach dem ersten Öffnen läuft die App auch ohne Internet.')),
      h('section', {}, h('h2', {}, 'Fortschritt mitnehmen'),
        h('p', {}, 'Dein Fortschritt bleibt auf diesem Gerät. Mit einer Datei nimmst du ihn auf ein anderes mit.'),
        h('div', { class: 'actions' },
          h('button', { class: 'button', onclick: () => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
            h('a', { href: url, download: '100er-liste-fortschritt.json' }).click();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
          } }, 'Datei sichern'),
          h('button', { class: 'button quiet', onclick: () => file.click() }, 'Datei laden'), file)),
      h('section', {}, h('h2', {}, 'Neu anfangen'),
        h('p', {}, 'Setzt den Lernstand zurück. Deine Eselsbrücken und ergänzten Antworten bleiben.'),
        h('button', { class: 'button danger', onclick: () => {
          if (!confirm('Lernstand wirklich zurücksetzen?')) return;
          state.levels = {};
          run = null;
          save();
          viewMore('Lernstand zurückgesetzt.');
        } }, 'Lernstand zurücksetzen')));
  }

  // ---------- Navigation ----------
  function route() {
    const [, page = 'haus', arg] = location.hash.split('/');
    if (dialog.open) dialog.close();
    ({ lernen: () => viewLearn(arg), quiz: viewQuiz, mehr: () => viewMore() }[page] || viewHouse)();
    document.querySelectorAll('nav a').forEach(a => {
      if (a.getAttribute('href') === `#/${page || 'haus'}`) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
