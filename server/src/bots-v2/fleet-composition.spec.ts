import { describe, expect, it } from 'vitest';
import { BOT_PROFILE_IDS } from '../../../src/app/models/player.js';
import { ShipType } from '../../../src/app/models/enums/ship-type.js';
import { buildFleetPlan, fleetDoctrines, productionPriority } from './fleet-composition.js';
import type { BotPlanetSnapshot } from './bot-v2-types.js';

function planet(): BotPlanetSnapshot {
  return {
    economy: { income: { metal: 120, crystal: 60, deuterium: 40 } },
    ships: {
      installedCountByType: { [ShipType.TRANSPORTER]: 2, [ShipType.BATTLE_SHIP]: 2 },
      queuedByType: { [ShipType.TRANSPORTER]: 1, [ShipType.BATTLE_SHIP]: 1 },
      incomingByType: { [ShipType.TRANSPORTER]: 1 }
    }
  } as BotPlanetSnapshot;
}

describe('fleet composition', () => {
  it('gives each profile a distinct complete combat allocation', () => {
    const allocations = BOT_PROFILE_IDS.map(profile => Object.values(fleetDoctrines[profile].shares));
    expect(new Set(allocations.map(shares => shares.join(','))).size).toBe(BOT_PROFILE_IDS.length);
    for (const shares of allocations) {
      expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
      expect(Math.min(...shares)).toBeGreaterThan(0);
    }
    const miner = buildFleetPlan('MINER', [planet()], {}, false);
    const aggressor = buildFleetPlan('AGGRESSOR', [planet()], {}, false);
    expect(miner.cargo.target).toBeGreaterThan(aggressor.cargo.target);
    expect(aggressor.roles.bomber.target).toBeGreaterThan(miner.roles.bomber.target);
    expect(buildFleetPlan('MINER', [planet()], {}, true).budget).toBeGreaterThan(miner.budget);
  });

  it('counts orders, docked and deployed ships exactly once and redirects excess spending', () => {
    const plan = buildFleetPlan(null, [planet()], { [ShipType.TRANSPORTER]: 1, [ShipType.BATTLE_SHIP]: 100 }, false);
    expect(plan.projected[ShipType.BATTLE_SHIP]).toBe(103);
    expect(plan.cargo.current).toBe(2400);
    expect(productionPriority(plan, ShipType.BATTLE_SHIP)).toBeLessThan(1);
    expect(productionPriority(plan, ShipType.ATMOSPHERIC_BOMBER)).toBeGreaterThan(1);
  });
});
