import { DefenceType } from '../enums/defence-type';
import { HullClass } from '../enums/hull-class';
import { ShipType } from '../enums/ship-type';
import { TechnologyType } from '../enums/technology-type';
import { WeaponType } from '../enums/weapon-type';
import { DefenceInstance } from '../defences/defence-instance';
import { ManyDefences } from '../defences/many-defences';
import { isPlanetaryBombDefenceType } from '../defences/planetary-bomb';
import { ManyShips } from '../fleets/many-ships';
import { ShipInstance } from '../fleets/ship-instance';
import { encodeRuntimeText } from '../../i18n/runtime-text.utils';
import { Player } from '../player';
import { FleetReport } from '../reports/fleet-report';
import type { ReportCoordinates } from '../reports/report-coordinates';

export type BattleSideId = 'attacker' | 'defender';
export type BattleWinner = 'Attacker' | 'Defender' | 'Draw';
export type BattleDestructionReason = 'zeroHull' | 'criticalExplosion';
export type BattleUnitType = ShipType | DefenceType;
export type BattleUnitKind = 'ship' | 'defence';

export type BattleSideInput = {
  player: Player;
  ships: ShipInstance[];
  defences?: DefenceInstance[];
  label?: string;
};

export type BattleShipSource = {
  label: string;
  ships: ReadonlyMap<ShipType, number>;
};

export type SpaceBattleReportContext = {
  shipSources?: Partial<Record<BattleSideId, BattleShipSource[]>>;
  createdTurn: number;
  sourceCoordinates?: ReportCoordinates | null;
  sourcePlanetName?: string | null;
  sourceSystemName?: string | null;
  originCoordinates?: ReportCoordinates | null;
  originPlanetName?: string | null;
  originSystemName?: string | null;
};

export type SpaceBattleInput = {
  attacker: BattleSideInput;
  defender: BattleSideInput;
  attackerPlanetaryBombs?: DefenceInstance[];
  reportContext: SpaceBattleReportContext;
  maxRounds?: number;
  randomSource?: BattleRandomSource;
};

export type BattleRandomSource = {
  nextFloat(): number;
};

export type BattleShotSummary = {
  side: BattleSideId;
  shooterShipType: BattleUnitType;
  shooterUnitKind: BattleUnitKind;
  targetShipType: BattleUnitType;
  targetUnitKind: BattleUnitKind;
  weaponType: WeaponType;
  weaponDamage: number;
  evaded: boolean;
  targetEvasionChance: number;
  shieldBefore: number;
  shieldAfter: number;
  hullBefore: number;
  hullAfter: number;
  shieldDamage: number;
  hullDamage: number;
};

export type BattleDestroyedShipSummary = {
  side: BattleSideId;
  shipType: BattleUnitType;
  unitKind: BattleUnitKind;
  reason: BattleDestructionReason;
  hullBeforeCheck: number;
  criticalHullThreshold: number;
  destructionChancePercent: number;
};

export type BattlePlanetaryBombActionSummary = {
  bombType: DefenceType;
  activated: boolean;
  intercepted: boolean;
  interceptorDefenceType: DefenceType | null;
  targetDefenceType: DefenceType | null;
  damage: number;
  bombHullBefore: number;
  bombHullAfter: number;
  targetDestroyed: boolean;
};

export type BattleRoundSummary = {
  roundNumber: number;
  attackerActiveShips: number;
  defenderActiveShips: number;
  attackerWeapons: number;
  defenderWeapons: number;
  attackerShots: number;
  defenderShots: number;
  shots: BattleShotSummary[];
  destroyedShips: BattleDestroyedShipSummary[];
  planetaryBombActions: BattlePlanetaryBombActionSummary[];
};

export type BattleShipTypeSummary = {
  shipType: ShipType;
  initial: number;
  surviving: number;
  destroyed: number;
  survivingHull: number;
  survivingShield: number;
};

export type BattleDefenceTypeSummary = {
  defenceType: DefenceType;
  initial: number;
  surviving: number;
  destroyed: number;
  survivingHull: number;
  survivingShield: number;
};

export type BattleFleetSummary = {
  label: string;
  initialShipCount: number;
  initialDefenceCount: number;
  survivingShipCount: number;
  survivingDefenceCount: number;
  destroyedShipCount: number;
  destroyedDefenceCount: number;
  ships: ShipInstance[];
  defences: DefenceInstance[];
  survivingShips: ShipInstance[];
  survivingDefences: DefenceInstance[];
  destroyedShips: ShipInstance[];
  destroyedDefences: DefenceInstance[];
  byType: BattleShipTypeSummary[];
  defencesByType: BattleDefenceTypeSummary[];
};

export type SpaceBattleReports = {
  attacker: FleetReport;
  defender: FleetReport;
};

export type SpaceBattleResult = {
  winner: BattleWinner;
  roundsFought: number;
  maxRounds: number;
  attacker: BattleFleetSummary;
  defender: BattleFleetSummary;
  roundSummaries: BattleRoundSummary[];
  reports: SpaceBattleReports;
};

type BattleCombatantState = {
  kind: BattleUnitKind;
  combatant: ShipInstance | DefenceInstance;
  effectiveHullCapacity: number;
  effectiveShieldCapacity: number;
  effectiveArmor: number;
  effectiveCriticalThreshold: number;
  effectiveEvasionChance: number;
  queuedWeapons: BattleQueuedWeapon[];
  hullDamagedThisRound: boolean;
};

type BattleQueuedWeapon = {
  type: WeaponType;
  dmg: number;
};

type BattleSideState = {
  id: BattleSideId;
  label: string;
  player: Player;
  techModifiers: BattleTechModifiers;
  combatants: BattleCombatantState[];
};

type BattleTechModifiers = {
  beamDamageMultiplier: number;
  missileDamageMultiplier: number;
  railGunDamageMultiplier: number;
  shieldCapacityMultiplier: number;
  hullCapacityMultiplier: number;
  armorMultiplier: number;
  criticalThresholdReduction: number;
  evasionMultiplier: number;
};

const COMBAT_WEAPON_TYPES = new Set<WeaponType>([
  WeaponType.BEAM,
  WeaponType.MISSILE,
  WeaponType.RAIL_GUN,
  WeaponType.BOMBARDMENT_WEAPONS,
]);
const BOMBARDMENT_SHIP_HIT_CHANCE = 0.1;

