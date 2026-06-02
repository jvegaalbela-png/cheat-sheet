/* Drummer's Cheat Sheet Builder
 * Keyboard-driven, real-time song-structure capture with embedded rhythm notation.
 */
'use strict';

/* ------------------------------------------------------------------ *
 * Section type definitions (shortcut key -> type)
 * ------------------------------------------------------------------ */
const SECTION_DEFS = {
  i: { type: 'intro',  base: 'Intro',  color: 'var(--intro)'  },
  v: { type: 'verse',  base: 'Verse',  color: 'var(--verse)'  },
  c: { type: 'chorus', base: 'Chorus', color: 'var(--chorus)' },
  b: { type: 'bridge', base: 'Bridge', color: 'var(--bridge)' },
  o: { type: 'outro',  base: 'Outro',  color: 'var(--outro)'  },
  z: { type: 'custom', base: 'Section', color: 'var(--custom)' },
};
const TYPE_COLOR = Object.fromEntries(
  Object.values(SECTION_DEFS).map(d => [d.type, d.color])
);

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */
const STORAGE_KEY = 'drummer-cheat-sheet-v1';

let song = blankSong();
let currentId = null;        // currently selected section
let measureBuffer = '';      // digits typed for the current section's measure count
let focusNotesId = null;     // section whose notes textarea should be focused after render
let focusNameId = null;      // section whose name input should be focused after render

function blankSong() {
  return { title: '', artist: '', tempo: '', timeSig: '4/4', sections: [] };
}

function uid() {
  return 'sec_' + Math.random().toString(36).slice(2, 9);
}

/* ------------------------------------------------------------------ *
 * Naming / numbering
 * ------------------------------------------------------------------ */
