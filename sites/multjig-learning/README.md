# MultJig

A step-by-step guide for stacked (long) multiplication, for upper-elementary students.

A woodworking jig holds the work in the right shape while *you* make the cut. MultJig does the same for the standard
multiplication algorithm. It lays out the problem in stacked form on a faint place-value grid, highlights the digits
in play, and explains the next move. The student does every bit of the math, one tiny step at a time:

- one single-digit × single-digit multiplication,
- one simple addition (a carry, or one more digit added to a running column total), or
- writing one digit into the right box (ones digit, carry, or placeholder zero).

Each answer is checked before moving on. Wrong answers are flagged for a redo, with a hint after the second try.
The tool never fills in work or reveals an answer.

Both numbers can be 0–9999 (1 to 4 digits).

## Run

Open `index.html` in a browser. There are no dependencies and no build step.

## Structure

```
index.html          Page shell
css/style.css       Styles
js/jig.js           Core: turns A × B into a list of small checkable steps (no DOM)
js/app.js           UI: grid, coach panel, answer checking, work log
tests/core.test.js  Plays ~90,000 problems step by step and checks the results
```

## Test

```sh
node tests/core.test.js
```

The test checks that following the steps always produces A × B, that every multiplication is single digit by single
digit, that every addition adds a single digit, and that no grid cell is written twice.

## Teaching conventions

- Multiplication carries go in small boxes above the top number and are cleared at the start of each new row.
- Rows after the first start with placeholder zeros.
- On the last top digit, the whole product is written (no carry).
- When adding the rows, carries go above the first row, and zeros in a column are skipped
  ("adding zero doesn't change anything").
- Memory trick for each multiplication step: **M**any **A**nts **W**ear **C**apes (Multiply, Add, Write, Carry).