const mathRandomSource: BattleRandomSource = {
  nextFloat: () => Math.random(),
};

function resolveBattleHullCapacityMultiplier(player: Player): number {
  return 1 + (player.getTechLevel(TechnologyType.ARMOUR_TECHNOLOGY) * 10) / 100;
}

function normalizeBattleHullForPersistence(
  currentHull: number,
  baseHullCapacity: number,
  effectiveHullCapacity: number,
): number {
  if (!Number.isFinite(currentHull) || currentHull <= 0) {
    return 0;
  }

  if (!Number.isFinite(baseHullCapacity) || baseHullCapacity <= 0) {
    return Math.max(0, currentHull);
  }

  if (!Number.isFinite(effectiveHullCapacity) || effectiveHullCapacity <= 0) {
    return Math.max(0, Math.min(baseHullCapacity, currentHull));
  }

  if (currentHull >= effectiveHullCapacity) {
    return baseHullCapacity;
  }

  return Math.max(
    0,
    Math.min(baseHullCapacity, (currentHull / effectiveHullCapacity) * baseHullCapacity),
  );
}

export function createPersistentManyShipsFromBattleSurvivors(
  ships: ShipInstance[],
  player: Player,
): ManyShips {
  const manyShips = ManyShips.empty();
  const hullCapacityMultiplier = resolveBattleHullCapacityMultiplier(player);

  for (const ship of ships) {
    const normalizedHull = normalizeBattleHullForPersistence(
      ship.hull,
      ship.type.hullPointsCapacity,
      ship.type.hullPointsCapacity * hullCapacityMultiplier,
    );
    if (normalizedHull <= 0) {
      continue;
    }

    if (normalizedHull >= ship.type.hullPointsCapacity) {
      manyShips.addUndamaged(ship.type.type, 1);
      continue;
    }

    manyShips.addDamaged(ship.type.type, normalizedHull);
  }

  return manyShips;
}

export function createPersistentManyDefencesFromBattleSurvivors(
  defences: DefenceInstance[],
  player: Player,
): ManyDefences {
  const manyDefences = ManyDefences.empty();
  const hullCapacityMultiplier = resolveBattleHullCapacityMultiplier(player);

  for (const defence of defences) {
    const normalizedHull = normalizeBattleHullForPersistence(
      defence.hull,
      defence.type.hullPointsCapacity,
      defence.type.hullPointsCapacity * hullCapacityMultiplier,
    );
    if (normalizedHull <= 0) {
      continue;
    }

    if (normalizedHull >= defence.type.hullPointsCapacity) {
      manyDefences.addUndamaged(defence.type.type, 1);
      continue;
    }

    manyDefences.addDamaged(defence.type.type, normalizedHull);
  }

  return manyDefences;
}

export class SpaceBattleResolver {
  public static readonly DEFAULT_MAX_ROUNDS = 4;

  public resolve(input: SpaceBattleInput): SpaceBattleResult {
    const maxRounds = this.normalizeMaxRounds(input.maxRounds);
    const randomSource = input.randomSource ?? mathRandomSource;
    const attacker = this.createSideState('attacker', input.attacker);
    const defender = this.createSideState('defender', input.defender);
    const roundSummaries: BattleRoundSummary[] = [];

    for (let roundNumber = 1; roundNumber <= maxRounds; roundNumber += 1) {
      if (!this.hasAliveShips(attacker) || !this.hasAliveShips(defender)) {
        break;
      }

      this.shuffle(attacker.combatants, randomSource);
      this.shuffle(defender.combatants, randomSource);

      const roundSummary: BattleRoundSummary = {
        roundNumber,
        attackerActiveShips: this.countAliveShips(attacker),
        defenderActiveShips: this.countAliveShips(defender),
        attackerWeapons: this.refillRoundWeapons(attacker),
        defenderWeapons: this.refillRoundWeapons(defender),
        attackerShots: 0,
        defenderShots: 0,
        shots: [],
        destroyedShips: [],
        planetaryBombActions: [],
      };

      this.resolveRound(attacker, defender, roundSummary, randomSource);
      this.resolvePlanetaryBombStep(
        input.attackerPlanetaryBombs ?? [],
        defender,
        roundSummary,
        randomSource,
      );
      this.resolveDestroyedShips(attacker, roundSummary, randomSource);
      this.resolveDestroyedShips(defender, roundSummary, randomSource);

      roundSummaries.push(roundSummary);

      if (!this.hasAliveShips(attacker) || !this.hasAliveShips(defender)) {
        break;
      }
    }

    const attackerSummary = this.buildFleetSummary(
      attacker,
      input.attacker.ships,
      input.attacker.defences ?? [],
    );
    const defenderSummary = this.buildFleetSummary(
      defender,
      input.defender.ships,
      input.defender.defences ?? [],
    );
    const winner = this.resolveWinner(attackerSummary, defenderSummary);
    const resultWithoutReports = {
      winner,
      roundsFought: roundSummaries.length,
      maxRounds,
      attacker: attackerSummary,
      defender: defenderSummary,
      roundSummaries,
    };
    const reports = this.createReports(
      resultWithoutReports,
      input.reportContext,
      attacker.player,
      defender.player,
    );

    attacker.player.addReport(reports.attacker);
    defender.player.addReport(reports.defender);

    return {
      ...resultWithoutReports,
      reports,
    };
  }

  private createSideState(id: BattleSideId, input: BattleSideInput): BattleSideState {
    const techModifiers = this.resolveTechModifiers(input.player);

    return {
      id,
      label: input.label?.trim() || input.player.playerName,
      player: input.player,
      techModifiers,
      combatants: [
        ...input.ships.map((ship) => this.createBattleShipState(ship, techModifiers)),
        ...(input.defences ?? [])
          .filter((defence) => !isPlanetaryBombDefenceType(defence.type.type))
          .map((defence) => this.createBattleDefenceState(defence, techModifiers)),
      ],
    };
  }