function nameForNewSection(type) {
  const sameType = song.sections.filter(s => s.type === type);

  if (type === 'intro') {
    if (sameType.length === 0) return 'Intro';
    if (sameType.length === 1) return 'Re-Intro';
    return 'Re-Intro ' + sameType.length; // 3rd intro -> "Re-Intro 2"
  }
  if (type === 'outro') {
    return sameType.length === 0 ? 'Outro' : 'Outro ' + (sameType.length + 1);
  }
  if (type === 'custom') {
    return 'Section';
  }
  // verse / chorus / bridge -> numbered by the next available number
  const base = SECTION_DEFS[Object.keys(SECTION_DEFS).find(k => SECTION_DEFS[k].type === type)].base;
  let max = 0;
  for (const s of sameType) {
    const m = /(\d+)\s*$/.exec(s.name);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return base + ' ' + (max + 1);
}

/* ------------------------------------------------------------------ *
 * Mutations
 * ------------------------------------------------------------------ */
function addSection(type) {
  const sec = {
    id: uid(),
    type,
    name: nameForNewSection(type),
    measures: '',
    notes: '',
    notesOpen: false,
    rhythm: null, // created on demand: { sub, beats, steps:[], cursor }
  };
  song.sections.push(sec);
  currentId = sec.id;
  measureBuffer = '';
  if (type === 'custom') focusNameId = sec.id; // jump straight to naming
  render();
  save();
}

function currentSection() {
  return song.sections.find(s => s.id === currentId) || null;
}

function appendMeasureDigit(d) {
  const sec = currentSection();
  if (!sec) return;
  if (measureBuffer.length >= 3) return; // sane cap
  measureBuffer += d;
  sec.measures = parseInt(measureBuffer, 10);
  render();
  save();
}

function backspaceMeasure() {
  const sec = currentSection();
  if (!sec) return;
  measureBuffer = measureBuffer.slice(0, -1);
  sec.measures = measureBuffer ? parseInt(measureBuffer, 10) : '';
  render();
  save();
}

function openNotes() {
  const sec = currentSection();
  if (!sec) return;
  sec.notesOpen = true;
  focusNotesId = sec.id;
  render();
}

function toggleRhythm() {
  const sec = currentSection();
  if (!sec) return;
  if (sec.rhythm) {
    sec.rhythm = null;
  } else {
    sec.rhythm = newRhythm();
  }
  render();
  save();
}

function newRhythm() {
  const beats = beatsFromTimeSig();
  const sub = subFromTimeSig();
  return { sub, beats, steps: new Array(beats * sub).fill(false), cursor: 0 };
}

function beatsFromTimeSig() {
  const top = parseInt(song.timeSig.split('/')[0], 10) || 4;
  // for x/8 meters, group into dotted-quarter beats where it divides evenly
  if (song.timeSig === '6/8') return 2;
  if (song.timeSig === '7/8') return 7; // keep as eighth pulses
  return top;
}
function subFromTimeSig() {
  if (song.timeSig === '6/8') return 3; // 3 eighths per dotted-quarter beat
  if (song.timeSig === '7/8') return 1; // each step is an eighth
  return 4; // 16th-note grid
}

function deleteSection(id) {
  const idx = song.sections.findIndex(s => s.id === id);
  if (idx === -1) return;
  song.sections.splice(idx, 1);
  if (currentId === id) {
    const next = song.sections[idx] || song.sections[idx - 1];
    currentId = next ? next.id : null;
    measureBuffer = '';
  }
  render();
  save();
}

function selectRelative(delta) {
  if (song.sections.length === 0) return;
  let idx = song.sections.findIndex(s => s.id === currentId);
  if (idx === -1) idx = delta > 0 ? -1 : 0;
  idx = Math.min(song.sections.length - 1, Math.max(0, idx + delta));
  currentId = song.sections[idx].id;
  measureBuffer = '';
  render();
}

function finishSection(shift) {
  // Tab: "done with this section, ready for the next one."
  measureBuffer = '';
  if (shift) {
    selectRelative(-1);
  } else {
    // stay on the last section; the next shortcut appends a new one.
    flashStatus('Section finished — press a shortcut for the next one');
    render();
  }
}

/* ------------------------------------------------------------------ *
 * Global keyboard handling
 * ------------------------------------------------------------------ */
window.addEventListener('keydown', (e) => {
  const el = document.activeElement;
  const inField = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

  // --- typing inside a text field ---
  if (inField) {
    if (e.key === 'Escape') { e.preventDefault(); el.blur(); }
    else if (e.key === 'Tab' && el.classList.contains('notes')) { e.preventDefault(); el.blur(); }
    else if (e.key === 'Enter' && el.classList.contains('name-input')) { e.preventDefault(); el.blur(); }
    return;
  }

  // --- rhythm grid focused: local editing keys ---
  if (el && el.classList && el.classList.contains('rhythm')) {
    if (handleRhythmKey(el, e)) return;
  }

  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const k = e.key.toLowerCase();

  if (SECTION_DEFS[k]) { e.preventDefault(); addSection(SECTION_DEFS[k].type); return; }
  if (/^[0-9]$/.test(e.key)) { e.preventDefault(); appendMeasureDigit(e.key); return; }
  if (k === 'n') { e.preventDefault(); openNotes(); return; }
  if (k === 'r') { e.preventDefault(); toggleRhythm(); return; }
  if (e.key === 'Tab') { e.preventDefault(); finishSection(e.shiftKey); return; }
  if (e.key === 'Backspace') { e.preventDefault(); backspaceMeasure(); return; }
  if (e.key === 'ArrowUp') { e.preventDefault(); selectRelative(-1); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); selectRelative(1); return; }
  if (e.key === 'Delete') { e.preventDefault(); if (currentId) deleteSection(currentId); return; }
  if (e.key === '?') { e.preventDefault(); toggleHelp(); return; }
});

function handleRhythmKey(gridEl, e) {
  const id = gridEl.dataset.sectionId;
  const sec = song.sections.find(s => s.id === id);
  if (!sec || !sec.rhythm) return false;
  const r = sec.rhythm;
  if (e.key === 'ArrowLeft') { e.preventDefault(); r.cursor = Math.max(0, r.cursor - 1); renderRhythmInPlace(sec); return true; }
  if (e.key === 'ArrowRight') { e.preventDefault(); r.cursor = Math.min(r.steps.length - 1, r.cursor + 1); renderRhythmInPlace(sec); return true; }
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    r.steps[r.cursor] = !r.steps[r.cursor];
    if (e.key === 'Enter') r.cursor = Math.min(r.steps.length - 1, r.cursor + 1);
    renderRhythmInPlace(sec); save(); return true;
  }
  if (e.key === 'Escape') { e.preventDefault(); gridEl.blur(); return true; }
  return false;
}

