// MultJig UI: renders the stacked problem, the coach panel and the work log,
// and checks each answer the student types against the current step.
(() => {
  'use strict';

  const { PLACES, buildSteps, digitsOf } = window.MultJigCore;
  const PLACE_LABELS = ['1s', '10s', '100s', '1,000s', '10,000s', '100,000s', '1M', '10M'];

  const CYCLES = {
    multiply: [['multiply', 'Multiply'], ['addCarry', 'Add carry'], ['writeOnes', 'Write'], ['carry', 'Carry']],
    add: [['addColumn', 'Add down'], ['writeOnes', 'Write'], ['carry', 'Carry']],
  };
  // Set to false to turn off the confetti pop when a problem is finished.
  const CONFETTI_ENABLED = true;
  // Set to true to show the progress bar and step count (like "Step 2 of 13") under the problem.
  const SHOW_PROGRESS = false;

  const PRAISE = ['Correct!', 'Nice!', 'You got it!', 'Great job!', 'Yes!', 'Exactly right!', 'Perfect!'];

  const $ = (sel) => document.querySelector(sel);
  const grid = $('#grid'), coach = $('#coach'), logEl = $('#log');
  const form = $('#problem-form'), inA = $('#in-a'), inB = $('#in-b'), setupMsg = $('#setup-msg');

  const state = { A: '', B: '', steps: [], idx: 0, cells: {}, attempts: 0, log: [], praise: '' };
  const cur = () => state.steps[state.idx];

  // ---------- Problem setup ----------

  function readNumber(input, name) {
    const v = input.value.trim();
    if (!/^\d{1,4}$/.test(v)) return { error: `${name}: please type a whole number with 1 to 4 digits (0 to 9999).` };
    return { value: String(Number(v)) }; // drop leading zeros
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const a = readNumber(inA, 'Top number'), b = readNumber(inB, 'Bottom number');
    if (a.error || b.error) {
      setupMsg.className = 'setup-msg bad';
      setupMsg.textContent = a.error || b.error;
      (a.error ? inA : inB).focus();
      return;
    }
    start(a.value, b.value);
  });

  $('#random-btn').addEventListener('click', () => {
    const lenB = 1 + Math.floor(Math.random() * 3);
    const lenA = lenB + Math.floor(Math.random() * (5 - lenB));
    const rand = (len) => String(Math.floor(10 ** (len - 1) + Math.random() * 9 * 10 ** (len - 1)));
    inA.value = rand(lenA);
    inB.value = rand(lenB);
    form.requestSubmit();
  });

  for (const input of [inA, inB]) {
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 4); });
  }

  setupMsg.addEventListener('click', (e) => {
    if (e.target.id === 'swap-btn') {
      [inA.value, inB.value] = [state.B, state.A];
      start(state.B, state.A);
    }
  });

  function start(A, B) {
    Object.assign(state, { A, B, steps: buildSteps(A, B), idx: 0, cells: {}, attempts: 0, log: [], praise: '' });
    clearPrint();
    inA.value = A;
    inB.value = B;
    if (B.length > A.length) {
      setupMsg.className = 'setup-msg tip';
      setupMsg.innerHTML = 'Tip: putting the number with <b>more digits on top</b> means fewer rows to do. ' +
        '<button type="button" id="swap-btn" class="btn small">Swap them</button>';
    } else {
      setupMsg.className = 'setup-msg';
      setupMsg.textContent = '';
    }
    $('#workspace').hidden = false;
    enterStep();
    render();
    $('#workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- Step flow ----------

  function enterStep() {
    const s = cur();
    if (!s || !s.banner) return;
    if (s.banner.clear) {
      for (const k of Object.keys(state.cells)) if (k.startsWith(s.banner.clear + ':')) delete state.cells[k];
    }
    state.log.push({ head: true, text: s.banner.title });
  }

  function submit(raw, input) {
    const s = cur();
    if (!s) return;
    const val = raw.trim();
    if (!/^\d+$/.test(val)) {
      setFeedback('Type a number, then press Enter.', 'info');
      input.focus();
      return;
    }
    if (Number(val) === s.answer) {
      if (s.kind === 'cell') state.cells[`${s.target.row}:${s.target.col}`] = s.answer;
      state.log.push({ text: s.log });
      state.idx++;
      state.attempts = 0;
      state.praise = PRAISE[Math.floor(Math.random() * PRAISE.length)];
      enterStep();
      render();
      if (state.idx === state.steps.length) popConfetti($('.board'));
      return;
    }
    state.attempts++;
    input.classList.remove('wrong');
    void input.offsetWidth; // restart the shake animation
    input.classList.add('wrong');
    input.select();
    // For "write a digit of the number you just found" steps, point at the digit after one miss.
    const target = s.scratch && coach.querySelector(`.scratch .digit[data-place="${s.scratch.digit}"]`);
    if (target) target.classList.add('hl-go');
    setFeedback(
      target && state.attempts === 1 ? 'Not quite. Look at the highlighted digit, then try again.'
        : state.attempts === 1 ? 'Not quite. Check your work and try again.' : 'Still not it. Here\'s a hint:',
      'bad',
      state.attempts >= 2 ? s.hint : ''
    );
    // Second miss on a times fact: bring out the times table so they can look it up themselves.
    if (s.cycle === 'multiply' && state.attempts >= 2) showTimesTable(s);
  }

  // Adds the times table to the bottom of the coach panel (once) and retires the "show" link.
  function showTimesTable(s) {
    coach.querySelector('#tt-link')?.remove();
    if (!coach.querySelector('.times-table')) coach.insertAdjacentHTML('beforeend', renderTimesTable(s.ops));
  }

  // ---------- Confetti ----------

  // A short burst of confetti over the problem box. Skipped when CONFETTI_ENABLED is false
  // or when the device asks for reduced motion.
  function popConfetti(box) {
    if (!CONFETTI_ENABLED || !box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    box.querySelector('.confetti')?.remove();

    const canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    canvas.setAttribute('aria-hidden', 'true');
    box.appendChild(canvas);
    const w = box.clientWidth, h = box.clientHeight, dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const colors = ['#2563eb', '#ea580c', '#9333ea', '#0d9488', '#16a34a', '#f59e0b', '#ec4899'];
    const pieces = Array.from({ length: 140 }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.7; // mostly upward
      const speed = 9 + Math.random() * 12;
      return {
        x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.8,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: 5 + Math.random() * 6, rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.4,
        color: colors[Math.floor(Math.random() * colors.length)], round: Math.random() < 0.3,
      };
    });

    const DURATION = 2200, FADE = 600;
    const start = performance.now();
    let last = start;
    function frame(now) {
      const t = now - start, k = Math.min(3, (now - last) / 16.67); // k: frames elapsed at 60fps
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = t > DURATION - FADE ? Math.max(0, (DURATION - t) / FADE) : 1;
      for (const p of pieces) {
        p.vy += 0.15 * k; // light gravity and strong air drag make paper float
        p.vx *= 0.955 ** k;
        p.vy *= 0.955 ** k;
        p.x += p.vx * k;
        p.y += p.vy * k;
        p.rot += p.vr * k;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const flutter = Math.abs(Math.cos(p.rot * 2)) * 0.8 + 0.2; // paper flipping in the air
          ctx.fillRect(-p.size / 2, (-p.size * 0.3) * flutter, p.size, p.size * 0.6 * flutter);
        }
        ctx.restore();
      }
      if (t < DURATION) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
    // Backstop: animation frames pause in background tabs, so make sure the canvas goes away.
    setTimeout(() => canvas.remove(), DURATION + 1000);
  }

  // ---------- Times table helper ----------

  function renderTimesTable([x, y]) {
    let cells = '<div class="tt-cell tt-corner" aria-hidden="true">×</div>';
    for (let c = 0; c <= 9; c++) {
      cells += `<button type="button" class="tt-cell tt-head" data-axis="col" data-n="${c}" aria-pressed="false" ` +
        `aria-label="Column ${c}">${c}</button>`;
    }
    for (let r = 0; r <= 9; r++) {
      cells += `<button type="button" class="tt-cell tt-head" data-axis="row" data-n="${r}" aria-pressed="false" ` +
        `aria-label="Row ${r}">${r}</button>`;
      for (let c = 0; c <= 9; c++) {
        cells += `<div class="tt-cell tt-body${c % 2 ? ' band' : ''}" data-r="${r}" data-c="${c}">${r * c}</div>`;
      }
    }
    return `<section class="times-table" aria-label="Times table helper">
      <h3>Times table helper</h3>
      <p>Tap ${chip(x, 'b')} in the top row and ${chip(y, 'a')} down the side.
        The number where the two stripes meet is the answer.</p>
      <div class="tt-grid">${cells}</div>
    </section>`;
  }

  function chip(v, cls) { return `<span class="chip chip-${cls}">${v}</span>`; }

  coach.addEventListener('click', (e) => {
    const head = e.target.closest('.tt-head');
    if (!head) return;
    const table = head.closest('.tt-grid'), axis = head.dataset.axis;
    // Radio-button behavior: one selected header per axis.
    table.querySelectorAll(`.tt-head[data-axis="${axis}"]`).forEach((h) => {
      h.setAttribute('aria-pressed', String(h === head));
    });
    const sel = (ax) => table.querySelector(`.tt-head[data-axis="${ax}"][aria-pressed="true"]`)?.dataset.n;
    const r = sel('row'), c = sel('col');
    table.querySelectorAll('.tt-body').forEach((cell) => {
      const inRow = cell.dataset.r === r, inCol = cell.dataset.c === c;
      cell.classList.toggle('tt-row', inRow);
      cell.classList.toggle('tt-col', inCol);
      cell.classList.toggle('tt-hit', inRow && inCol);
    });
    // With a mouse, hand focus back to the answer box; on touch screens this would pop up the keyboard.
    if (matchMedia('(pointer: fine)').matches) coach.querySelector('.calc-input')?.focus({ preventScroll: true });
  });

  function setFeedback(text, kind, hint = '') {
    const fb = $('#feedback'), hn = $('#hint');
    if (fb) { fb.textContent = text; fb.className = `feedback ${kind}`; }
    if (hn) { hn.textContent = hint; hn.hidden = !hint; }
  }

  // ---------- Rendering ----------

  function render() {
    renderGrid();
    renderCoach();
    renderLog();
    const total = state.steps.length;
    $('#bar-fill').style.width = `${total ? (state.idx / total) * 100 : 0}%`;
    $('#progress-text').textContent = state.idx >= total ? 'All done!' : `Step ${state.idx + 1} of ${total}`;
    const input = document.querySelector('.active-input');
    if (input) input.focus({ preventScroll: true });
  }

  function gridRows() {
    const rows = [{ id: 'head', type: 'head' }, { id: 'mc', type: 'carry' },
      { id: 'a', type: 'num' }, { id: 'b', type: 'num', sign: '×' }, { type: 'rule' }];
    const n = state.B.length;
    if (n === 1) {
      rows.push({ id: 'p0', type: 'num', answer: true });
    } else {
      rows.push({ id: 'ac', type: 'carry' });
      for (let j = 0; j < n; j++) rows.push({ id: 'p' + j, type: 'num', sign: j === n - 1 ? '+' : '' });
      rows.push({ type: 'rule' }, { id: 'ans', type: 'num', answer: true });
    }
    return rows;
  }

  function renderGrid() {
    const s = cur();
    const a = digitsOf(state.A), b = digitsOf(state.B);
    const W = state.A.length + state.B.length + 1; // +1 for the sign column on the left
    grid.style.setProperty('--cols', W);
    const hl = new Map((s ? s.hl : []).map((h) => [`${h.row}:${h.col}`, h.cls]));

    let html = '';
    for (const r of gridRows()) {
      if (r.type === 'rule') { html += '<div class="rule"></div>'; continue; }
      for (let g = 1; g <= W; g++) {
        const c = W - g; // place value of this column
        if (g === 1) { html += `<div class="cell cell-${r.type} gutter">${r.sign || ''}</div>`; continue; }
        const cls = ['cell', `cell-${r.type}`];
        if (c % 2 === 1) cls.push('band');
        if (s && s.focusCol === c && r.type !== 'head') cls.push('col-focus');
        if (s && s.activeRow === r.id) cls.push('row-active');
        if (r.answer) cls.push('answer-row');

        let content = '', title = '';
        if (r.type === 'head') {
          content = PLACE_LABELS[c];
          title = ` title="${PLACES[c]}"`;
        } else {
          const v = r.id === 'a' ? a[c] : r.id === 'b' ? b[c] : state.cells[`${r.id}:${c}`];
          const isTarget = s && s.kind === 'cell' && s.target.row === r.id && s.target.col === c;
          if (isTarget) {
            const where = r.type === 'carry' ? 'carry box' : `${PLACES[c]} column`;
            content = `<input class="cell-input active-input" type="text" inputmode="numeric" ` +
              `autocomplete="off" aria-label="Type one digit for the ${where}">`;
          } else if (v !== undefined) {
            content = `<span class="digit ${hl.get(`${r.id}:${c}`) || ''}">${v}</span>`;
          }
        }
        html += `<div class="${cls.join(' ')}"${title}>${content}</div>`;
      }
    }
    grid.innerHTML = html;
    grid.classList.toggle('dimming', !!s); // dim digits the current step isn't using

    const input = grid.querySelector('.active-input');
    if (input) {
      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '').slice(-1);
        if (input.value) submit(input.value, input);
      });
    }
  }

  function renderCycle(s) {
    if (s.cycle === 'placeholder') {
      return '<div class="cycle"><span class="cycle-step on">Placeholder zero</span></div>';
    }
    const steps = CYCLES[s.phase];
    const label = s.phase === 'multiply' ? 'Many Ants Wear Capes' : 'Add, Write, Carry';
    return `<div class="cycle" aria-label="${label}">` + steps.map(([id, name], n) =>
      `<span class="cycle-step${id === s.cycle ? ' on' : ''}"><b>${n + 1}</b> ${name}</span>`
    ).join('<span class="cycle-arrow" aria-hidden="true">›</span>') + '</div>';
  }

  // The number the student just worked out (e.g. 6 × 7 = 42), on its own little place-value grid.
  function renderScratch({ caption, value, digit }) {
    const tens = value >= 10 ? Math.floor(value / 10) : '';
    const ones = value % 10;
    const cell = (place, v, band) => {
      const used = digit === 'tens' && place === 'ones' ? ' used' : '';
      return `<div class="cell cell-num${band ? ' band' : ''}">` +
        (v === '' ? '' : `<span class="digit${used}" data-place="${place}">${v}</span>`) + '</div>';
    };
    return `<div class="scratch" aria-label="${caption} ${value}">
      <span class="scratch-caption">${caption}</span>
      <div class="scratch-grid">
        <div class="cell cell-head band">10s</div><div class="cell cell-head">1s</div>
        ${cell('tens', tens, true)}${cell('ones', ones, false)}
      </div>
    </div>`;
  }

  function renderCoach() {
    const s = cur();
    if (!s) { renderDone(); return; }

    let html = renderCycle(s);
    if (s.banner) {
      html += `<div class="banner"><h3>${s.banner.title}</h3><p>${s.banner.html}</p></div>`;
    }
    html += `<h2 class="step-title">${s.title}</h2><p class="step-text">${s.html}</p>`;
    if (s.scratch) html += renderScratch(s.scratch);
    if (s.kind === 'calc') {
      html += `<div class="equation">${s.expr[0]}<span class="op">${s.expr[1]}</span>${s.expr[2]}` +
        `<span class="op">=</span><input class="calc-input active-input" type="text" inputmode="numeric" ` +
        `maxlength="2" autocomplete="off" aria-label="Your answer"></div>` +
        '<div class="check-row"><button type="button" id="check-btn" class="btn primary">Check</button>' +
        (s.cycle === 'multiply'
          ? '<button type="button" id="tt-link" class="link-btn">Need help? Show the times table</button>'
          : '') +
        '</div>';
    } else {
      html += '<p class="cell-prompt">Type one digit in the <span class="chip chip-target">glowing box</span> on the problem.</p>';
    }
    html += `<p id="feedback" class="feedback good">${state.praise ? '✓ ' + state.praise : ''}</p>` +
      '<p id="hint" class="hint" hidden></p>' +
      '<div class="coach-actions"><button type="button" id="restart-btn" class="btn small ghost">Start this problem over</button></div>';
    coach.innerHTML = html;

    const input = coach.querySelector('.calc-input');
    if (input) {
      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '').slice(0, 2);
        // Editing clears the "wrong" flag; a wrong answer is only flagged when they press Check or Enter.
        input.classList.remove('wrong');
        const fb = $('#feedback');
        if (fb && fb.classList.contains('bad')) { fb.textContent = ''; fb.className = 'feedback'; }
        // A correct answer is accepted as soon as it's typed.
        if (input.value !== '' && Number(input.value) === s.answer) submit(input.value, input);
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(input.value, input); });
      $('#check-btn').addEventListener('click', () => submit(input.value, input));
      $('#tt-link')?.addEventListener('click', () => {
        showTimesTable(s);
        coach.querySelector('.times-table').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
      });
    }
    $('#restart-btn').addEventListener('click', () => {
      if (confirm('Start this problem over from the beginning?')) start(state.A, state.B);
    });
  }

  function renderDone() {
    const row = state.B.length > 1 ? 'ans' : 'p0';
    let digits = '';
    for (let c = state.A.length + state.B.length; c >= 0; c--) {
      const v = state.cells[`${row}:${c}`];
      if (v !== undefined) digits += v;
    }
    const value = Number(digits);
    const zeroNote = digits.length > 1 && digits[0] === '0'
      ? `<p class="step-text">The zeros at the front don't count, so <b>${digits}</b> is just <b>${value.toLocaleString()}</b>.</p>`
      : '';
    coach.innerHTML = `
      <div class="done">
        <div class="trophy" aria-hidden="true">🎉</div>
        <h2 class="step-title">You solved it!</h2>
        <p class="final">${Number(state.A).toLocaleString()} × ${Number(state.B).toLocaleString()} = <b>${value.toLocaleString()}</b></p>
        ${zeroNote}
        <p class="step-text">You did every step yourself: ${state.steps.length} of them!</p>
        <div class="coach-actions">
          <button type="button" id="again-btn" class="btn primary">Try another problem</button>
          <button type="button" id="surprise-btn" class="btn">Surprise me</button>
        </div>
        <div class="coach-actions">
          <button type="button" id="print-btn" class="btn">🖨️ Print or save as PDF</button>
        </div>
      </div>`;
    $('#again-btn').addEventListener('click', () => {
      inA.value = ''; inB.value = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      inA.focus({ preventScroll: true });
    });
    $('#surprise-btn').addEventListener('click', () => $('#random-btn').click());
    preparePrint();
    $('#print-btn').addEventListener('click', printWork);
  }

  // Fills in the print-only header and the page footer for the finished problem, so printing
  // (from the button or the browser's own Print) gives a tidy worksheet.
  function preparePrint() {
    const problem = `${Number(state.A).toLocaleString()} × ${Number(state.B).toLocaleString()}`;
    $('#print-header').innerHTML = `
      <div>
        <div class="ph-brand">MultJig · showing my work</div>
        <h1>${problem} = ${(Number(state.A) * Number(state.B)).toLocaleString()}</h1>
      </div>
      <div class="ph-lines">
        <span>Name: <span class="ph-blank"></span></span>
        <span>Date: ${new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span>
      </div>`;
    // "347 × 26 · Page 1 of 2" in the bottom-right corner of every printed page.
    let style = $('#page-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'page-style';
      document.head.appendChild(style);
    }
    style.textContent = `@page { @bottom-right { content: "${problem}  ·  Page " counter(page) " of " counter(pages); ` +
      'font: 9pt system-ui, sans-serif; color: #6b7280; vertical-align: top; } }';
  }

  function clearPrint() {
    $('#print-header').innerHTML = '';
    $('#page-style')?.remove();
  }

  // The browser's print dialog offers "Save as PDF"; the document title becomes the suggested file name.
  function printWork() {
    const title = document.title;
    document.title = `MultJig ${state.A} x ${state.B}`;
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  }

  function renderLog() {
    logEl.innerHTML = state.log.map((e) =>
      e.head ? `<li class="log-head">${e.text}</li>` : `<li><span class="tick" aria-hidden="true">✓</span> ${e.text}</li>`
    ).join('');
    logEl.scrollTop = logEl.scrollHeight;
  }

  $('.progress').hidden = !SHOW_PROGRESS;
  inA.focus();
})();