  private createBattleShipState(
    ship: ShipInstance,
    techModifiers: BattleTechModifiers,
  ): BattleCombatantState {
    const effectiveHullCapacity =
      ship.type.hullPointsCapacity * techModifiers.hullCapacityMultiplier;
    const effectiveShieldCapacity =
      ship.type.shieldCapacity * techModifiers.shieldCapacityMultiplier;
    const effectiveArmor = ship.type.armor * techModifiers.armorMultiplier;
    const effectiveCriticalThreshold = Math.max(
      0,
      ship.type.criticalThreshold - techModifiers.criticalThresholdReduction,
    );
    const effectiveEvasionChance = Math.max(
      0,
      Math.min(1, ship.type.evasionChance * techModifiers.evasionMultiplier),
    );

    return {
      kind: 'ship',
      combatant: new ShipInstance(
        ship.type,
        this.scaleStatToEffectiveCapacity(
          ship.hull,
          ship.type.hullPointsCapacity,
          effectiveHullCapacity,
        ),
        this.scaleStatToEffectiveCapacity(
          ship.shield,
          ship.type.shieldCapacity,
          effectiveShieldCapacity,
        ),
        ship.cargo,
        ship.hangar.map(
          (nestedShip) =>
            this.createBattleShipState(nestedShip, techModifiers).combatant as ShipInstance,
        ),
      ),
      effectiveHullCapacity,
      effectiveShieldCapacity,
      effectiveArmor,
      effectiveCriticalThreshold,
      effectiveEvasionChance,
      queuedWeapons: [],
      hullDamagedThisRound: false,
    };
  }

  private createBattleDefenceState(
    defence: DefenceInstance,
    techModifiers: BattleTechModifiers,
  ): BattleCombatantState {
    const effectiveHullCapacity =
      defence.type.hullPointsCapacity * techModifiers.hullCapacityMultiplier;
    const effectiveShieldCapacity =
      defence.type.shieldCapacity * techModifiers.shieldCapacityMultiplier;
    const effectiveArmor = defence.type.armor * techModifiers.armorMultiplier;
    const effectiveCriticalThreshold = Math.max(
      0,
      defence.type.criticalThreshold - techModifiers.criticalThresholdReduction,
    );

    return {
      kind: 'defence',
      combatant: new DefenceInstance(
        defence.type,
        this.scaleStatToEffectiveCapacity(
          defence.hull,
          defence.type.hullPointsCapacity,
          effectiveHullCapacity,
        ),
        this.scaleStatToEffectiveCapacity(
          defence.shield,
          defence.type.shieldCapacity,
          effectiveShieldCapacity,
        ),
      ),
      effectiveHullCapacity,
      effectiveShieldCapacity,
      effectiveArmor,
      effectiveCriticalThreshold,
      effectiveEvasionChance: 0,
      queuedWeapons: [],
      hullDamagedThisRound: false,
    };
  }

  private scaleStatToEffectiveCapacity(
    currentValue: number,
    baseCapacity: number,
    effectiveCapacity: number,
  ): number {
    if (!Number.isFinite(currentValue) || currentValue <= 0 || effectiveCapacity <= 0) {
      return 0;
    }

    if (!Number.isFinite(baseCapacity) || baseCapacity <= 0) {
      return Math.min(currentValue, effectiveCapacity);
    }

    const ratio = Math.max(0, Math.min(1, currentValue / baseCapacity));
    return effectiveCapacity * ratio;
  }

  private resolveTechModifiers(player: Player): BattleTechModifiers {
    return {
      beamDamageMultiplier: 1 + (player.getTechLevel(TechnologyType.BEAMS_WEAPONS) * 10) / 100,
      missileDamageMultiplier:
        1 + (player.getTechLevel(TechnologyType.MISSILES_WEAPONS) * 10) / 100,
      railGunDamageMultiplier:
        1 + (player.getTechLevel(TechnologyType.RAILGUNS_WEAPONS) * 10) / 100,
      shieldCapacityMultiplier:
        1 + (player.getTechLevel(TechnologyType.SHIELDING_TECHNOLOGY) * 10) / 100,
      hullCapacityMultiplier:
        1 + (player.getTechLevel(TechnologyType.ARMOUR_TECHNOLOGY) * 10) / 100,
      armorMultiplier: 1 + (player.getTechLevel(TechnologyType.MATERIAL_TECHNOLOGY) * 5) / 100,
      criticalThresholdReduction: player.getTechLevel(TechnologyType.ARMOUR_TECHNOLOGY),
      evasionMultiplier:
        1 +
        (player.getTechLevel(TechnologyType.GRAVITON_TECHNOLOGY) * 5) / 100 +
        (player.getTechLevel(TechnologyType.FUSION_DRIVE) * 3) / 100,
    };
  }

  private normalizeMaxRounds(value: number | undefined): number {
    if (!Number.isFinite(value)) {
      return SpaceBattleResolver.DEFAULT_MAX_ROUNDS;
    }

    return Math.max(
      1,
      Math.min(SpaceBattleResolver.DEFAULT_MAX_ROUNDS, Math.floor(value as number)),
    );
  }

  private resolveRound(
    attacker: BattleSideState,
    defender: BattleSideState,
    roundSummary: BattleRoundSummary,
    randomSource: BattleRandomSource,
  ): void {
    let activeSide: BattleSideId = 'defender';
    let consecutiveSkips = 0;

    while (consecutiveSkips < 2) {
      const shootingSide = activeSide === 'attacker' ? attacker : defender;
      const targetSide = activeSide === 'attacker' ? defender : attacker;
      const didFire = this.fireNextShot(
        activeSide,
        shootingSide,
        targetSide,
        roundSummary,
        randomSource,
      );

      if (didFire) {
        consecutiveSkips = 0;
      } else {
        consecutiveSkips += 1;
      }

      activeSide = activeSide === 'attacker' ? 'defender' : 'attacker';
    }
  }

