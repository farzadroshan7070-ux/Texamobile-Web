// Tests for the calculator expression evaluator (run: node tests/calc.test.ts from web/).
// The calculator is a helper tool; these checks cover percent and basic operators.
import { evalCalc } from '../src/calc.ts';

let failed = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' => ' + actual + (ok ? '' : ' (expected ' + expected + ')'));
}

// Percent after + or - is a percent of the left value.
check('calc: 50 + 10% = 55', evalCalc('50+10%'), '55');
check('calc: 100 - 20% = 80', evalCalc('100-20%'), '80');
// Percent after × or ÷ is plain division by 100.
check('calc: 200 × 10% = 20', evalCalc('200×10%'), '20');
check('calc: 200 ÷ 10% = 2000', evalCalc('200÷10%'), '2000');
// Chained percent uses the running value.
check('calc: 50 + 10% + 10% = 60.5', evalCalc('50+10%+10%'), '60.5');
// Basic operators and existing behavior stay the same.
check('calc: 12.5×(3+4) = 87.5', evalCalc('12.5×(3+4)'), '87.5');
check('calc: 12^2 = 144', evalCalc('12^2'), '144');
check('calc: √144 = 12', evalCalc('√(144)'), '12');
check('calc: ∛27 = 3', evalCalc('∛(27)'), '3');
check('calc: 50% alone = 0.5', evalCalc('50%'), '0.5');
check('calc: invalid expression', evalCalc('2+×'), 'null');
check('calc: empty expression', evalCalc(''), 'null');

process.exit(failed ? 1 : 0);
