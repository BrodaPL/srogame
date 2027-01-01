import { describe, expect, it } from 'vitest';
import { savingTurns, storedIncome } from './resource-forecast';

const metal = { current: 900, income: 14, cost: 1920, capacity: 50000 };

describe('storedIncome', () => {
  it('limits each planet separately and preserves excess stock', () => {
    expect(storedIncome(900, 1000, 14)).toBe(14);
    expect(storedIncome(995, 1000, 14)).toBe(5);
    expect(storedIncome(1000, 1000, 14)).toBe(0);
    expect(storedIncome(1120, 1000, 14)).toBe(0);
    expect(storedIncome(1120, 1000, -2)).toBe(-2);
  });
});

describe('savingTurns', () => {
  it('rounds up and waits for the slowest resource', () => {
    expect(savingTurns([metal])).toBe(73);
    expect(savingTurns([metal, { ...metal, income: 10 }])).toBe(102);
  });

  it('accepts available stock even above storage capacity', () => {
    expect(savingTurns([{ ...metal, current: 2000, capacity: 500, income: 0 }])).toBe(0);
  });

  it('does not promise a date with insufficient storage or no net income', () => {
    expect(savingTurns([{ ...metal, capacity: 1919 }])).toBeNull();
    expect(savingTurns([{ ...metal, income: 0 }])).toBeNull();
    expect(savingTurns([{ ...metal, income: NaN }])).toBeNull();
  });

  it('accounts for fuel depletion while other resources accumulate', () => {
    expect(savingTurns([metal, { ...metal, current: 1930, income: -1 }])).toBeNull();
    expect(savingTurns([metal, { ...metal, current: 1993, income: -1 }])).toBe(73);
  });
});