/* ------------------------------------------------------------------ *
 * Rendering
 * ------------------------------------------------------------------ */
const sheetEl = document.getElementById('sheet');
const emptyEl = document.getElementById('empty-state');

function render() {
  sheetEl.innerHTML = '';
  emptyEl.hidden = song.sections.length > 0;

  song.sections.forEach((sec, i) => {
    sheetEl.appendChild(renderCard(sec, i));
  });

  // restore focus requests
  if (focusNotesId) {
    const ta = sheetEl.querySelector(`textarea[data-section-id="${focusNotesId}"]`);
    if (ta) { ta.focus(); }
    focusNotesId = null;
  }
  if (focusNameId) {
    const inp = sheetEl.querySelector(`input.name-input[data-section-id="${focusNameId}"]`);
    if (inp) { inp.focus(); inp.select(); }
    focusNameId = null;
  }

  // keep current card in view
  const cur = sheetEl.querySelector('.card.current');
  if (cur) cur.scrollIntoView({ block: 'nearest' });

  renderStatus();
  syncMeta();
}

function renderCard(sec, index) {
  const card = document.createElement('div');
  card.className = 'card' + (sec.id === currentId ? ' current' : '');
  card.style.setProperty('--type-color', TYPE_COLOR[sec.type] || 'var(--border)');
  card.dataset.sectionId = sec.id;
  card.addEventListener('mousedown', (ev) => {
    // selecting a card by clicking it (but let inner controls do their thing)
    if (ev.target === card || ev.target.classList.contains('card-head')) {
      currentId = sec.id; measureBuffer = ''; render();
    }
  });

  /* --- head row --- */
  const head = document.createElement('div');
  head.className = 'card-head';

  const idx = document.createElement('span');
  idx.className = 'section-index';
  idx.textContent = (index + 1) + '.';
  head.appendChild(idx);

  const name = document.createElement('input');
  name.className = 'name-input';
  name.value = sec.name;
  name.dataset.sectionId = sec.id;
  name.spellcheck = false;
  name.addEventListener('focus', () => { currentId = sec.id; });
  name.addEventListener('input', () => { sec.name = name.value; save(); });
  name.addEventListener('blur', () => { renderStatus(); });
  head.appendChild(name);

  const measures = document.createElement('div');
  measures.className = 'measures';
  measures.title = 'Length in measures — type a number';
  const num = document.createElement('span');
  num.className = 'num';
  num.textContent = (sec.measures === '' || sec.measures == null) ? '–' : sec.measures;
  const lbl = document.createElement('span');
  lbl.className = 'lbl';
  lbl.textContent = sec.measures === 1 ? 'bar' : 'bars';
  measures.appendChild(num);
  measures.appendChild(lbl);
  measures.addEventListener('mousedown', () => { currentId = sec.id; measureBuffer = ''; render(); });
  head.appendChild(measures);

  const spacer = document.createElement('div');
  spacer.className = 'spacer';
  head.appendChild(spacer);

  head.appendChild(miniBtn('Notes', sec.notesOpen || sec.notes, () => {
    currentId = sec.id; openNotes();
  }));
  head.appendChild(miniBtn('Rhythm', !!sec.rhythm, () => {
    currentId = sec.id; toggleRhythm();
  }));
  head.appendChild(miniBtn('Del', false, () => deleteSection(sec.id), 'danger'));

  card.appendChild(head);

  /* --- notes --- */
  const notes = document.createElement('textarea');
  notes.className = 'notes' + (sec.notesOpen || sec.notes ? '' : ' hidden');
  notes.placeholder = 'Notes — fills, dynamics, cues, "watch the kick"…';
  notes.value = sec.notes;
  notes.dataset.sectionId = sec.id;
  notes.rows = 2;
  notes.addEventListener('focus', () => { currentId = sec.id; });
  notes.addEventListener('input', () => { sec.notes = notes.value; save(); });
  card.appendChild(notes);

  /* --- rhythm (at the end of the section, where the notes go) --- */
  if (sec.rhythm) {
    card.appendChild(renderRhythm(sec));
  }

  return card;
}

function miniBtn(label, active, onClick, extra) {
  const b = document.createElement('button');
  b.className = 'mini-btn' + (active ? ' active' : '') + (extra ? ' ' + extra : '');
  b.textContent = label;
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return b;
}

