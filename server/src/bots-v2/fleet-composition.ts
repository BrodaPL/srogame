import type { BotProfileId } from '../../../src/app/models/player.ts';
import type { BotPlanetSnapshot, BotStrategicDiplomaticFactionSnapshot } from './bot-v2-types.ts';
import type { DefenceType } from '../../../src/app/models/enums/defence-type.ts';
import * as planetaryBombModule from '../../../src/app/models/defences/planetary-bomb.js';
import type { ShipType } from '../../../src/app/models/enums/ship-type.ts';
import * as shipTypeModule from '../../../src/app/models/enums/ship-type.js';
import { resolveModule } from '../esm-module.js';
import { DEFENCE_BLUEPRINTS, SHIP_BLUEPRINTS } from '../game-commands/command-helpers.js';
import { calculateWeightedResourceValue } from './supervisor/bot-supervisor-scoring.js';

const { ShipType: Ship } = resolveModule(shipTypeModule) as typeof import('../../../src/app/models/enums/ship-type.js');
const { isPlanetaryBombDefenceType } = resolveModule(planetaryBombModule) as typeof import('../../../src/app/models/defences/planetary-bomb.js');
export type ShipCounts = Partial<Record<ShipType, number>>;
type CombatRole = 'escort' | 'line' | 'heavy' | 'wing' | 'carrier' | 'bomber';
type Doctrine = {
  shares: Record<CombatRole, number>;
  militaryTurns: number;
  cargoTurns: number;
  probeStock: number;
};

// Shares are percentages of projected combat replacement value. Support craft
// have separate targets in units or capacity, not shares of the combat budget.
export const fleetDoctrines: Record<BotProfileId, Doctrine> = {
  BALANCED:  { shares: { escort: 16, line: 29, heavy: 24, wing: 15, carrier: 7, bomber: 9 }, militaryTurns: 38, cargoTurns: 9, probeStock: 10 },
  AGGRESSOR: { shares: { escort: 13, line: 25, heavy: 24, wing: 17, carrier: 7, bomber: 14 }, militaryTurns: 50, cargoTurns: 8, probeStock: 15 },
  TURTLE:    { shares: { escort: 15, line: 32, heavy: 27, wing: 16, carrier: 6, bomber: 4 }, militaryTurns: 34, cargoTurns: 7, probeStock: 6 },
  MINER:     { shares: { escort: 25, line: 25, heavy: 20, wing: 14, carrier: 7, bomber: 9 }, militaryTurns: 27, cargoTurns: 14, probeStock: 10 },
  AVOIDER:   { shares: { escort: 30, line: 20, heavy: 15, wing: 18, carrier: 10, bomber: 7 }, militaryTurns: 26, cargoTurns: 12, probeStock: 15 },
  BUNKERER:  { shares: { escort: 15, line: 29, heavy: 32, wing: 15, carrier: 5, bomber: 4 }, militaryTurns: 32, cargoTurns: 7, probeStock: 6 }
};

export function combatRole(type: ShipType): CombatRole | null {
  switch (type) {
    case Ship.SPY_PROBE: case Ship.REPAIR_DRONE: case Ship.COLONIZER: case Ship.RECYCLER:
    case Ship.TRANSPORTER: case Ship.MASS_HAULER: case Ship.CARGO_SUPPORT: return null;
    case Ship.CRUISER: case Ship.FRIGATE: return 'escort';
    case Ship.BATTLE_SHIP: return 'line';
    case Ship.CARRIER: case Ship.FLEET_CARRIER: return 'carrier';
    case Ship.ORBITAL_BOMBER: case Ship.ARMAGEDDON_BOMBER: case Ship.MOTHER_SHIP: return 'bomber';
    default: return SHIP_BLUEPRINTS.get(type)?.canJump ? 'heavy' : 'wing';
  }
}

// Use a dedicated freighter before tying up a warship. Prefer the smallest
// hull covering the remainder, otherwise take the largest available hull.
export function chooseCargoHull<T>(
  candidates: T[], remaining: number, capacity: (candidate: T) => number,
  dedicated: (candidate: T) => boolean = () => true
): number {
  let best = 0;
  for (let i = 1; i < candidates.length; i++) {
    const entry = candidates[i];
    const current = candidates[best];
    if (dedicated(entry) !== dedicated(current)) {
      if (dedicated(entry)) best = i;
      continue;
    }
    const a = capacity(entry);
    const b = capacity(current);
    if (b < remaining ? a > b : a >= remaining && a < b) best = i;
  }
  return best;
}

export function cargoCapacity(counts: ShipCounts): number {
  return [Ship.TRANSPORTER, Ship.CARGO_SUPPORT, Ship.MASS_HAULER].reduce((total, type) =>
    total + (counts[type] ?? 0) * (SHIP_BLUEPRINTS.get(type)?.cargoCapacity ?? 0), 0);
}

export function plannedLocalCount(planet: BotPlanetSnapshot, type: ShipType): number {
  return (planet.ships.undamagedCountByType[type] ?? 0) + (planet.ships.queuedByType?.[type] ?? 0)
    + (planet.ships.incomingByType?.[type] ?? 0);
}

export function droneTarget(planet: BotPlanetSnapshot): number {
  const industryPenalty = Math.max(0, 1 - planet.modifiers.industry);
  return Math.max(0, Math.ceil(planet.power.industryPower * (0.05 + industryPenalty)));
}

type FleetContext = {
  identity: string;
  factions: BotStrategicDiplomaticFactionSnapshot[];
};