  private resolvePlanetaryBombStep(
    attackingBombs: DefenceInstance[],
    defender: BattleSideState,
    roundSummary: BattleRoundSummary,
    randomSource: BattleRandomSource,
  ): void {
    const eligibleBombs = attackingBombs.filter((bomb) => bomb.hull > 0 && bomb.type.size === 1);
    if (eligibleBombs.length <= 0) {
      return;
    }

    const actionByBomb = new Map<DefenceInstance, BattlePlanetaryBombActionSummary>();
    for (const bomb of eligibleBombs) {
      if (!this.hasAliveDefences(defender)) {
        break;
      }

      const action: BattlePlanetaryBombActionSummary = {
        bombType: bomb.type.type,
        activated: false,
        intercepted: false,
        interceptorDefenceType: null,
        targetDefenceType: null,
        damage: 0,
        bombHullBefore: bomb.hull,
        bombHullAfter: bomb.hull,
        targetDestroyed: false,
      };
      actionByBomb.set(bomb, action);
      roundSummary.planetaryBombActions.push(action);

      if (this.nextRandomFloat(randomSource) < 0.5) {
        continue;
      }

      const target = this.selectRandomAliveDefenceCombatant(defender, randomSource);
      if (!target) {
        continue;
      }

      action.activated = true;
      action.targetDefenceType = (target.combatant as DefenceInstance).type.type;
      const hitResult = this.applyPlanetaryBombDamageToCombatant(
        target,
        this.totalPlanetaryBombPayload(bomb),
        randomSource,
      );
      action.damage = hitResult.damage;
      action.targetDestroyed = hitResult.destroyed;
      bomb.hull = 0;
      bomb.shield = 0;
      action.bombHullAfter = 0;
    }

    for (const interceptor of defender.combatants) {
      if (interceptor.kind !== 'defence' || interceptor.combatant.hull <= 0) {
        continue;
      }

      const interceptWeapons = this.expandPlanetaryBombInterceptionWeapons(
        interceptor.combatant as DefenceInstance,
        defender.techModifiers,
      );
      for (const weapon of interceptWeapons) {
        const targetBomb = this.selectRandomAliveBomb(eligibleBombs, randomSource);
        if (!targetBomb) {
          return;
        }

        const action = actionByBomb.get(targetBomb);
        const hitResult = this.applyWeaponDamageToBomb(targetBomb, weapon.type, weapon.dmg);
        if (!action || hitResult.damage <= 0) {
          continue;
        }

        action.intercepted = true;
        action.interceptorDefenceType = (interceptor.combatant as DefenceInstance).type.type;
        action.bombHullAfter = targetBomb.hull;
      }
    }
  }

  private fireNextShot(
    side: BattleSideId,
    shootingSide: BattleSideState,
    targetSide: BattleSideState,
    roundSummary: BattleRoundSummary,
    randomSource: BattleRandomSource,
  ): boolean {
    const shotCandidate = this.findNextFireableShot(shootingSide, targetSide);
    if (!shotCandidate) {
      return false;
    }

    const { shooter, weapon, aliveTargets } = shotCandidate;

    const targetIndex = this.randomIndex(aliveTargets.length, randomSource);
    const target = aliveTargets[targetIndex];
    const shotSummary = this.applyWeaponDamage(side, shooter, target, weapon, randomSource);
    roundSummary.shots.push(shotSummary);

    if (side === 'attacker') {
      roundSummary.attackerShots += 1;
    } else {
      roundSummary.defenderShots += 1;
    }

    return true;
  }

  private findNextFireableShot(
    shootingSide: BattleSideState,
    targetSide: BattleSideState,
  ): {
    shooter: BattleCombatantState;
    weapon: BattleQueuedWeapon;
    aliveTargets: BattleCombatantState[];
  } | null {
    for (const shooter of shootingSide.combatants) {
      if (shooter.combatant.hull <= 0 || shooter.queuedWeapons.length <= 0) {
        continue;
      }

      const weaponIndex = shooter.queuedWeapons.findIndex((weapon) =>
        targetSide.combatants.some(
          (combatant) =>
            combatant.combatant.hull > 0 &&
            this.canTargetCombatant(shooter, combatant, weapon.type),
        ),
      );
      if (weaponIndex < 0) {
        continue;
      }

      const weapon = shooter.queuedWeapons.splice(weaponIndex, 1)[0];
      if (!weapon) {
        continue;
      }

      const aliveTargets = targetSide.combatants.filter(
        (combatant) =>
          combatant.combatant.hull > 0 && this.canTargetCombatant(shooter, combatant, weapon.type),
      );
      if (aliveTargets.length <= 0) {
        continue;
      }

      return { shooter, weapon, aliveTargets };
    }

    return null;
  }

  private applyWeaponDamage(
    side: BattleSideId,
    shooter: BattleCombatantState,
    target: BattleCombatantState,
    weapon: BattleQueuedWeapon,
    randomSource: BattleRandomSource,
  ): BattleShotSummary {
    const shieldBefore = target.combatant.shield;
    const hullBefore = target.combatant.hull;
    const targetAvoidanceChance = this.resolveTargetAvoidanceChance(weapon.type, target);
    const evaded = this.rollEvade(targetAvoidanceChance, randomSource);
    let shieldDamage = 0;
    let hullDamage = 0;

    if (!evaded) {
      if (weapon.type === WeaponType.RAIL_GUN) {
        hullDamage = Math.max(0, weapon.dmg);
      } else {
        shieldDamage = Math.min(Math.max(0, shieldBefore), Math.max(0, weapon.dmg));
        const spilloverDamage = Math.max(0, weapon.dmg - shieldDamage) / 2;
        const armourPenalty = target.effectiveArmor * (weapon.type === WeaponType.MISSILE ? 2 : 1);
        hullDamage = Math.max(0, spilloverDamage - armourPenalty);
        target.combatant.shield = Math.max(0, shieldBefore - shieldDamage);
      }

      target.combatant.hull -= hullDamage;
      if (hullDamage > 0) {
        target.hullDamagedThisRound = true;
      }
    }

    if (weapon.type === WeaponType.RAIL_GUN) {
      target.combatant.shield = shieldBefore;
    }

    return {
      side,
      shooterShipType: shooter.combatant.type.type,
      shooterUnitKind: shooter.kind,
      targetShipType: target.combatant.type.type,
      targetUnitKind: target.kind,
      weaponType: weapon.type,
      weaponDamage: weapon.dmg,
      evaded,
      targetEvasionChance: targetAvoidanceChance,
      shieldBefore,
      shieldAfter: target.combatant.shield,
      hullBefore,
      hullAfter: target.combatant.hull,
      shieldDamage,
      hullDamage,
    };
  }

