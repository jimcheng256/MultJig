// Run with: node tests/core.test.js
// Plays every step of many problems as a "perfect student" and checks that
//  - the answer row ends up equal to A × B,
//  - every multiplication is single digit × single digit,
//  - every addition adds a single digit to a running total,
//  - no grid cell (other than multiplication carries, which are cleared per row) is written twice.
'use strict';
require('../js/jig.js');
const { buildSteps } = globalThis.MultJigCore;

let checked = 0;
function check(A, B) {
  const steps = buildSteps(A, B);
  const cells = {};
  const fail = (msg) => { throw new Error(`${A} × ${B}: ${msg}`); };

  for (const s of steps) {
    if (s.banner && s.banner.clear) {
      for (const k of Object.keys(cells)) if (k.startsWith(s.banner.clear + ':')) delete cells[k];
    }
    if (s.kind === 'calc') {
      const [x, y] = s.ops;
      if (s.op === '×' && (x > 9 || y > 9)) fail(`multi-digit multiply ${x} × ${y}`);
      if (s.op === '+' && y > 9) fail(`adding a multi-digit number ${x} + ${y}`);
      const expect = s.op === '×' ? x * y : x + y;
      if (expect !== s.answer) fail(`bad answer key for ${x} ${s.op} ${y}`);
    } else {
      if (s.answer < 0 || s.answer > 9) fail(`cell answer ${s.answer} is not a digit`);
      const key = `${s.target.row}:${s.target.col}`;
      if (key in cells) fail(`cell ${key} written twice`);
      cells[key] = s.answer;
    }
  }

  const row = B.length > 1 ? 'ans' : 'p0';
  const cols = Object.keys(cells).filter((k) => k.startsWith(row + ':')).map((k) => +k.split(':')[1]);
  const max = Math.max(...cols);
  let str = '';
  for (let c = max; c >= 0; c--) {
    if (!(`${row}:${c}` in cells)) fail(`gap in answer row at column ${c}`);
    str += cells[`${row}:${c}`];
  }
  if (Number(str) !== Number(A) * Number(B)) fail(`got ${str}, expected ${Number(A) * Number(B)}`);
  checked++;
}

for (let a = 0; a <= 200; a++) for (let b = 0; b <= 200; b++) check(String(a), String(b));
const edges = ['0', '9', '10', '99', '100', '999', '1000', '9999', '1001', '9090', '5005'];
for (const a of edges) for (const b of edges) check(a, b);
for (let n = 0; n < 50000; n++) {
  check(String(Math.floor(Math.random() * 10000)), String(Math.floor(Math.random() * 10000)));
}
console.log(`OK: ${checked} problems verified`);