// Keep tastes stable across turns, save/load and changes in decision order.
// The simulation's random stream must be independent of planning.
function preference(identity: string, key: string): number {
  let hash = 2166136261;
  for (const char of identity + '/' + key) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash >>> 0) / 0x80000000 - 1;
}

function fleetPressures(planets: BotPlanetSnapshot[], projected: ShipCounts, context?: FleetContext) {
  const attacks = planets.reduce((total, planet) => total + planet.defense.recentHostileAttackCountLast20Turns, 0);
  let fortifications = 0;
  let warships = 0;
  for (const faction of context?.factions ?? []) {
    if (faction.currentStatus !== 'WAR') continue;
    for (const planet of faction.knownPlanets) {
      const freshness = Math.max(0, 1 - planet.combatIntelAge / 20);
      if (!freshness) continue;
      for (const [type, count] of Object.entries(planet.knownShipCountsByType)) {
        const ship = SHIP_BLUEPRINTS.get(type as ShipType);
        if (ship && combatRole(type as ShipType)) {
          warships += freshness * count * calculateWeightedResourceValue(ship.cost);
        }
      }
      for (const [type, count] of Object.entries(planet.knownDefenceCountsByType)) {
        const defence = DEFENCE_BLUEPRINTS.get(type as DefenceType);
        if (defence && !isPlanetaryBombDefenceType(type as DefenceType)) {
          fortifications += freshness * count * calculateWeightedResourceValue(defence.cost);
        }
      }
    }
  }

  let hangar = 0;
  let payload = 0;
  for (const [type, count] of Object.entries(projected) as [ShipType, number][]) {
    const ship = SHIP_BLUEPRINTS.get(type);
    if (!ship || !combatRole(type)) continue;
    if (ship.canJump) hangar += count * ship.hangarCapacity;
    else payload += count * ship.size;
  }
  // Smooth small samples. Positive values favour siege craft and filling hangars.
  return {
    home: Math.min(1, attacks / 4),
    siege: (fortifications - warships) / (fortifications + warships + 1500),
    freeHangar: (hangar - payload) / (hangar + payload + 20)
  };
}

export function buildFleetPlan(
  profile: BotProfileId | null,
  planets: BotPlanetSnapshot[],
  deployed: ShipCounts,
  atWar: boolean,
  context?: FleetContext
) {
  const doctrine = fleetDoctrines[profile ?? 'BALANCED'];
  const projected = { ...deployed };
  let weightedIncome = 0;
  let rawIncome = 0;
  for (const planet of planets) {
    const income = planet.economy.income;
    weightedIncome += calculateWeightedResourceValue(income);
    rawIncome += income.metal + income.crystal + income.deuterium;
    // Incoming deliveries are already counted in deployed.
    for (const stock of [planet.ships.installedCountByType, planet.ships.queuedByType ?? {}]) {
      for (const [type, count] of Object.entries(stock) as [ShipType, number][]) {
        projected[type] = (projected[type] ?? 0) + count;
      }
    }
  }

  const budget = Math.round(Math.max(3200 * planets.length, weightedIncome * doctrine.militaryTurns) * (atWar ? 1.25 : 1));
  const pressures = fleetPressures(planets, projected, context);
  const { home, siege, freeHangar } = pressures;
  const response: Record<CombatRole, number> = {
    escort: 1 + 0.30 * home,
    line: 1 + 0.20 * home - 0.12 * siege,
    heavy: 1 - 0.25 * siege,
    wing: 1 + 0.35 * freeHangar,
    carrier: 1 - 0.35 * freeHangar,
    bomber: 1 + 0.45 * siege - 0.15 * home
  };
  const weights = (Object.keys(doctrine.shares) as CombatRole[]).map(role => {
    const personal = context ? 1 + 0.16 * preference(context.identity, role) : 1;
    return { role, personal, weight: doctrine.shares[role] * personal * response[role] };
  });
  const total = weights.reduce((sum, entry) => sum + entry.weight, 0);
  const roles = {} as Record<CombatRole, { target: number; current: number; personal: number; response: number }>;
  let assigned = 0;
  let cumulative = 0;
  for (const { role, personal, weight } of weights) {
    cumulative += weight;
    const next = Math.round(budget * cumulative / total);
    roles[role] = { target: next - assigned, current: 0, personal, response: response[role] };
    assigned = next;
  }
  for (const [type, count] of Object.entries(projected) as [ShipType, number][]) {
    const role = combatRole(type);
    const blueprint = SHIP_BLUEPRINTS.get(type);
    if (role && blueprint) {
      roles[role].current += calculateWeightedResourceValue(blueprint.cost) * count;
    }
  }

  return {
    projected, roles, budget, pressures, identity: context?.identity, probeStock: doctrine.probeStock,
    cargo: { current: cargoCapacity(projected), target: Math.ceil(Math.max(1800 * planets.length, rawIncome * doctrine.cargoTurns)) }
  };
}

export type FleetPlan = ReturnType<typeof buildFleetPlan>;

export function productionPriority(plan: FleetPlan | undefined, type: ShipType): number {
  if (!plan) return 1;
  const role = combatRole(type);
  const target = role ? plan.roles[role] : plan.cargo;
  const coverage = target.current / Math.max(1, target.target);
  const need = coverage < 1 ? 1 + (1 - coverage) * 0.65 : Math.max(0.08, 1 / (1 + 4 * (coverage - 1)));
  if (!role) return need;
  // Even when two classes are both absent (zero coverage), their priorities can differ.
  const hull = plan.identity ? 1 + 0.10 * preference(plan.identity, type) : 1;
  return need * hull * Math.sqrt(plan.roles[role].personal * plan.roles[role].response);
}