  private resolveDestroyedShips(
    side: BattleSideState,
    roundSummary: BattleRoundSummary,
    randomSource: BattleRandomSource,
  ): void {
    for (const combatantState of side.combatants) {
      if (!combatantState.hullDamagedThisRound) {
        continue;
      }

      if (combatantState.combatant.hull <= 0) {
        roundSummary.destroyedShips.push({
          side: side.id,
          shipType: combatantState.combatant.type.type,
          unitKind: combatantState.kind,
          reason: 'zeroHull',
          hullBeforeCheck: combatantState.combatant.hull,
          criticalHullThreshold: this.criticalHullThreshold(combatantState),
          destructionChancePercent: 100,
        });
        this.destroyShip(combatantState);
        continue;
      }

      const criticalHullThreshold = this.criticalHullThreshold(combatantState);
      if (criticalHullThreshold <= 0 || combatantState.combatant.hull > criticalHullThreshold) {
        continue;
      }

      const destructionChancePercent = this.destructionChancePercent(
        combatantState.combatant,
        criticalHullThreshold,
      );
      if (!this.rollCriticalDestruction(destructionChancePercent, randomSource)) {
        continue;
      }

      roundSummary.destroyedShips.push({
        side: side.id,
        shipType: combatantState.combatant.type.type,
        unitKind: combatantState.kind,
        reason: 'criticalExplosion',
        hullBeforeCheck: combatantState.combatant.hull,
        criticalHullThreshold,
        destructionChancePercent,
      });
      this.destroyShip(combatantState);
    }
  }

  private destroyShip(combatantState: BattleCombatantState): void {
    combatantState.combatant.hull = 0;
    combatantState.combatant.shield = 0;
    combatantState.queuedWeapons = [];
  }

  private criticalHullThreshold(combatantState: BattleCombatantState): number {
    return combatantState.effectiveHullCapacity * (combatantState.effectiveCriticalThreshold / 100);
  }

  private destructionChancePercent(
    combatant: ShipInstance | DefenceInstance,
    criticalHullThreshold: number,
  ): number {
    if (criticalHullThreshold <= 0 || combatant.hull >= criticalHullThreshold) {
      return 0;
    }

    const rawChance = ((criticalHullThreshold - combatant.hull) / criticalHullThreshold) * 100;
    return Math.max(0, Math.min(100, Math.round(rawChance)));
  }

  private rollCriticalDestruction(
    destructionChancePercent: number,
    randomSource: BattleRandomSource,
  ): boolean {
    if (destructionChancePercent <= 0) {
      return false;
    }

    if (destructionChancePercent >= 100) {
      return true;
    }

    return this.nextRandomFloat(randomSource) < destructionChancePercent / 100;
  }

  private rollEvade(evasionChance: number, randomSource: BattleRandomSource): boolean {
    if (evasionChance <= 0) {
      return false;
    }

    if (evasionChance >= 1) {
      return true;
    }

    return this.nextRandomFloat(randomSource) < evasionChance;
  }

  private resolveTargetAvoidanceChance(
    weaponType: WeaponType,
    target: BattleCombatantState,
  ): number {
    if (weaponType !== WeaponType.BOMBARDMENT_WEAPONS) {
      return target.effectiveEvasionChance;
    }

    return target.kind === 'ship' ? 1 - BOMBARDMENT_SHIP_HIT_CHANCE : 0;
  }

  private refillRoundWeapons(side: BattleSideState): number {
    let weaponsCount = 0;

    for (const combatantState of side.combatants) {
      combatantState.hullDamagedThisRound = false;
      if (combatantState.combatant.hull <= 0) {
        combatantState.queuedWeapons = [];
        continue;
      }

      combatantState.queuedWeapons = this.expandCombatWeapons(
        combatantState.combatant,
        side.techModifiers,
      );
      weaponsCount += combatantState.queuedWeapons.length;
    }

    return weaponsCount;
  }

  private expandCombatWeapons(
    combatant: ShipInstance | DefenceInstance,
    techModifiers: BattleTechModifiers,
  ): BattleQueuedWeapon[] {
    const weapons: BattleQueuedWeapon[] = [];
    const delayedBombardmentWeapons: BattleQueuedWeapon[] = [];

    for (const weapon of combatant.type.weapons) {
      if (!COMBAT_WEAPON_TYPES.has(weapon.type)) {
        continue;
      }

      const shots = Math.max(0, Math.floor(weapon.shots));
      for (let shot = 0; shot < shots; shot += 1) {
        const target =
          weapon.type === WeaponType.BOMBARDMENT_WEAPONS ? delayedBombardmentWeapons : weapons;
        target.push({
          type: weapon.type,
          dmg: this.modifiedWeaponDamage(weapon.type, weapon.dmg, techModifiers),
        });
      }
    }

    return [...weapons, ...delayedBombardmentWeapons];
  }

  private modifiedWeaponDamage(
    weaponType: WeaponType,
    baseDamage: number,
    techModifiers: BattleTechModifiers,
  ): number {
    if (weaponType === WeaponType.BEAM) {
      return baseDamage * techModifiers.beamDamageMultiplier;
    }

    if (weaponType === WeaponType.MISSILE) {
      return baseDamage * techModifiers.missileDamageMultiplier;
    }

    if (weaponType === WeaponType.RAIL_GUN) {
      return baseDamage * techModifiers.railGunDamageMultiplier;
    }

    return baseDamage;
  }

  private expandPlanetaryBombInterceptionWeapons(
    defence: DefenceInstance,
    techModifiers: BattleTechModifiers,
  ): BattleQueuedWeapon[] {
    const weapons: BattleQueuedWeapon[] = [];

    for (const weapon of defence.type.weapons) {
      if (
        weapon.type !== WeaponType.BEAM &&
        weapon.type !== WeaponType.MISSILE &&
        weapon.type !== WeaponType.RAIL_GUN
      ) {
        continue;
      }

      const shots = Math.max(0, Math.floor(weapon.shots));
      for (let shot = 0; shot < shots; shot += 1) {
        weapons.push({
          type: weapon.type,
          dmg: this.modifiedWeaponDamage(weapon.type, weapon.dmg, techModifiers),
        });
      }
    }

    return weapons;
  }

  private selectRandomAliveDefenceCombatant(
    side: BattleSideState,
    randomSource: BattleRandomSource,
  ): BattleCombatantState | null {
    const aliveDefences = side.combatants.filter(
      (combatant) => combatant.kind === 'defence' && combatant.combatant.hull > 0,
    );
    if (aliveDefences.length <= 0) {
      return null;
    }

    return aliveDefences[this.randomIndex(aliveDefences.length, randomSource)] ?? null;
  }

  private selectRandomAliveBomb(
    bombs: DefenceInstance[],
    randomSource: BattleRandomSource,
  ): DefenceInstance | null {
    const aliveBombs = bombs.filter((bomb) => bomb.hull > 0);
    if (aliveBombs.length <= 0) {
      return null;
    }

    return aliveBombs[this.randomIndex(aliveBombs.length, randomSource)] ?? null;
  }