/* ------------------------------------------------------------------ *
 * Rhythm editor
 * ------------------------------------------------------------------ */
function renderRhythm(sec) {
  const r = sec.rhythm;
  const wrap = document.createElement('div');
  wrap.className = 'rhythm';
  wrap.tabIndex = 0;
  wrap.dataset.sectionId = sec.id;
  wrap.addEventListener('focus', () => { currentId = sec.id; renderStatus(); });

  /* toolbar */
  const tb = document.createElement('div');
  tb.className = 'rhythm-toolbar';

  tb.appendChild(document.createTextNode('Grid:'));
  const seg = document.createElement('div');
  seg.className = 'seg';
  [['1/8', 2], ['1/16', 4], ['Triplet', 3]].forEach(([lbl, val]) => {
    const b = document.createElement('button');
    b.textContent = lbl;
    if (r.sub === val) b.classList.add('on');
    b.addEventListener('click', () => setSub(sec, val));
    seg.appendChild(b);
  });
  tb.appendChild(seg);

  const stepper = document.createElement('span');
  stepper.className = 'stepper';
  stepper.appendChild(document.createTextNode('Beats:'));
  const minus = document.createElement('button'); minus.textContent = '–';
  minus.addEventListener('click', () => setBeats(sec, r.beats - 1));
  const bnum = document.createElement('span'); bnum.textContent = r.beats; bnum.style.minWidth = '16px'; bnum.style.textAlign = 'center';
  const plus = document.createElement('button'); plus.textContent = '+';
  plus.addEventListener('click', () => setBeats(sec, r.beats + 1));
  stepper.appendChild(minus); stepper.appendChild(bnum); stepper.appendChild(plus);
  tb.appendChild(stepper);

  const clear = document.createElement('span');
  clear.className = 'clear';
  const cb = document.createElement('button'); cb.textContent = 'Clear';
  cb.addEventListener('click', () => { r.steps.fill(false); renderRhythmInPlace(sec); save(); });
  clear.appendChild(cb);
  tb.appendChild(clear);

  wrap.appendChild(tb);

  /* step grid */
  const gridWrap = document.createElement('div');
  gridWrap.className = 'grid-wrap';
  gridWrap.appendChild(renderStepGrid(sec));
  wrap.appendChild(gridWrap);

  /* notation */
  const notation = document.createElement('div');
  notation.className = 'notation';
  notation.appendChild(renderNotation(r));
  wrap.appendChild(notation);

  return wrap;
}

function renderStepGrid(sec) {
  const r = sec.rhythm;
  const grid = document.createElement('div');
  grid.className = 'step-grid';

  for (let beat = 0; beat < r.beats; beat++) {
    const group = document.createElement('div');
    group.className = 'beat-group';
    // visual bar lines every 4 quarter-beats (or every 2 for 6/8 dotted beats)
    const beatsPerBar = song.timeSig === '6/8' ? 2 : (parseInt(song.timeSig.split('/')[0], 10) || 4);
    if ((beat + 1) % beatsPerBar === 0 && beat !== r.beats - 1) group.classList.add('barline');

    for (let s = 0; s < r.sub; s++) {
      const i = beat * r.sub + s;
      const btn = document.createElement('button');
      btn.className = 'step' + (r.steps[i] ? ' on' : '') + (s === 0 ? ' downbeat' : '') + (i === r.cursor ? ' cursor' : '');
      btn.addEventListener('click', () => {
        r.cursor = i;
        r.steps[i] = !r.steps[i];
        renderRhythmInPlace(sec);
        save();
      });
      if (s === 0) {
        const tick = document.createElement('span');
        tick.className = 'tick';
        tick.textContent = beat + 1;
        btn.appendChild(tick);
      }
      group.appendChild(btn);
    }
    grid.appendChild(group);
  }
  return grid;
}

function renderRhythmInPlace(sec) {
  const wrap = sheetEl.querySelector(`.rhythm[data-section-id="${sec.id}"]`);
  if (!wrap) { render(); return; }
  const gw = wrap.querySelector('.grid-wrap');
  gw.innerHTML = '';
  gw.appendChild(renderStepGrid(sec));
  const not = wrap.querySelector('.notation');
  not.innerHTML = '';
  not.appendChild(renderNotation(sec.rhythm));
  wrap.focus({ preventScroll: true });
}

