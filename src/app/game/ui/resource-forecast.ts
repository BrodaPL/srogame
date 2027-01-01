export interface ResourceBudget {
  current: number;
  cost: number;
  capacity: number;
  income: number;
}

/** A full warehouse keeps excess stock, but cannot take more production. */
export function storedIncome(current: number, capacity: number, income: number): number {
  return Math.min(income, Math.max(0, capacity - current));
}

/** Constant net rates, no deliveries or further spending. */
export function savingTurns(resources: readonly ResourceBudget[]): number | null {
  let turns = 0;
  for (const { cost, current, income, capacity } of resources) {
    if (![cost, current, income, capacity].every(Number.isFinite)) return null;
    if (cost <= current) continue;
    if (income <= 0 || capacity < cost) return null;
    turns = Math.max(turns, Math.ceil((cost - current) / income));
  }
  // Another material (e.g. reactor fuel) can run out while we save.
  return resources.some(({ current, income, cost }) =>
    cost > 0 && income < 0 && current + turns * income < cost
  ) ? null : turns;
}