  private totalPlanetaryBombPayload(bomb: DefenceInstance): number {
    return bomb.type.weapons
      .filter((weapon) => weapon.type === WeaponType.ORBIT_TO_SURFACE_BOMB)
      .reduce(
        (sum, weapon) => sum + Math.max(0, weapon.dmg) * Math.max(0, Math.floor(weapon.shots)),
        0,
      );
  }

  private applyPlanetaryBombDamageToCombatant(
    target: BattleCombatantState,
    weaponDamage: number,
    _randomSource: BattleRandomSource,
  ): { damage: number; destroyed: boolean } {
    const shieldBefore = target.combatant.shield;
    const hullBefore = target.combatant.hull;
    const shieldDamage = Math.min(Math.max(0, shieldBefore), Math.max(0, weaponDamage));
    const spilloverDamage = Math.max(0, weaponDamage - shieldDamage) / 2;
    const hullDamage = Math.max(0, spilloverDamage - target.effectiveArmor);
    target.combatant.shield = Math.max(0, shieldBefore - shieldDamage);
    target.combatant.hull = Math.max(0, target.combatant.hull - hullDamage);
    if (hullDamage > 0) {
      target.hullDamagedThisRound = true;
    }

    return {
      damage: Math.max(0, hullBefore - target.combatant.hull),
      destroyed: target.combatant.hull <= 0,
    };
  }

  private applyWeaponDamageToBomb(
    bomb: DefenceInstance,
    weaponType: WeaponType,
    weaponDamage: number,
  ): { damage: number; destroyed: boolean } {
    const shieldBefore = bomb.shield;
    const hullBefore = bomb.hull;
    let shieldDamage = 0;
    let hullDamage = 0;

    if (weaponType === WeaponType.RAIL_GUN) {
      hullDamage = Math.max(0, weaponDamage);
    } else {
      shieldDamage = Math.min(Math.max(0, shieldBefore), Math.max(0, weaponDamage));
      const spilloverDamage = Math.max(0, weaponDamage - shieldDamage) / 2;
      const armourPenalty = bomb.type.armor * (weaponType === WeaponType.MISSILE ? 2 : 1);
      hullDamage = Math.max(0, spilloverDamage - armourPenalty);
      bomb.shield = Math.max(0, shieldBefore - shieldDamage);
    }

    bomb.hull = Math.max(0, bomb.hull - hullDamage);
    if (weaponType === WeaponType.RAIL_GUN) {
      bomb.shield = shieldBefore;
    }

    return {
      damage: Math.max(0, hullBefore - bomb.hull),
      destroyed: bomb.hull <= 0,
    };
  }

  private hasAliveDefences(side: BattleSideState): boolean {
    return side.combatants.some(
      (combatant) => combatant.kind === 'defence' && combatant.combatant.hull > 0,
    );
  }

  private canTargetCombatant(
    shooter: BattleCombatantState,
    target: BattleCombatantState,
    weaponType: WeaponType,
  ): boolean {
    if (shooter.kind === 'defence') {
      if (target.kind !== 'ship') {
        return false;
      }

      const shooterDefence = shooter.combatant as DefenceInstance;
      const targetShip = target.combatant as ShipInstance;

      if (shooterDefence.type.canShootToOrbit) {
        return true;
      }

      return (
        targetShip.type.hullClass === HullClass.SMALL &&
        targetShip.type.weapons.some((weapon) => weapon.type === WeaponType.BOMBARDMENT_WEAPONS)
      );
    }

    if (target.kind === 'defence') {
      return weaponType === WeaponType.BOMBARDMENT_WEAPONS;
    }

    return true;
  }

  private buildFleetSummary(
    side: BattleSideState,
    initialShips: ShipInstance[],
    initialDefences: DefenceInstance[],
  ): BattleFleetSummary {
    const ships = side.combatants
      .filter((combatant) => combatant.kind === 'ship')
      .map((combatant) => combatant.combatant as ShipInstance);
    const defences = side.combatants
      .filter((combatant) => combatant.kind === 'defence')
      .map((combatant) => combatant.combatant as DefenceInstance);
    const survivingShips = ships.filter((ship) => ship.hull > 0);
    const survivingDefences = defences.filter((defence) => defence.hull > 0);
    const destroyedShips = ships.filter((ship) => ship.hull <= 0);
    const destroyedDefences = defences.filter((defence) => defence.hull <= 0);

    return {
      label: side.label,
      initialShipCount: initialShips.length,
      initialDefenceCount: initialDefences.length,
      survivingShipCount: survivingShips.length,
      survivingDefenceCount: survivingDefences.length,
      destroyedShipCount: destroyedShips.length,
      destroyedDefenceCount: destroyedDefences.length,
      ships,
      defences,
      survivingShips,
      survivingDefences,
      destroyedShips,
      destroyedDefences,
      byType: this.buildShipTypeSummary(initialShips, ships),
      defencesByType: this.buildDefenceTypeSummary(initialDefences, defences),
    };
  }

  private buildShipTypeSummary(
    initialShips: ShipInstance[],
    finalShips: ShipInstance[],
  ): BattleShipTypeSummary[] {
    const order = new Map<ShipType, number>();
    initialShips.forEach((ship, index) => {
      if (!order.has(ship.type.type)) {
        order.set(ship.type.type, index);
      }
    });

    const stats = new Map<ShipType, BattleShipTypeSummary>();
    for (const ship of initialShips) {
      const current = stats.get(ship.type.type) ?? {
        shipType: ship.type.type,
        initial: 0,
        surviving: 0,
        destroyed: 0,
        survivingHull: 0,
        survivingShield: 0,
      };

      current.initial += 1;
      stats.set(ship.type.type, current);
    }

    for (const ship of finalShips) {
      const current = stats.get(ship.type.type);
      if (!current) {
        continue;
      }

      if (ship.hull > 0) {
        current.surviving += 1;
        current.survivingHull += ship.hull;
        current.survivingShield += ship.shield;
      } else {
        current.destroyed += 1;
      }
    }

    return [...stats.values()].sort((left, right) => {
      const leftOrder = order.get(left.shipType) ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = order.get(right.shipType) ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder;
    });
  }