function setSub(sec, sub) {
  const r = sec.rhythm;
  r.sub = sub;
  r.steps = new Array(r.beats * sub).fill(false);
  r.cursor = 0;
  renderRhythmInPlace(sec);
  save();
}
function setBeats(sec, beats) {
  beats = Math.min(16, Math.max(1, beats));
  const r = sec.rhythm;
  const next = new Array(beats * r.sub).fill(false);
  for (let i = 0; i < Math.min(next.length, r.steps.length); i++) next[i] = r.steps[i];
  r.beats = beats;
  r.steps = next;
  r.cursor = Math.min(r.cursor, next.length - 1);
  // re-render whole card so barlines recompute
  render();
  save();
}

/* ------------------------------------------------------------------ *
 * Rhythm -> simple single-line notation (SVG)
 * ------------------------------------------------------------------ */
const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

/* Notation engine
 * Works in "ticks". For straight grids the tick is a 16th note (4 ticks/beat);
 * for triplet grids the tick is an eighth-note triplet (3 ticks/beat).
 * Notes last until the next onset (the standard way to notate a stream of hits),
 * and beaming follows convention: beams group within a single beat, with primary
 * beams for eighths and secondary beams (incl. partial stubs) for sixteenths.
 */

const INK = '#16181d';

// duration in 16th-note ticks -> note rendering descriptor
function noteValue(ticks) {
  const map = {
    16: { filled: false, stem: false, flags: 0, dot: false }, // whole
    12: { filled: false, stem: true,  flags: 0, dot: true  }, // dotted half
    8:  { filled: false, stem: true,  flags: 0, dot: false }, // half
    6:  { filled: true,  stem: true,  flags: 0, dot: true  }, // dotted quarter
    4:  { filled: true,  stem: true,  flags: 0, dot: false }, // quarter
    3:  { filled: true,  stem: true,  flags: 1, dot: true  }, // dotted eighth
    2:  { filled: true,  stem: true,  flags: 1, dot: false }, // eighth
    1:  { filled: true,  stem: true,  flags: 2, dot: false }, // sixteenth
  };
  if (map[ticks]) return map[ticks];
  for (const u of [16, 12, 8, 6, 4, 3, 2, 1]) if (ticks >= u) return map[u];
  return map[1];
}

// Layout constants shared by the renderers
const NOTE = {
  unitW: 17,        // px per tick
  leftPad: 22,
  rightPad: 16,
  H: 96,
  lineY: 54,        // staff line
  beamY: 18,        // stem tops / primary beam
  beamH: 4,         // beam thickness
  secGap: 7,        // distance to secondary beam
  rx: 5.6, ry: 4.3, // notehead radii
};

