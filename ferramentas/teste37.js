// Test 37 = test 36 (confirmed in the ECU by the logs of 27-29/11: VE fit rms 0.28-0.36 against 0.37-0.60 for test 35;
// base = the test 36 msq itself, no newer CurrentTune.msq on this PC).
//
// Only VE, low rpm: steady state, CLT >= 60, EGO included (veanalyze.js against test 36, 20 logs, 126 min).
// Half of the measured excess, rounded to the rich side, max step 4 %. Only cells with n >= 100 and at least 4 % rich.
// Column 801 was left alone until now because the cold pull-aways ran lean there; with taeColdA 4.0 (test 36) they are
// gone (1 episode of 0.3 s against 3 of 1.5-3 s), and both stalls of this batch happened returning to idle with the
// mixture rich (lambda 0.86-0.97) at 30-40 kPa x 700-900 rpm.
// Left out on purpose: 70/75 x 801, 80 x 1101, 85 x 2601/3101, 80 x 3101 (n < 100), 20-30 x 2601 (overrun/pops).
// Usage: node teste37.js teste36.msq out.msq
const fs = require('fs');
const [base, out] = process.argv.slice(2);
let text = fs.readFileSync(base, 'latin1');

function block(name) {
  const hits = text.split(`name="${name}"`).length - 1;
  if (hits !== 1) throw new Error(`${name}: ${hits} entries`);
  const start = text.indexOf(`name="${name}"`);
  const open = text.indexOf('>', start) + 1;
  return { open, close: text.indexOf('</constant>', open) };
}
const read = (name) => { const { open, close } = block(name); return text.slice(open, close).trim().split(/\s+/).map(Number); };
function write(name, values, fmt = (v) => v.toFixed(1)) {
  const { open, close } = block(name);
  let i = 0;
  const body = text.slice(open, close).replace(/-?\d+(\.\d+)?/g, () => fmt(values[i++]));
  if (i !== values.length) throw new Error(`${name}: ${i} numbers, expected ${values.length}`);
  text = text.slice(0, open) + body + text.slice(close);
}

// ---- base must be test 36
if (read('taeColdA')[0] !== 4 || read('no_skip_pulses')[0] !== 3 || read('ego_startdelay')[0] !== 30) throw new Error('base is not test 36');

const ve = read('veTable1'), d1 = read('veTable1dozen'), d2 = read('veTable2dozen');
const check = (label) => { for (let i = 0; i < 256; i++) if ((i < 144 ? d1[i] : d2[i - 144]) !== ve[i]) throw new Error(`${label}: alias differs at ${i}`); };
check('base');
const MAP = [20, 30, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 100, 150, 200];
const RPM = [501, 801, 1101, 1401, 2001, 2601, 3101, 3700, 4300, 4900, 5400, 6000, 6500, 7000, 7200, 7500];
const cells = [
  // [kPa, rpm, test 36 value, new]  measured % (n); - = rich
  [30, 801, 74, 72],    // -5.4 (n=796)
  [40, 801, 75, 72],    // -9.1 (n=137)
  [45, 801, 69, 67],    // -8.1 (n=138)
  [50, 801, 67, 65],    // -8.4 (n=134)
  [55, 801, 66, 64],    // -8.0 (n=110)
  [60, 801, 66, 64],    // -9.6 (n=158), capped at 4 %
  [65, 801, 75, 72],    // -10.3 (n=139), capped at 4 %
  [40, 1101, 67, 66],   // -5.8 (n=1040)
  [45, 1101, 64, 63],   // -4.1 (n=1137)
  [50, 1101, 66, 65],   // -4.9 (n=1112)
  [60, 1101, 67, 66],   // -4.2 (n=511)
  [65, 1101, 68, 66],   // -6.9 (n=315)
  [70, 1101, 70, 68],   // -7.2 (n=271)
  [75, 1101, 75, 72],   // -8.3 (n=147)
  [65, 1401, 69, 68],   // -4.2 (n=621)
  [70, 1401, 69, 68],   // -4.8 (n=390)
  [80, 1401, 70, 69],   // -5.4 (n=284)
  [85, 1401, 70, 69],   // -4.6 (n=201)
  [30, 2001, 71, 70],   // -4.0 (n=1271)
  [85, 2001, 70, 69],   // -4.8 (n=229)
];
for (const [kpa, rpm, old, v] of cells) {
  const i = MAP.indexOf(kpa) * 16 + RPM.indexOf(rpm);
  if (i < 0 || MAP.indexOf(kpa) < 0 || RPM.indexOf(rpm) < 0) throw new Error(`bad cell ${kpa}/${rpm}`);
  if (ve[i] !== old) throw new Error(`VE ${kpa}/${rpm} is ${ve[i]}, expected ${old}`);
  if (v >= old || (old - v) / old > 0.0401) throw new Error(`VE ${kpa}/${rpm}: bad step`);
  console.log(`VE ${kpa} kPa ${rpm} rpm: ${old} -> ${v}`);
  ve[i] = v; if (i < 144) d1[i] = v; else d2[i - 144] = v;
}
check('result');
write('veTable1', ve); write('veTable1dozen', d1); write('veTable2dozen', d2);

if (!/tuneComment="[^"]*"/.test(text)) throw new Error('tuneComment not found');
text = text.replace(/tuneComment="[^"]*"/,
  'tuneComment="Teste 37: teste 36 + VE menos rica em 801 (30 a 65 kPa), 1101 (40 a 75), 1401 (65 a 85), 30 e 85 x 2001"');
fs.writeFileSync(out, text, 'latin1');