  private buildDefenceTypeSummary(
    initialDefences: DefenceInstance[],
    finalDefences: DefenceInstance[],
  ): BattleDefenceTypeSummary[] {
    const order = new Map<DefenceType, number>();
    initialDefences.forEach((defence, index) => {
      if (!order.has(defence.type.type)) {
        order.set(defence.type.type, index);
      }
    });

    const stats = new Map<DefenceType, BattleDefenceTypeSummary>();
    for (const defence of initialDefences) {
      const current = stats.get(defence.type.type) ?? {
        defenceType: defence.type.type,
        initial: 0,
        surviving: 0,
        destroyed: 0,
        survivingHull: 0,
        survivingShield: 0,
      };

      current.initial += 1;
      stats.set(defence.type.type, current);
    }

    for (const defence of finalDefences) {
      const current = stats.get(defence.type.type);
      if (!current) {
        continue;
      }

      if (defence.hull > 0) {
        current.surviving += 1;
        current.survivingHull += defence.hull;
        current.survivingShield += defence.shield;
      } else {
        current.destroyed += 1;
      }
    }

    return [...stats.values()].sort((left, right) => {
      const leftOrder = order.get(left.defenceType) ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = order.get(right.defenceType) ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder;
    });
  }

  private resolveWinner(attacker: BattleFleetSummary, defender: BattleFleetSummary): BattleWinner {
    const attackerSurvivors = attacker.survivingShipCount + attacker.survivingDefenceCount;
    const defenderSurvivors = defender.survivingShipCount + defender.survivingDefenceCount;

    if (attackerSurvivors > 0 && defenderSurvivors === 0) {
      return 'Attacker';
    }

    if (defenderSurvivors > 0 && attackerSurvivors === 0) {
      return 'Defender';
    }

    return 'Draw';
  }

  private createReports(
    result: Omit<SpaceBattleResult, 'reports'>,
    reportContext: SpaceBattleReportContext,
    attackerPlayer: Player,
    defenderPlayer: Player,
  ): SpaceBattleReports {
    const title = this.createReportTitle(result, reportContext.sourceCoordinates);
    const rounds = this.roundReportLines(result, reportContext.shipSources);

    return {
      attacker: new FleetReport(
        {
          reportId: attackerPlayer.createReportId(),
          createdTurn: reportContext.createdTurn,
          title,
          sourceCoordinates: reportContext.sourceCoordinates ?? null,
          sourcePlanetName: reportContext.sourcePlanetName ?? null,
          sourceSystemName: reportContext.sourceSystemName ?? null,
          originCoordinates: reportContext.originCoordinates ?? null,
          originPlanetName: reportContext.originPlanetName ?? null,
          originSystemName: reportContext.originSystemName ?? null,
          senderPlayerName: defenderPlayer.playerName,
        },
        this.buildReportBody(result, 'attacker', rounds),
      ),
      defender: new FleetReport(
        {
          reportId: defenderPlayer.createReportId(),
          createdTurn: reportContext.createdTurn,
          title,
          sourceCoordinates: reportContext.sourceCoordinates ?? null,
          sourcePlanetName: reportContext.sourcePlanetName ?? null,
          sourceSystemName: reportContext.sourceSystemName ?? null,
          originCoordinates: reportContext.originCoordinates ?? null,
          originPlanetName: reportContext.originPlanetName ?? null,
          originSystemName: reportContext.originSystemName ?? null,
          senderPlayerName: attackerPlayer.playerName,
        },
        this.buildReportBody(result, 'defender', rounds),
      ),
    };
  }

  private buildReportBody(
    result: Omit<SpaceBattleResult, 'reports'>,
    perspective: BattleSideId,
    rounds: string[],
  ): string {
    const ownSide = perspective === 'attacker' ? result.attacker : result.defender;
    const enemySide = perspective === 'attacker' ? result.defender : result.attacker;
    const lines = [
      encodeRuntimeText('generated.battleReport.body.battleResult', {
        winner: encodeRuntimeText(`generated.battleReport.winners.${result.winner}`),
      }),
      encodeRuntimeText('generated.battleReport.body.perspective', { label: ownSide.label }),
      encodeRuntimeText('generated.battleReport.body.roundsFought', {
        rounds: result.roundsFought,
        maxRounds: result.maxRounds,
      }),
      encodeRuntimeText('generated.battleReport.body.ownShips', {
        label: ownSide.label,
        surviving: ownSide.survivingShipCount,
        initial: ownSide.initialShipCount,
        destroyed: ownSide.destroyedShipCount,
      }),
      encodeRuntimeText('generated.battleReport.body.ownDefences', {
        label: ownSide.label,
        surviving: ownSide.survivingDefenceCount,
        initial: ownSide.initialDefenceCount,
        destroyed: ownSide.destroyedDefenceCount,
      }),
      encodeRuntimeText('generated.battleReport.body.enemyShips', {
        label: enemySide.label,
        surviving: enemySide.survivingShipCount,
        initial: enemySide.initialShipCount,
        destroyed: enemySide.destroyedShipCount,
      }),
      encodeRuntimeText('generated.battleReport.body.enemyDefences', {
        label: enemySide.label,
        surviving: enemySide.survivingDefenceCount,
        initial: enemySide.initialDefenceCount,
        destroyed: enemySide.destroyedDefenceCount,
      }),
      encodeRuntimeText('generated.battleReport.body.ownShipLossesByType', {
        summary: this.formatTypeSummary(ownSide.byType, 'destroyed'),
      }),
      encodeRuntimeText('generated.battleReport.body.ownDefenceLossesByType', {
        summary: this.formatDefenceTypeSummary(ownSide.defencesByType, 'destroyed'),
      }),
      encodeRuntimeText('generated.battleReport.body.enemyShipLossesByType', {
        summary: this.formatTypeSummary(enemySide.byType, 'destroyed'),
      }),
      encodeRuntimeText('generated.battleReport.body.enemyDefenceLossesByType', {
        summary: this.formatDefenceTypeSummary(enemySide.defencesByType, 'destroyed'),
      }),
      encodeRuntimeText('generated.battleReport.body.ownSurvivorsByType', {
        summary: this.formatTypeSummary(ownSide.byType, 'surviving'),
      }),
      encodeRuntimeText('generated.battleReport.body.ownDefenceSurvivorsByType', {
        summary: this.formatDefenceTypeSummary(ownSide.defencesByType, 'surviving'),
      }),
      encodeRuntimeText('generated.battleReport.body.enemySurvivorsByType', {
        summary: this.formatTypeSummary(enemySide.byType, 'surviving'),
      }),
      encodeRuntimeText('generated.battleReport.body.enemyDefenceSurvivorsByType', {
        summary: this.formatDefenceTypeSummary(enemySide.defencesByType, 'surviving'),
      }),
      encodeRuntimeText('generated.battleReport.body.roundSummaries'),
    ];

    return [...lines, ...rounds].join('\n');
  }