function renderNotation(r) {
  const isTriplet = r.sub === 3;
  const ticksPerStep = isTriplet ? 1 : (4 / r.sub); // straight: 16th(1) or 8th(2)
  const ticksPerBeat = isTriplet ? 3 : 4;
  const totalTicks = r.beats * ticksPerBeat;

  const N = NOTE;
  const W = N.leftPad + totalTicks * N.unitW + N.rightPad;
  const root = svg('svg', { width: W, height: N.H, viewBox: `0 0 ${W} ${N.H}` });

  // staff line + bar lines
  root.appendChild(svg('line', { x1: N.leftPad - 8, y1: N.lineY, x2: W - N.rightPad + 8, y2: N.lineY, stroke: '#c9ccd2', 'stroke-width': 1.5 }));
  const beatsPerBar = song.timeSig === '6/8' ? 2 : (parseInt(song.timeSig.split('/')[0], 10) || 4);
  const xOfTick = (t) => N.leftPad + t * N.unitW + N.unitW / 2;

  // collect onset ticks
  const onsetTicks = [];
  for (let i = 0; i < r.steps.length; i++) if (r.steps[i]) onsetTicks.push(i * ticksPerStep);

  // beat number guides
  for (let beat = 0; beat < r.beats; beat++) {
    const x = xOfTick(beat * ticksPerBeat) - N.unitW / 2;
    const t = svg('text', { x, y: N.H - 5, 'font-size': 9, fill: '#aeb3bd', 'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace' });
    t.textContent = beat + 1;
    root.appendChild(t);
    if (beat > 0 && beat % beatsPerBar === 0) {
      root.appendChild(svg('line', { x1: x, y1: N.lineY - 26, x2: x, y2: N.lineY + 10, stroke: '#c9ccd2', 'stroke-width': 1.2 }));
    }
  }

  if (onsetTicks.length === 0) {
    drawRest(root, (N.leftPad + W - N.rightPad) / 2, totalTicks >= 8 ? 16 : 4); // whole-ish rest, centered
    return root;
  }

  // Build note events: each onset lasts until the next onset (or bar end)
  const events = onsetTicks.map((startTick, k) => {
    const next = (k + 1 < onsetTicks.length) ? onsetTicks[k + 1] : totalTicks;
    const durTicks = next - startTick;
    const value = isTriplet ? tripletValue(durTicks) : noteValue(durTicks);
    const x = xOfTick(startTick);
    return {
      startTick, durTicks, value, x,
      stemX: x + N.rx - 0.4,
      beat: Math.floor(startTick / ticksPerBeat),
    };
  });

  // Leading rest, if the first hit is not on the downbeat
  if (onsetTicks[0] > 0) drawRestRun(root, 0, onsetTicks[0], xOfTick, isTriplet);

  // Draw noteheads + stems
  for (const e of events) {
    drawHead(root, e.x, N.lineY, e.value.filled);
    if (e.value.dot) root.appendChild(svg('circle', { cx: e.x + N.rx + 4, cy: N.lineY - 2, r: 1.7, fill: INK }));
    if (e.value.stem) root.appendChild(svg('line', { x1: e.stemX, y1: N.lineY - 1.5, x2: e.stemX, y2: N.beamY, stroke: INK, 'stroke-width': 1.5 }));
  }

  // Beam groups: runs of consecutive flagged notes within the same beat
  const groups = beamGroups(events);
  for (const g of groups) {
    if (g.length >= 2) drawBeamGroup(root, g);
    else drawFlags(root, g[0].stemX, N.beamY, g[0].value.flags);
  }

  // Triplet brackets over any beat that contains notes
  if (isTriplet) {
    const beatsWithNotes = new Set(events.map(e => e.beat));
    for (const beat of beatsWithNotes) {
      const x1 = xOfTick(beat * 3) - 6;
      const x2 = xOfTick(beat * 3 + 2) + 6;
      const y = N.beamY - 9;
      root.appendChild(svg('path', { d: `M ${x1} ${y + 4} V ${y} H ${x2} V ${y + 4}`, fill: 'none', stroke: INK, 'stroke-width': 1 }));
      const tn = svg('text', { x: (x1 + x2) / 2, y: y - 1, 'font-size': 10, fill: INK, 'text-anchor': 'middle', 'font-style': 'italic', 'font-family': 'serif' });
      tn.textContent = '3';
      root.appendChild(tn);
    }
  }

  return root;
}

function tripletValue(steps) {
  if (steps <= 1) return { filled: true, stem: true, flags: 1, dot: false };   // triplet eighth
  if (steps === 2) return { filled: true, stem: true, flags: 0, dot: false };  // triplet quarter
  return { filled: true, stem: true, flags: 0, dot: false };
}

// Group consecutive flagged (eighth-or-shorter) notes that share a beat.
function beamGroups(events) {
  const groups = [];
  let cur = [];
  for (const e of events) {
    const flagged = e.value.flags >= 1;
    if (flagged && cur.length && cur[cur.length - 1].beat === e.beat) {
      cur.push(e);
    } else {
      if (cur.length) groups.push(cur);
      cur = flagged ? [e] : [];
      if (!flagged) groups.push([e]); // unbeamed note → its own (no-flag) "group"
    }
  }
  if (cur.length) groups.push(cur);
  // Drop single unbeamed (flags 0) groups — they need no beam/flag drawing
  return groups.filter(g => g.length >= 2 || g[0].value.flags >= 1);
}

