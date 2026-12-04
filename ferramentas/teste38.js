// Test 38 = test 37 (confirmed in the ECU by the logs of 01-03/12: VE fit rms 0.28-0.31 against 0.56-0.93 for test 36;
// base = CurrentTune.msq saved from the ECU on 01/12 17:14, identical to the test 37 msq except the header).
//
// 1. VE: give back the 6 cells of 60-75 kPa x 801/1101 rpm to their test 36 values. With test 37 the cold pull-aways
//    went lean again exactly there: 10 episodes of lambda 1.20-1.31 lasting 0.7-3.6 s in 5 cold drives (30-41 C,
//    680-1040 rpm x 60-89 kPa) against 1 of 0.3 s with test 36; cold tip-ins lean (> 1.10) 18 % against 2 %; 3 cold stalls.
//    The other 14 cells of test 37 stay (40-55 kPa and 1401/2001 are still 3-6 % rich hot).
// 2. Cranking pulse at 20 and 30 C +10 % (300/275 -> 330/302 %). The 30 C start of 03/12 took 7.3 s with perfect sync
//    and the restart 40 s later, same temperature, pulse and voltage, took 0.7 s: points to too little fuel, not proven.
//    Flood clear (pedal above 70 %) still cuts the injection if it turns out to be too much.
// Usage: node teste38.js CurrentTune.msq out.msq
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

// ---- base must be test 37
if (read('taeColdA')[0] !== 4 || read('no_skip_pulses')[0] !== 3) throw new Error('base is not test 36/37');

const ve = read('veTable1'), d1 = read('veTable1dozen'), d2 = read('veTable2dozen');
const check = (label) => { for (let i = 0; i < 256; i++) if ((i < 144 ? d1[i] : d2[i - 144]) !== ve[i]) throw new Error(`${label}: alias differs at ${i}`); };
check('base');
const MAP = [20, 30, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 100, 150, 200];
const RPM = [501, 801, 1101, 1401, 2001, 2601, 3101, 3700, 4300, 4900, 5400, 6000, 6500, 7000, 7200, 7500];
const cells = [
  // [kPa, rpm, test 37 value, new = test 36 value]
  [60, 801, 64, 66],
  [65, 801, 72, 75],
  [60, 1101, 66, 67],
  [65, 1101, 66, 68],
  [70, 1101, 68, 70],
  [75, 1101, 72, 75],
];
for (const [kpa, rpm, old, v] of cells) {
  const mi = MAP.indexOf(kpa), ri = RPM.indexOf(rpm);
  if (mi < 0 || ri < 0) throw new Error(`bad cell ${kpa}/${rpm}`);
  const i = mi * 16 + ri;
  if (ve[i] !== old) throw new Error(`VE ${kpa}/${rpm} is ${ve[i]}, expected ${old} (base is not test 37)`);
  if (v <= old || (v - old) / old > 0.05) throw new Error(`VE ${kpa}/${rpm}: bad step`);
  console.log(`VE ${kpa} kPa ${rpm} rpm: ${old} -> ${v}`);
  ve[i] = v; if (i < 144) d1[i] = v; else d2[i - 144] = v;
}
check('result');
write('veTable1', ve); write('veTable1dozen', d1); write('veTable2dozen', d2);

// ---- cranking pulse (bins temp_table_p5: 20 30 40 50 60 70 80 90 100 110 C)
const temps = read('temp_table_p5'), crank = read('crankPctTable');
if (Math.round(temps[0]) !== 20 || Math.round(temps[1]) !== 30) throw new Error('temp_table_p5 changed');
if (crank[0] !== 300 || crank[1] !== 275 || crank[2] !== 220) throw new Error(`crankPctTable is ${crank.slice(0, 3)}`);
crank[0] = 330; crank[1] = 302;
console.log('crankPctTable 20/30 C: 300/275 -> 330/302');
write('crankPctTable', crank);

if (!/tuneComment="[^"]*"/.test(text)) throw new Error('tuneComment not found');
text = text.replace(/tuneComment="[^"]*"/,
  'tuneComment="Teste 38: teste 37 + VE de volta ao 36 em 60 e 65 x 801 e 60 a 75 x 1101; pulso de partida 20 e 30 C 330 e 302"');
fs.writeFileSync(out, text, 'latin1');