  private roundReportLines(
    result: Omit<SpaceBattleResult, 'reports'>,
    sources: SpaceBattleReportContext['shipSources'],
  ): string[] {
    const lines: string[] = [];
    // The encounter gives survivors of each type to the first force first.
    // Charge casualties in reverse order, keeping counts across rounds.
    const pools = {
      attacker: sources?.attacker?.map(s => ({ label: s.label, ships: new Map(s.ships) })) ?? [],
      defender: sources?.defender?.map(s => ({ label: s.label, ships: new Map(s.ships) })) ?? [],
    };
    for (const round of result.roundSummaries) {
      lines.push(encodeRuntimeText('generated.battleReport.body.roundFire', {
        round: round.roundNumber,
        attackerLabel: result.attacker.label, attackerShots: round.attackerShots,
        defenderLabel: result.defender.label, defenderShots: round.defenderShots,
      }));
      for (const side of ['attacker', 'defender'] as const) {
        const destroyed = round.destroyedShips.filter(entry => entry.side === side);
        const pool = pools[side];
        const byOwner = new Map<string, BattleDestroyedShipSummary[]>();
        for (const entry of pool) byOwner.set(entry.label, []);
        if (!pool.length) byOwner.set(result[side].label, []);
        for (const loss of destroyed) {
          let label = result[side].label;
          if (loss.unitKind === 'ship') {
            const type = loss.shipType as ShipType;
            for (let i = pool.length - 1; i >= 0; i--) {
              const remaining = pool[i].ships.get(type) ?? 0;
              if (remaining === 0) continue;
              label = pool[i].label;
              pool[i].ships.set(type, remaining - 1);
              break;
            }
          }
          if (!byOwner.has(label)) byOwner.set(label, []);
          byOwner.get(label)!.push(loss);
        }
        for (const [label, losses] of byOwner) {
          const ships = losses.filter(entry => entry.unitKind === 'ship');
          const defences = losses.filter(entry => entry.unitKind === 'defence');
          lines.push(encodeRuntimeText('generated.battleReport.body.roundLosses', {
            round: round.roundNumber, label, ships: ships.length,
            types: this.roundLossTypes(ships), defences: defences.length,
            defenceTypes: this.roundLossTypes(defences),
          }));
        }
      }
      if (round.planetaryBombActions.length > 0) {
        lines.push(
          encodeRuntimeText('generated.battleReport.body.planetaryBombs', {
            summary: this.formatPlanetaryBombRoundSummary(round.planetaryBombActions),
          }),
        );
      }
    }

    if (result.roundSummaries.length === 0) {
      lines.push(encodeRuntimeText('generated.battleReport.body.noRounds'));
    }

    return lines;
  }

  private createReportTitle(
    result: Omit<SpaceBattleResult, 'reports'>,
    coordinates: ReportCoordinates | null | undefined,
  ): string {
    if (coordinates) {
      return encodeRuntimeText('generated.battleReport.titles.coordinates', {
        x: coordinates.x,
        y: coordinates.y,
        z: coordinates.z,
      });
    }

    return encodeRuntimeText('generated.battleReport.titles.versus', {
      attacker: result.attacker.label,
      defender: result.defender.label,
    });
  }

  private formatTypeSummary(
    summaries: BattleShipTypeSummary[],
    key: 'surviving' | 'destroyed',
  ): string {
    const filtered = summaries
      .filter((summary) => summary[key] > 0)
      .map((summary) => `${summary.shipType} x${summary[key]}`);

    return filtered.length > 0 ? filtered.join(', ') : encodeRuntimeText('generated.shared.none');
  }

  private formatDefenceTypeSummary(
    summaries: BattleDefenceTypeSummary[],
    key: 'surviving' | 'destroyed',
  ): string {
    const filtered = summaries
      .filter((summary) => summary[key] > 0)
      .map((summary) => `${summary.defenceType} x${summary[key]}`);

    return filtered.length > 0 ? filtered.join(', ') : encodeRuntimeText('generated.shared.none');
  }

  private roundLossTypes(losses: BattleDestroyedShipSummary[]): string {
    const counts = new Map<BattleUnitType, number>();
    for (const { shipType } of losses) counts.set(shipType, (counts.get(shipType) ?? 0) + 1);
    return counts.size ? ' (' + Array.from(counts, ([type, count]) => type + ' × ' + count).join(', ') + ')' : '';
  }

  private formatPlanetaryBombRoundSummary(actions: BattlePlanetaryBombActionSummary[]): string {
    const launched = actions.length;
    const activated = actions.filter((action) => action.activated).length;
    const intercepted = actions.filter((action) => action.intercepted).length;
    const lost = actions.filter((action) => action.bombHullAfter <= 0).length;
    const totalDamage = actions.reduce((sum, action) => sum + action.damage, 0);
    return encodeRuntimeText('generated.battleReport.body.planetaryBombSummary', {
      launched,
      activated,
      intercepted,
      lost,
      damage: totalDamage,
    });
  }

  private hasAliveShips(side: BattleSideState): boolean {
    return side.combatants.some((combatant) => combatant.combatant.hull > 0);
  }

  private countAliveShips(side: BattleSideState): number {
    return side.combatants.filter((combatant) => combatant.combatant.hull > 0).length;
  }

  private shuffle<T>(items: T[], randomSource: BattleRandomSource): void {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const targetIndex = Math.floor(this.nextRandomFloat(randomSource) * (index + 1));
      [items[index], items[targetIndex]] = [items[targetIndex], items[index]];
    }
  }

  private randomIndex(length: number, randomSource: BattleRandomSource): number {
    if (length <= 1) {
      return 0;
    }

    return Math.min(length - 1, Math.floor(this.nextRandomFloat(randomSource) * length));
  }

  private nextRandomFloat(randomSource: BattleRandomSource): number {
    const raw = randomSource.nextFloat();
    if (!Number.isFinite(raw)) {
      return 0;
    }

    return Math.min(0.999999999999, Math.max(0, raw));
  }
}