function drawBeamGroup(root, g) {
  const N = NOTE;
  const x1 = g[0].stemX, x2 = g[g.length - 1].stemX;
  // primary beam
  root.appendChild(svg('rect', { x: x1, y: N.beamY, width: x2 - x1, height: N.beamH, fill: INK }));
  // secondary (16th) beams + partial stubs
  const y2 = N.beamY + N.secGap;
  for (let i = 0; i < g.length; i++) {
    if (g[i].value.flags < 2) continue;
    const leftSec = i > 0 && g[i - 1].value.flags >= 2;
    const rightSec = i < g.length - 1 && g[i + 1].value.flags >= 2;
    if (rightSec) {
      root.appendChild(svg('rect', { x: g[i].stemX, y: y2, width: g[i + 1].stemX - g[i].stemX, height: N.beamH, fill: INK }));
    } else if (!leftSec) {
      // isolated 16th → partial stub (points right if first in group, else left)
      const len = N.unitW * 0.6;
      const sx = (i === 0) ? g[i].stemX : g[i].stemX - len;
      root.appendChild(svg('rect', { x: sx, y: y2, width: len, height: N.beamH, fill: INK }));
    }
  }
}

function drawHead(root, x, lineY, filled) {
  root.appendChild(svg('ellipse', {
    cx: x, cy: lineY, rx: NOTE.rx, ry: NOTE.ry,
    transform: `rotate(-18 ${x} ${lineY})`,
    fill: filled ? INK : '#fff',
    stroke: INK, 'stroke-width': filled ? 1 : 1.7,
  }));
}

function drawFlags(root, stemX, topY, count) {
  for (let f = 0; f < count; f++) {
    const fy = topY + f * 7;
    root.appendChild(svg('path', {
      d: `M ${stemX} ${fy} q 9 3 7 13`,
      fill: 'none', stroke: INK, 'stroke-width': 1.7, 'stroke-linecap': 'round',
    }));
  }
}

// Draw a run of rests spanning [fromTick, toTick) using standard rest values.
function drawRestRun(root, fromTick, toTick, xOfTick, isTriplet) {
  let t = fromTick;
  const values = isTriplet ? [3, 1] : [8, 4, 2, 1];
  let guard = 0;
  while (t < toTick && guard++ < 64) {
    const remaining = toTick - t;
    const v = values.find(val => val <= remaining) || 1;
    drawRest(root, xOfTick(t) + (v > 1 ? NOTE.unitW * (v - 1) / 2 : 0), v);
    t += v;
  }
}

// Draw a single rest of the given tick-duration as a clean custom glyph.
function drawRest(root, x, ticks) {
  const N = NOTE, y = N.lineY;
  if (ticks >= 8) { // half/whole: a small solid block hugging the line
    const onTop = ticks < 16;
    root.appendChild(svg('rect', { x: x - 7, y: onTop ? y - 6 : y, width: 14, height: 5, fill: INK }));
    return;
  }
  if (ticks >= 4) { // quarter rest: a clean zig-zag
    root.appendChild(svg('path', {
      d: `M ${x - 4} ${y - 14} L ${x + 3} ${y - 7} L ${x - 3} ${y - 2} L ${x + 4} ${y + 5}`,
      fill: 'none', stroke: INK, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
    }));
    return;
  }
  // eighth (1 hook) / sixteenth (2 hooks) rest: slash with dotted hooks
  const hooks = ticks >= 2 ? 1 : 2;
  root.appendChild(svg('line', { x1: x - 4, y1: y + 4, x2: x + 4, y2: y - 12, stroke: INK, 'stroke-width': 1.6 }));
  for (let h = 0; h < hooks; h++) {
    const hy = y - 11 + h * 6;
    root.appendChild(svg('circle', { cx: x - 2.5, cy: hy, r: 2.1, fill: INK }));
    root.appendChild(svg('path', { d: `M ${x - 2.5} ${hy} q 4 0 5 4`, fill: 'none', stroke: INK, 'stroke-width': 1.4 }));
  }
}

/* ------------------------------------------------------------------ *
 * Status bar
 * ------------------------------------------------------------------ */
const statusMode = document.getElementById('status-mode');
const statusCurrent = document.getElementById('status-current');
const statusCount = document.getElementById('status-count');
let statusTimer = null;

