// MultJig core: turns a multiplication problem into a list of tiny, checkable steps.
// No DOM access here, so it can be tested with plain Node (see tests/core.test.js).
//
// Grid rows (ids used by both the steps and the UI):
//   'mc'  carries for the multiplication, written above the top number
//   'a'   top number (multiplicand)       'b'  bottom number (multiplier)
//   'ac'  carries for the final addition, written above the first partial row
//   'p0'..'p3'  partial products (one per digit of the bottom number)
//   'ans' final answer (only when the bottom number has 2+ digits; otherwise p0 is the answer)
// Columns are place values: 0 = ones, 1 = tens, 2 = hundreds, ...

(function (root) {
  'use strict';

  const PLACES = [
    'ones', 'tens', 'hundreds', 'thousands',
    'ten-thousands', 'hundred-thousands', 'millions', 'ten-millions',
  ];

  const chip = (v, cls) => `<span class="chip chip-${cls}">${v}</span>`;
  const digitsOf = (s) => s.split('').reverse().map(Number);

  function multHint(x, y) {
    if (x === 0 || y === 0) return 'Anything times 0 is 0.';
    if (x === 1 || y === 1) return 'Anything times 1 stays the same number.';
    const big = Math.max(x, y), small = Math.min(x, y);
    if (small === 2) return `Times 2 means double it: ${big} + ${big}.`;
    return `Skip-count by ${big}s, ${small} times: ${big}, ${big * 2}, …`;
  }

  function addHint(x, y) {
    const big = Math.max(x, y), small = Math.min(x, y);
    return `Start at ${big} and count up ${small} more.`;
  }

  function buildSteps(A, B) {
    const a = digitsOf(A), b = digitsOf(B);
    const steps = [];
    const partial = b.map(() => ({})); // partial[j][col] = digit
    let banner = null;
    const push = (s) => {
      if (banner) { s.banner = banner; banner = null; }
      steps.push(s);
    };

    // ---------- Phase 1: one row per digit of the bottom number ----------
    let prevRowCarried = false;
    for (let j = 0; j < b.length; j++) {
      const row = 'p' + j, bj = b[j], P = PLACES[j];
      const bHl = { row: 'b', col: j, cls: 'hl-b' };

      if (j === 0) {
        banner = {
          title: b.length > 1 ? 'Row 1: the ones digit' : 'Multiply by the bottom digit',
          html: `Start with the <b>ones digit</b> of the bottom number, ${chip(bj, 'b')}. ` +
            `Multiply it by each digit of the top number, moving from right to left.`,
        };
      } else {
        banner = {
          title: `Row ${j + 1}: the ${P} digit`,
          html: `Row ${j} is finished! Now use the <b>${P} digit</b> of the bottom number, ${chip(bj, 'b')}.` +
            (prevRowCarried ? ' The old carries have been cleared away so they don\'t mix with the new ones.' : ''),
          clear: 'mc',
        };
      }

      // Placeholder zeros
      for (let z = 0; z < j; z++) {
        push({
          phase: 'multiply', cycle: 'placeholder', kind: 'cell', activeRow: row,
          target: { row, col: z }, answer: 0,
          title: 'Placeholder zero',
          html: z === 0
            ? `Because ${chip(bj, 'b')} is in the <b>${P}</b> place, this row's answer starts in the ${P} column. ` +
              `Every empty column to its right gets a <b>placeholder zero</b>. Type it in the glowing box.`
            : `One more placeholder zero, this time in the <b>${PLACES[z]}</b> column.`,
          hl: [bHl],
          log: `Placeholder 0 in the ${PLACES[z]} column`,
          hint: 'A placeholder is always a zero. It holds the spot so the digits line up.',
        });
        partial[j][z] = 0;
      }

      let carry = 0, rowCarried = false;
      for (let i = 0; i < a.length; i++) {
        const ai = a[i], col = i + j, last = i === a.length - 1;
        const aHl = { row: 'a', col: i, cls: 'hl-a' };
        const soft = [{ row: 'b', col: j, cls: 'hl-b-soft' }, { row: 'a', col: i, cls: 'hl-a-soft' }];
        const p = bj * ai;

        push({
          phase: 'multiply', cycle: 'multiply', kind: 'calc', activeRow: row,
          title: 'Multiply',
          html: `Multiply the bottom digit ${chip(bj, 'b')} by the top digit ${chip(ai, 'a')}.`,
          expr: [chip(bj, 'b'), '×', chip(ai, 'a')], ops: [bj, ai], op: '×',
          answer: p, hl: [bHl, aHl],
          log: `${bj} × ${ai} = ${p}`,
          hint: multHint(bj, ai),
        });

        let s = p;
        if (carry > 0) {
          s = p + carry;
          push({
            phase: 'multiply', cycle: 'addCarry', kind: 'calc', activeRow: row,
            title: 'Add the carry',
            html: `There's a carried ${chip(carry, 'c')} waiting above ${chip(ai, 'a')}. ` +
              `Add it to your answer, <b>${p}</b>.`,
            expr: [`<b>${p}</b>`, '+', chip(carry, 'c')], ops: [p, carry], op: '+',
            answer: s, hl: [...soft, { row: 'mc', col: i, cls: 'hl-c' }],
            log: `${p} + ${carry} = ${s}`,
            hint: addHint(p, carry),
          });
        }

        const ones = s % 10, tens = Math.floor(s / 10);
        // Shown in the coach panel so the student can see the number they're writing from.
        const caption = carry > 0 ? `${p} + ${carry} =` : `${bj} × ${ai} =`;
        const scratch = (digit) => ({ caption, value: s, digit });
        let html, title = 'Write the ones digit';
        if (s < 10) {
          title = 'Write it down';
          html = `<b>${s}</b> is just one digit. Write it in the glowing box, in the <b>${PLACES[col]}</b> column.` +
            (last ? '' : ' Nothing to carry this time!');
        } else if (!last) {
          html = `<b>${s}</b> has two digits. Write its <b>ones digit</b> (the right-hand one) ` +
            `in the glowing box, in the <b>${PLACES[col]}</b> column.`;
        } else {
          html = `That was the last top digit, so there's nowhere left to carry: the whole <b>${s}</b> goes in this row. ` +
            `Start with its <b>ones digit</b> in the glowing box.`;
        }
        push({
          phase: 'multiply', cycle: 'writeOnes', kind: 'cell', activeRow: row,
          target: { row, col }, answer: ones, title, html, hl: soft, scratch: scratch('ones'),
          log: `Wrote ${ones} in the ${PLACES[col]} column`,
          hint: s < 10 ? `Write the number you just found: ${s}.` : `The ones digit is the right-hand digit of ${s}.`,
        });
        partial[j][col] = ones;

        if (s >= 10 && !last) {
          push({
            phase: 'multiply', cycle: 'carry', kind: 'cell', activeRow: row,
            target: { row: 'mc', col: i + 1 }, answer: tens, scratch: scratch('tens'),
            title: 'Carry the tens digit',
            html: `Now <b>carry</b> the tens digit of <b>${s}</b>. Write it in the small box ` +
              `above the next top digit, ${chip(a[i + 1], 'a')}.`,
            hl: [{ row: 'a', col: i + 1, cls: 'hl-a-soft' }],
            log: `Carried ${tens} over the ${a[i + 1]}`,
            hint: `The tens digit is the left-hand digit of ${s}.`,
          });
          carry = tens;
          rowCarried = true;
        } else if (s >= 10) {
          push({
            phase: 'multiply', cycle: 'writeOnes', kind: 'cell', activeRow: row,
            target: { row, col: col + 1 }, answer: tens, scratch: scratch('tens'),
            title: 'Write the tens digit in front',
            html: `Now write the <b>tens digit</b> of <b>${s}</b> in front, in the <b>${PLACES[col + 1]}</b> column.`,
            hl: soft,
            log: `Wrote ${tens} in the ${PLACES[col + 1]} column`,
            hint: `The tens digit is the left-hand digit of ${s}.`,
          });
          partial[j][col + 1] = tens;
          carry = 0;
        } else {
          carry = 0;
        }
      }
      prevRowCarried = rowCarried;
    }

    // ---------- Phase 2: add the partial rows (only if 2+ rows) ----------
    if (b.length > 1) {
      banner = {
        title: 'Time to add!',
        html: 'Every row is finished. Now add the rows together, <b>one column at a time</b>, ' +
          'starting with the ones column on the right.',
        clear: 'mc',
      };
      let maxCol = 0;
      partial.forEach((r) => Object.keys(r).forEach((k) => { maxCol = Math.max(maxCol, +k); }));

      let carry = 0;
      for (let k = 0; k <= maxCol; k++) {
        const P = PLACES[k], last = k === maxCol;
        const terms = [];
        let skippedZero = false;
        if (carry > 0) terms.push({ row: 'ac', col: k, val: carry, cls: 'c' });
        partial.forEach((r, j) => {
          if (!(k in r)) return;
          if (r[k] === 0) skippedZero = true;
          else terms.push({ row: 'p' + j, col: k, val: r[k], cls: 'p' });
        });
        const hlOf = (t, strong) => ({ row: t.row, col: t.col, cls: (t.cls === 'c' ? 'hl-c' : 'hl-p') + (strong ? '' : '-soft') });
        const base = { phase: 'add', focusCol: k };
        const zeroNote = skippedZero ? ' (Skip the zeros: adding zero doesn\'t change anything.)' : '';

        let sum;
        if (terms.length === 0) {
          sum = 0;
          push({
            ...base, cycle: 'addColumn', kind: 'cell', target: { row: 'ans', col: k }, answer: 0,
            title: `Add the ${P} column`,
            html: `Every digit in the <b>${P}</b> column is a zero. What do they add up to? Write it in the answer row.`,
            hl: [], log: `${P} column: all zeros, wrote 0`,
            hint: 'Zero plus zero plus zero… is still zero.',
          });
          continue;
        }
        if (terms.length === 1) {
          sum = terms[0].val;
          push({
            ...base, cycle: 'addColumn', kind: 'cell', target: { row: 'ans', col: k }, answer: sum,
            title: `Add the ${P} column`,
            html: `The only number to add in the <b>${P}</b> column is ${chip(sum, terms[0].cls)}.${zeroNote} ` +
              `Bring it straight down: write it in the answer row.`,
            hl: [hlOf(terms[0], true)], log: `${P} column: brought down ${sum}`,
            hint: `Just copy the ${sum} down into the answer row.`,
          });
          carry = 0;
          continue;
        }

        let run = terms[0].val;
        for (let t = 1; t < terms.length; t++) {
          const nx = terms[t].val;
          const hl = terms.map((x, n) => hlOf(x, n === t || (t === 1 && n === 0)));
          push({
            ...base, cycle: 'addColumn', kind: 'calc',
            title: t === 1 ? `Add the ${P} column` : 'Keep adding',
            html: t === 1
              ? `Add up the <b>${P}</b> column from top to bottom, one number at a time.${zeroNote} ` +
                `Start with ${chip(run, terms[0].cls)} + ${chip(nx, terms[t].cls)}.`
              : `Add the next number, ${chip(nx, terms[t].cls)}, to your total so far, <b>${run}</b>.`,
            expr: [t === 1 ? chip(run, terms[0].cls) : `<b>${run}</b>`, '+', chip(nx, terms[t].cls)],
            ops: [run, nx], op: '+', answer: run + nx, hl,
            log: `${run} + ${nx} = ${run + nx}`,
            hint: addHint(run, nx),
          });
          run += nx;
        }
        sum = run;
        const ones = sum % 10, tens = Math.floor(sum / 10);
        const done = terms.map((x) => hlOf(x, false));

        let html, title = 'Write the ones digit';
        if (sum < 10) {
          title = 'Write it down';
          html = `The ${P} column adds up to <b>${sum}</b>, just one digit. Write it in the answer row.` +
            (last ? '' : ' Nothing to carry!');
        } else if (!last) {
          html = `The ${P} column adds up to <b>${sum}</b>. Write its <b>ones digit</b> in the answer row.`;
        } else {
          html = `The ${P} column adds up to <b>${sum}</b>. It's the last column, so the whole number goes in the answer. ` +
            `Start with its <b>ones digit</b>.`;
        }
        push({
          ...base, cycle: 'writeOnes', kind: 'cell', target: { row: 'ans', col: k }, answer: ones,
          title, html, hl: done,
          log: `Wrote ${ones} in the ${P} column`,
          hint: sum < 10 ? `Write the total you just found: ${sum}.` : `The ones digit is the right-hand digit of ${sum}.`,
        });

        if (sum >= 10 && !last) {
          push({
            ...base, cycle: 'carry', kind: 'cell', target: { row: 'ac', col: k + 1 }, answer: tens,
            title: 'Carry the tens digit',
            html: `Now <b>carry</b> the tens digit of <b>${sum}</b> to the top of the next column, ` +
              `the <b>${PLACES[k + 1]}</b> column.`,
            hl: done, log: `Carried ${tens} to the ${PLACES[k + 1]} column`,
            hint: `The tens digit is the left-hand digit of ${sum}.`,
          });
          carry = tens;
        } else if (sum >= 10) {
          push({
            ...base, cycle: 'writeOnes', kind: 'cell', target: { row: 'ans', col: k + 1 }, answer: tens,
            title: 'Write the tens digit in front',
            html: `Now write the <b>tens digit</b> of <b>${sum}</b> in front, in the <b>${PLACES[k + 1]}</b> column.`,
            hl: done, log: `Wrote ${tens} in the ${PLACES[k + 1]} column`,
            hint: `The tens digit is the left-hand digit of ${sum}.`,
          });
          carry = 0;
        } else {
          carry = 0;
        }
      }
    }

    return steps;
  }

  root.MultJigCore = { PLACES, buildSteps, digitsOf };
})(typeof window !== 'undefined' ? window : globalThis);
