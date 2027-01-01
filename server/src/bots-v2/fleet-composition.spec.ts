import { describe, expect, it } from 'vitest';
import { BOT_PROFILE_IDS } from '../../../src/app/models/player.js';
import { ShipType } from '../../../src/app/models/enums/ship-type.js';
import { DefenceType } from '../../../src/app/models/enums/defence-type.js';
import { DiplomaticStatus } from '../../../src/app/models/diplomacy/diplomatic-status.js';
import { buildFleetPlan, fleetDoctrines, productionPriority } from './fleet-composition.js';
import type { BotPlanetSnapshot, BotStrategicDiplomaticFactionSnapshot } from './bot-v2-types.js';

function planet(): BotPlanetSnapshot {
  return {
    economy: { income: { metal: 120, crystal: 60, deuterium: 40 } },
    defense: { recentHostileAttackCountLast20Turns: 0 },
    ships: {
      installedCountByType: { [ShipType.TRANSPORTER]: 2, [ShipType.BATTLE_SHIP]: 2 },
      queuedByType: { [ShipType.TRANSPORTER]: 1, [ShipType.BATTLE_SHIP]: 1 },
      incomingByType: { [ShipType.TRANSPORTER]: 1 }
    }
  } as BotPlanetSnapshot;
}

describe('fleet composition', () => {
  it('keeps preferences stable for one player and varies plans and orders under identical conditions', () => {
    const plan = (id: number) => buildFleetPlan('BALANCED', [planet()], {}, false, {
      identity: 'Test Galaxy/' + id, factions: []
    });
    const first = plan(1);
    const second = plan(2);
    expect(plan(1)).toEqual(first);
    expect(first.budget).toBe(second.budget);
    expect(first.roles.line.target).not.toBe(second.roles.line.target);
    expect(productionPriority(first, ShipType.CRUISER)).not.toBe(productionPriority(second, ShipType.CRUISER));
    for (const role of Object.values(first.roles)) {
      expect(role.personal).toBeGreaterThanOrEqual(0.84);
      expect(role.personal).toBeLessThanOrEqual(1.16);
    }
  });

  it('shifts emphasis with enemy composition, ignoring old reports, bombs and peaceful contacts', () => {
    const plan = (age: number, status = DiplomaticStatus.WAR, ships = 0, defences = 0, bombs = 0) => {
      const enemy = {
        currentStatus: status,
        knownPlanets: [{
          combatIntelAge: age,
          knownShipCountsByType: { [ShipType.CRUISER]: ships },
          knownDefenceCountsByType: { [DefenceType.SAM_SITE]: defences, [DefenceType.HEAVY_BOMB]: bombs }
        }]
      } as BotStrategicDiplomaticFactionSnapshot;
      return buildFleetPlan('AGGRESSOR', [planet()], {}, true, { identity: 'Test/1', factions: [enemy] });
    };
    const base = plan(0);
    const fortified = plan(0, DiplomaticStatus.WAR, 0, 100);
    const mobile = plan(0, DiplomaticStatus.WAR, 100);
    expect(fortified.roles.bomber.target).toBeGreaterThan(base.roles.bomber.target);
    expect(mobile.roles.heavy.target).toBeGreaterThan(base.roles.heavy.target);
    expect(plan(10, DiplomaticStatus.WAR, 0, 100).roles.bomber.target).toBeLessThan(fortified.roles.bomber.target);
    expect(plan(20, DiplomaticStatus.WAR, 0, 100).roles).toEqual(base.roles);
    expect(plan(0, DiplomaticStatus.PEACE, 100).roles).toEqual(base.roles);
    expect(plan(0, DiplomaticStatus.WAR, 0, 0, 100).roles).toEqual(base.roles);
  });

  it('reacts to local attacks and hangar shortages while preserving the original budget', () => {
    for (const profile of BOT_PROFILE_IDS) {
      const world = planet();
      const base = buildFleetPlan(profile, [world], {}, false);
      world.defense.recentHostileAttackCountLast20Turns = 4;
      const threatened = buildFleetPlan(profile, [world], {}, false);
      expect(threatened.roles.escort.target).toBeGreaterThan(base.roles.escort.target);
      const free = buildFleetPlan(profile, [world], { [ShipType.CARRIER]: 10 }, false);
      const full = buildFleetPlan(profile, [world], { [ShipType.FIGHTER]: 100 }, false);
      expect(free.roles.wing.target).toBeGreaterThan(full.roles.wing.target);
      expect(full.roles.carrier.target).toBeGreaterThan(free.roles.carrier.target);
      for (const plan of [base, threatened, free, full]) {
        expect(Object.values(plan.roles).reduce((sum, role) => sum + role.target, 0)).toBe(base.budget);
      }
    }
  });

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