function renderStatus() {
  const sec = currentSection();
  statusCurrent.textContent = sec
    ? `> ${sec.name}${sec.measures !== '' && sec.measures != null ? '  -  ' + sec.measures + ' bars' : ''}`
    : '';
  const n = song.sections.length;
  const totalBars = song.sections.reduce((a, s) => a + (parseInt(s.measures, 10) || 0), 0);
  statusCount.textContent = n ? `${n} section${n === 1 ? '' : 's'}  -  ${totalBars} bars` : '';
  if (!statusTimer) statusMode.textContent = 'Ready';
}

function flashStatus(msg) {
  statusMode.textContent = msg;
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusTimer = null; statusMode.textContent = 'Ready'; }, 1600);
}

/* ------------------------------------------------------------------ *
 * Song meta wiring
 * ------------------------------------------------------------------ */
const titleEl = document.getElementById('song-title');
const artistEl = document.getElementById('song-artist');
const tempoEl = document.getElementById('song-tempo');
const timesigEl = document.getElementById('song-timesig');

titleEl.addEventListener('input', () => { song.title = titleEl.value; save(); });
artistEl.addEventListener('input', () => { song.artist = artistEl.value; save(); });
tempoEl.addEventListener('input', () => { song.tempo = tempoEl.value; save(); });
timesigEl.addEventListener('change', () => { song.timeSig = timesigEl.value; save(); });

function syncMeta() {
  if (document.activeElement !== titleEl) titleEl.value = song.title || '';
  if (document.activeElement !== artistEl) artistEl.value = song.artist || '';
  if (document.activeElement !== tempoEl) tempoEl.value = song.tempo || '';
  timesigEl.value = song.timeSig || '4/4';
}

/* ------------------------------------------------------------------ *
 * Toolbar actions
 * ------------------------------------------------------------------ */
document.getElementById('btn-help').addEventListener('click', toggleHelp);
function toggleHelp() {
  const h = document.getElementById('help');
  h.hidden = !h.hidden;
}

document.getElementById('btn-print').addEventListener('click', () => window.print());

document.getElementById('btn-clear').addEventListener('click', () => {
  if (song.sections.length && !confirm('Start a new song? This clears the current cheat sheet.')) return;
  song = blankSong();
  currentId = null;
  measureBuffer = '';
  render();
  save();
});

document.getElementById('btn-export').addEventListener('click', () => {
  const data = JSON.stringify(song, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = (song.title || 'cheat-sheet').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  a.href = url;
  a.download = safe + '.json';
  a.click();
  URL.revokeObjectURL(url);
});

const fileImport = document.getElementById('file-import');
document.getElementById('btn-import').addEventListener('click', () => fileImport.click());
fileImport.addEventListener('change', () => {
  const file = fileImport.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const obj = JSON.parse(reader.result);
      if (!obj || !Array.isArray(obj.sections)) throw new Error('bad file');
      song = normalizeSong(obj);
      currentId = song.sections.length ? song.sections[song.sections.length - 1].id : null;
      render();
      save();
      flashStatus('Imported');
    } catch (err) {
      alert('Could not import this file: ' + err.message);
    }
  };
  reader.readAsText(file);
  fileImport.value = '';
});

/* ------------------------------------------------------------------ *
 * Persistence
 * ------------------------------------------------------------------ */
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(song)); } catch (e) { /* ignore */ }
}

function normalizeSong(obj) {
  const s = Object.assign(blankSong(), obj);
  s.sections = (obj.sections || []).map((sec) => ({
    id: sec.id || uid(),
    type: sec.type || 'custom',
    name: sec.name || 'Section',
    measures: sec.measures === '' || sec.measures == null ? '' : sec.measures,
    notes: sec.notes || '',
    notesOpen: !!sec.notes,
    rhythm: sec.rhythm
      ? {
          sub: sec.rhythm.sub || 4,
          beats: sec.rhythm.beats || 4,
          steps: Array.isArray(sec.rhythm.steps) ? sec.rhythm.steps.map(Boolean) : [],
          cursor: sec.rhythm.cursor || 0,
        }
      : null,
  }));
  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      song = normalizeSong(JSON.parse(raw));
      currentId = song.sections.length ? song.sections[song.sections.length - 1].id : null;
    }
  } catch (e) { /* ignore */ }
}

/* ------------------------------------------------------------------ *
 * Boot
 * ------------------------------------------------------------------ */
load();
render();
