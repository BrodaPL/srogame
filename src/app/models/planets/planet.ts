import { BuildingType } from '../enums/building-type';
import { BuildingBlueprintsFactory } from '../../factories/building-blueprints.factory';
import { Fleet } from '../fleets/fleet';
import { ManyShips } from '../fleets/many-ships';
import { PlanetType } from '../enums/planet-type';
import { ResourcesPack } from '../resources-pack';
import { SolarSystem } from './solar-system';
import { PlanetaryParameters } from './planetary-parameters';
import { PlanetImageHelper } from './planet-image-helper';
import { ManyDefences } from '../defences/many-defences';
import { EspionageReportData } from '../reports/espionage-report-data';
import { BuildingQueueEntry } from '../buildings/building-queue-entry';
import { ShipyardQueueEntry } from '../fleets/shipyard-queue-entry';
import { TechnologyQueueEntry } from '../tech/technology-queue-entry';
import { ResearchHelperFor } from '../tech/research-helper-for';
import { calculateJumpGateCapacity } from '../jump-gates/jump-gate-capacity';
import { calculateTradePortCapacity } from '../trade/trade-port-capacity';
import {
  calculateSensorPhalanxActiveScanRange,
  calculateSensorPhalanxNormalRange,
  calculateSensorPhalanxScansPerTurn
} from '../sensor-phalanx/sensor-phalanx';
import type { TradePortOffer } from '../trade/trade-port-offer';
import { resolveFusionReactorOperation, type FusionReactorOperation } from './fusion-reactor-operation';
import {
  createRandomPlanetImageVariant,
  DEFAULT_PLANET_IMAGE_VARIANT,
  type PlanetImageVariant
} from './planet-image-variant';

type ModifierKey = keyof Omit<PlanetaryParameters, 'copy'>;
type BalancedModifierKey =
  | 'metalModifier'
  | 'crystalModifier'
  | 'deuteriumModifier'
  | 'energyModifierRES'
  | 'energyModifierNuclear'
  | 'scienceModifier'
  | 'industryModifier';

type ModifierRange = {
  min: number;
  max: number;
};

export class PlanetBasicInfo {
  constructor(
    public name: string,
    public type: PlanetType,
    public colonizationDifficulty: number,
    public order: number,
    public solarSystem: SolarSystem,
    public image: string,
    public baseSize: number,
    public terraformerSizeBonus = 0,
    public iv: PlanetImageVariant = [...DEFAULT_PLANET_IMAGE_VARIANT]
  ) {}

  public get size(): number {
    return this.baseSize + this.terraformerSizeBonus;
  }
}

export class PlanetInfo {
  constructor(
    public ownerId: number | null,
    public planetaryParameters: PlanetaryParameters
  ) {}
}

// rBDSFTQ stands for Resources, Buildings, Defences, Ships, Fleets, Technology, Queues.
export class rBDSFTQ {
  constructor(
    public resources: ResourcesPack,
    public buildingsLevels: Map<BuildingType, number>,
    public buildingsCurrentPowerConsumption: Map<BuildingType, number>,
    public fusionReactorSelectedStage: number | null,
    public buildingsCurrentStructuralPoints: Map<BuildingType, number>,
    public defences: ManyDefences,
    public ships: ManyShips,
    public currentResearchQueue: TechnologyQueueEntry | null,
    public researchHelperFor: ResearchHelperFor | null,
    public buildingQueue: BuildingQueueEntry[],
    public shipyardQueue: ShipyardQueueEntry[],
    public fleets: Fleet[],
    public spaceDebris: ResourcesPack,
    public tradePortOffers: TradePortOffer[] = [],
    public sensorPhalanxScansUsedTurn: number | null = null,
    public sensorPhalanxScansUsed = 0,
    public sensorPhalanxKnownIncomingFleetIds: number[] = [],
    public droneIndustryPercent = 100
  ) {}
}

export class Planet {
  private static buildingBlueprints = BuildingBlueprintsFactory.fromDefaultJson();
  private static readonly BALANCED_MODIFIER_KEYS: BalancedModifierKey[] = [
    'metalModifier',
    'crystalModifier',
    'deuteriumModifier',
    'energyModifierRES',
    'energyModifierNuclear',
    'scienceModifier',
    'industryModifier'
  ];
  private static readonly TERRAFORMER_AFFECTED_PARAMETER_KEYS: Array<
    keyof Pick<
      PlanetaryParameters,
      'metalModifier'
      | 'crystalModifier'
      | 'deuteriumModifier'
      | 'scienceModifier'
      | 'industryModifier'
    >
  > = [
    'metalModifier',
    'crystalModifier',
    'deuteriumModifier',
    'scienceModifier',
    'industryModifier'
  ];

  public static createStartingPlanet(
    name: string,
    order: number,
    solarSystem: SolarSystem,
    ownerId: number | null = null
  ): Planet {
    const type = Planet.randomStartingPlanetType();
    const colonizationRange = Planet.colonizationDifficultyRangeFor(type);
    const size = 150;

    return new Planet(
      new PlanetBasicInfo(
        name,
        type,
        Planet.randomInt(colonizationRange.min, colonizationRange.max),
        order,
        solarSystem,
        PlanetImageHelper.getPlanetImage(type, size),
        size,
        0,
        createRandomPlanetImageVariant(type, size)
      ),
      new PlanetInfo(
        ownerId,
        new PlanetaryParameters(
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1
        )
      ),
      new rBDSFTQ(
        new ResourcesPack(0, 0, 0),
        new Map<BuildingType, number>(),
        new Map<BuildingType, number>(),
        null,
        new Map<BuildingType, number>(),
        ManyDefences.empty(),
        ManyShips.empty(),
        null,
        null,
        [],
        [],
        [],
        new ResourcesPack(0, 0, 0),
        []
      ),
      new Map<number, EspionageReportData>()
    );
  }

  public static createRandomEmpty(
    name: string,
    order: number,
    solarSystem: SolarSystem,
    ownerId: number | null = null,
    forcedType?: PlanetType
  ): Planet {
    const type = forcedType ?? Planet.randomPlanetType();
    const modifierRanges = Planet.modifierRangesFor(type);
    const colonizationRange = Planet.colonizationDifficultyRangeFor(type);
    const size = Planet.randomInt(90, 200);
    const difficulty = Planet.randomInt(colonizationRange.min, colonizationRange.max);
    const rolledParameters = new PlanetaryParameters(
      Planet.randomFloat(modifierRanges.metalModifier.min, modifierRanges.metalModifier.max),
      Planet.randomFloat(modifierRanges.crystalModifier.min, modifierRanges.crystalModifier.max),
      Planet.randomFloat(modifierRanges.deuteriumModifier.min, modifierRanges.deuteriumModifier.max),
      Planet.randomFloat(modifierRanges.energyModifierRES.min, modifierRanges.energyModifierRES.max),
      Planet.randomFloat(modifierRanges.energyModifierNuclear.min, modifierRanges.energyModifierNuclear.max),
      Planet.randomFloat(modifierRanges.scienceModifier.min, modifierRanges.scienceModifier.max),
      Planet.randomFloat(modifierRanges.industryModifier.min, modifierRanges.industryModifier.max),
      Planet.randomSteppedFloat(modifierRanges.anomaliesAndNoise.min, modifierRanges.anomaliesAndNoise.max, 0.05),
      Planet.randomSteppedFloat(modifierRanges.hyperspaceParameters.min, modifierRanges.hyperspaceParameters.max, 0.05)
    );
    const finalParameters = Planet.applyDifficultyBonusToRolledParameters(type, difficulty, rolledParameters);

    return new Planet(
      new PlanetBasicInfo(
        name,
        type,
        difficulty,
        order,
        solarSystem,
        PlanetImageHelper.getPlanetImage(type, size),
        size,
        0,
        createRandomPlanetImageVariant(type, size)
      ),
      new PlanetInfo(ownerId, finalParameters),
      new rBDSFTQ(
        new ResourcesPack(0, 0, 0),
        new Map<BuildingType, number>(),
        new Map<BuildingType, number>(),
        null,
        new Map<BuildingType, number>(),
        ManyDefences.empty(),
        ManyShips.empty(),
        null,
        null,
        [],
        [],
        [],
        new ResourcesPack(0, 0, 0),
        []
      ),
      new Map<number, EspionageReportData>()
    );
  }

  public static applyDifficultyBonusToRolledParameters(
    type: PlanetType,
    difficulty: number,
    rolledParameters: PlanetaryParameters
  ): PlanetaryParameters {
    const result = rolledParameters.copy();
    if (type === PlanetType.ASTEROIDS) {
      return result;
    }

    const normalizedDifficulty = Number.isFinite(difficulty) ? Math.max(0, Math.floor(difficulty)) : 0;
    const difficultyBonusPoints = Math.max(0, (normalizedDifficulty * normalizedDifficulty) - 1);
    if (difficultyBonusPoints <= 0) {
      return result;
    }

    if (Planet.areBalancedModifiersNearNeutral(result)) {
      const perStatBonusPoints = Math.floor(difficultyBonusPoints / Planet.BALANCED_MODIFIER_KEYS.length);
      const equalizedModifier = Planet.roundModifier(1 + (perStatBonusPoints / 100));
      for (const key of Planet.BALANCED_MODIFIER_KEYS) {
        result[key] = equalizedModifier;
      }
      return result;
    }

    const splitRatio = 0.1 + (Math.random() * 0.8);
    let bonusToPositive = difficultyBonusPoints * splitRatio;
    let bonusToNegative = difficultyBonusPoints - bonusToPositive;

    const positiveWeights = Planet.collectPositiveWeights(result);
    const negativeWeights = Planet.collectNegativeWeights(result);

    if (positiveWeights.total <= 0) {
      bonusToNegative += bonusToPositive;
      bonusToPositive = 0;
    }

    if (negativeWeights.total <= 0) {
      bonusToPositive += bonusToNegative;
      bonusToNegative = 0;
    }

    Planet.applyWeightedBonus(result, positiveWeights.entries, positiveWeights.total, bonusToPositive);
    Planet.applyWeightedBonus(result, negativeWeights.entries, negativeWeights.total, bonusToNegative);

    for (const key of Planet.BALANCED_MODIFIER_KEYS) {
      result[key] = Planet.roundModifier(result[key]);
    }

    return result;
  }

  constructor(
    public basicInfo: PlanetBasicInfo,
    public info: PlanetInfo,
    public rBDSFTQ: rBDSFTQ,
    lastReportData: Map<number, EspionageReportData>
  ) {
    this._lastReportData = lastReportData;
  }

  private _lastReportData: Map<number, EspionageReportData>;

  public get lastReportData(): Map<number, EspionageReportData> {
    return this._lastReportData;
  }

  public set lastReportData(value: Map<number, EspionageReportData>) {
    this._lastReportData = value;
  }

  public getBuildingLevel(type: BuildingType): number {
    return this.rBDSFTQ.buildingsLevels.get(type) ?? 0;
  }

  public setBuildingLevel(type: BuildingType, level: number): void {
    const previousLevel = this.getBuildingLevel(type);
    const previousMaxStructuralPoints = this.getMaxBuildingStructuralPoints(type);
    const previousTerraformerSizeBonus = type === BuildingType.TERRAFORMER
      ? this.basicInfo.terraformerSizeBonus
      : 0;
    const normalized = Math.max(0, Math.floor(level));
    if (normalized === 0) {
      this.rBDSFTQ.buildingsLevels.delete(type);
      this.rBDSFTQ.buildingsCurrentPowerConsumption.delete(type);
      this.rBDSFTQ.buildingsCurrentStructuralPoints.delete(type);
      this.normalizeTerraformerSizeBonus(type, previousTerraformerSizeBonus, normalized);
      return;
    }

    this.rBDSFTQ.buildingsLevels.set(type, normalized);
    this.normalizeCurrentPowerConsumption(type);
    this.normalizeFusionReactorSelectedStage(type, previousLevel, normalized);
    this.normalizeCurrentStructuralPoints(type, previousLevel, previousMaxStructuralPoints);
    this.normalizeTerraformerSizeBonus(type, previousTerraformerSizeBonus, normalized);
  }

  public addBuildingLevel(type: BuildingType, delta = 1): number {
    const next = this.getBuildingLevel(type) + delta;
    this.setBuildingLevel(type, next);
    return this.getBuildingLevel(type);
  }

  public normalizeBuildingQueueProgress(): void {
    for (const entry of this.rBDSFTQ.buildingQueue) {
      const requiredPower = this.getBuildingQueueEntryRequiredIndustryPower(entry.buildingType, entry.nextLevel);
      const normalizedInvested = Number.isFinite(entry.investedIndustryPower)
        ? Math.max(0, Math.floor(entry.investedIndustryPower))
        : 0;
      entry.investedIndustryPower = Math.min(requiredPower, normalizedInvested);
    }
  }

  public getCurrentBuildingPowerConsumption(type: BuildingType): number {
    const max = this.getMaxBuildingPowerConsumption(type);
    if (max <= 0) {
      return 0;
    }

    const stored = this.rBDSFTQ.buildingsCurrentPowerConsumption.get(type);
    if (stored === undefined || !Number.isFinite(stored)) {
      return max;
    }

    return Math.min(max, Math.max(0, stored));
  }

  public setCurrentBuildingPowerConsumption(type: BuildingType, value: number): number {
    const max = this.getMaxBuildingPowerConsumption(type);
    if (max <= 0) {
      this.rBDSFTQ.buildingsCurrentPowerConsumption.delete(type);
      return 0;
    }

    const normalizedValue = Number.isFinite(value) ? value : max;
    const clamped = Math.min(max, Math.max(0, normalizedValue));
    this.rBDSFTQ.buildingsCurrentPowerConsumption.set(type, clamped);
    return clamped;
  }

  public getMaxBuildingPowerConsumption(type: BuildingType): number {
    const level = this.getBuildingLevel(type);
    if (level <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint) {
      return 0;
    }

    const powerPerLevel = blueprint.powerConsumption ?? 0;
    if (powerPerLevel <= 0) {
      return 0;
    }

    return level * powerPerLevel;
  }

  public getFusionReactorSelectedStage(): number {
    const maxStage = this.getMaxFusionReactorStage();
    if (maxStage <= 0) {
      return 0;
    }

    const stored = this.rBDSFTQ.fusionReactorSelectedStage;
    if (stored === null || stored === undefined || !Number.isFinite(stored)) {
      return maxStage;
    }

    return Math.min(maxStage, Math.max(0, Math.floor(stored)));
  }

  public setFusionReactorSelectedStage(stage: number): number {
    const maxStage = this.getMaxFusionReactorStage();
    if (maxStage <= 0) {
      this.rBDSFTQ.fusionReactorSelectedStage = null;
      return 0;
    }

    const normalizedStage = Number.isFinite(stage) ? Math.floor(stage) : maxStage;
    const clamped = Math.min(maxStage, Math.max(0, normalizedStage));
    this.rBDSFTQ.fusionReactorSelectedStage = clamped;
    return clamped;
  }

  public getMaxFusionReactorStage(): number {
    return Math.max(0, this.getBuildingLevel(BuildingType.FUSION_REACTOR));
  }

  public resolveFusionReactorOperation(
    adaptiveTechnologyLevel: number,
    energyTechnologyLevel: number
  ): FusionReactorOperation {
    const structuralUtilization = this.getBuildingStructuralUtilization(BuildingType.FUSION_REACTOR);
    let otherEnergyUsed = 0;
    for (const [buildingType, level] of this.rBDSFTQ.buildingsLevels.entries()) {
      if (buildingType === BuildingType.FUSION_REACTOR || level <= 0) {
        continue;
      }

      otherEnergyUsed += this.getCurrentBuildingPowerConsumption(buildingType);
    }

    return resolveFusionReactorOperation({
      selectedStage: this.getFusionReactorSelectedStage(),
      maxStage: this.getMaxFusionReactorStage(),
      structuralUtilization,
      energyTechnologyLevel,
      adaptiveTechnologyLevel,
      solarProduction: this.getBuildingProductionValue1(BuildingType.SOLAR_WIND_GEOTHERMAL),
      nuclearProduction: this.getBuildingProductionValue1(BuildingType.NUCLEAR_PLANT),
      otherEnergyUsed,
      energyModifierRES: this.info.planetaryParameters.energyModifierRES,
      energyModifierNuclear: this.info.planetaryParameters.energyModifierNuclear,
      deuteriumSynthesizerProduction: this.getBuildingProductionValue1(BuildingType.DEUTERIUM_SYNTHESIZER),
      deuteriumModifier: this.getEffectivePlanetaryParameters().deuteriumModifier,
      fusionPowerAtStage: (stage) => this.getFusionReactorRawProductionValue1(stage),
      fusionDeuteriumAtStage: (stage) => this.getFusionReactorRawProductionValue2(stage)
    });
  }

  public getBuildingProductionValue1(type: BuildingType): number {
    const baseProduction = this.getRawBuildingProductionValue1(type);
    if (baseProduction <= 0) {
      return 0;
    }

    return Math.floor(baseProduction * this.getBuildingEffectiveness(type));
  }

  public getBuildingProductionValue1Exact(type: BuildingType): number {
    const baseProduction = this.getRawBuildingProductionValue1(type);
    if (baseProduction <= 0) {
      return 0;
    }

    return baseProduction * this.getBuildingEffectiveness(type);
  }

  public getBuildingProductionValue2(type: BuildingType): number {
    const baseProduction = this.getRawBuildingProductionValue2(type);
    if (baseProduction <= 0) {
      return 0;
    }

    return Math.floor(baseProduction * this.getBuildingEffectiveness(type));
  }

  public getBuildingProductionValue3(type: BuildingType): number {
    const baseProduction = this.getRawBuildingProductionValue3(type);
    if (baseProduction <= 0) {
      return 0;
    }

    return Math.floor(baseProduction * this.getBuildingEffectiveness(type));
  }

  public getBuildingEffectiveness(type: BuildingType): number {
    return this.getBuildingPowerUtilization(type) * this.getBuildingStructuralUtilization(type);
  }

  public getJumpGateCapacity(hyperspaceTechnologyLevel: number): number {
    return calculateJumpGateCapacity(
      this.getBuildingLevel(BuildingType.JUMP_GATE),
      this.info.planetaryParameters.hyperspaceParameters,
      hyperspaceTechnologyLevel,
      this.getBuildingEffectiveness(BuildingType.JUMP_GATE)
    );
  }

  public getTradePortCapacity(
    hyperspaceTechnologyLevel: number,
    gravitonTechnologyLevel: number
  ): number {
    return calculateTradePortCapacity(
      this.getBuildingLevel(BuildingType.INTERSTELLAR_TRADE_PORT),
      this.info.planetaryParameters.hyperspaceParameters,
      hyperspaceTechnologyLevel,
      gravitonTechnologyLevel,
      this.getBuildingLevel(BuildingType.JUMP_GATE),
      this.getBuildingEffectiveness(BuildingType.INTERSTELLAR_TRADE_PORT)
    );
  }

  public getSensorPhalanxNormalRange(): number {
    return calculateSensorPhalanxNormalRange(
      this.getRawBuildingProductionValue1(BuildingType.SENSOR_PHALANX),
      this.info.planetaryParameters.anomaliesAndNoise,
      this.getBuildingEffectiveness(BuildingType.SENSOR_PHALANX)
    );
  }

  public getSensorPhalanxActiveScanRange(): number {
    return calculateSensorPhalanxActiveScanRange(this.getSensorPhalanxNormalRange());
  }

  public getSensorPhalanxScanCost(): number {
    return this.getRawBuildingProductionValue2(BuildingType.SENSOR_PHALANX);
  }

  public getSensorPhalanxScansPerTurn(): number {
    return calculateSensorPhalanxScansPerTurn(
      this.getBuildingLevel(BuildingType.SENSOR_PHALANX),
      this.getBuildingEffectiveness(BuildingType.SENSOR_PHALANX)
    );
  }

  public synchronizeSensorPhalanxTurn(currentTurn: number): void {
    const normalizedTurn = Number.isFinite(currentTurn) ? Math.floor(currentTurn) : 0;
    if (this.rBDSFTQ.sensorPhalanxScansUsedTurn === normalizedTurn) {
      return;
    }

    this.rBDSFTQ.sensorPhalanxScansUsedTurn = normalizedTurn;
    this.rBDSFTQ.sensorPhalanxScansUsed = 0;
  }

  public getRemainingSensorPhalanxScans(currentTurn: number): number {
    this.synchronizeSensorPhalanxTurn(currentTurn);
    return Math.max(0, this.getSensorPhalanxScansPerTurn() - this.rBDSFTQ.sensorPhalanxScansUsed);
  }

  public consumeSensorPhalanxScan(currentTurn: number): boolean {
    this.synchronizeSensorPhalanxTurn(currentTurn);
    if (this.getRemainingSensorPhalanxScans(currentTurn) <= 0) {
      return false;
    }

    this.rBDSFTQ.sensorPhalanxScansUsed += 1;
    return true;
  }

  public getBuildingPowerUtilization(type: BuildingType): number {
    const max = this.getMaxBuildingPowerConsumption(type);
    if (max <= 0) {
      return 1;
    }

    const current = this.getCurrentBuildingPowerConsumption(type);
    if (!Number.isFinite(current) || current <= 0) {
      return 0;
    }

    return Math.min(1, Math.max(0, current / max));
  }

  public getBuildingStructuralUtilization(type: BuildingType): number {
    const level = this.getBuildingLevel(type);
    if (level <= 0) {
      return 0;
    }

    const max = this.getMaxBuildingStructuralPoints(type);
    if (max <= 0) {
      return 1;
    }

    const current = this.getCurrentBuildingStructuralPoints(type);
    const ratio = Number.isFinite(current) && current > 0 ? current / max : 0;
    return Math.min(1, Math.max(this.getBuildingMinimumStructuralUtilization(type), ratio));
  }

  public getBuildingMinimumStructuralUtilization(type: BuildingType): number {
    if (
      type === BuildingType.JUMP_GATE
      || type === BuildingType.SENSOR_PHALANX
      || type === BuildingType.BOMB_DEPOT
    ) {
      return 0;
    }

    return Math.min(1, 0.02 + (this.getBuildingLevel(BuildingType.BUNKER_NETWORK) * 0.01));
  }

  public getCurrentBuildingStructuralPoints(type: BuildingType): number {
    const max = this.getMaxBuildingStructuralPoints(type);
    if (max <= 0) {
      return 0;
    }

    const stored = this.rBDSFTQ.buildingsCurrentStructuralPoints.get(type);
    if (stored === undefined || !Number.isFinite(stored)) {
      return max;
    }

    return Math.min(max, Math.max(0, stored));
  }

  public setCurrentBuildingStructuralPoints(type: BuildingType, value: number): number {
    const max = this.getMaxBuildingStructuralPoints(type);
    if (max <= 0) {
      this.rBDSFTQ.buildingsCurrentStructuralPoints.delete(type);
      return 0;
    }

    const normalizedValue = Number.isFinite(value) ? value : max;
    const clamped = Math.min(max, Math.max(0, Math.floor(normalizedValue)));
    this.rBDSFTQ.buildingsCurrentStructuralPoints.set(type, clamped);
    return clamped;
  }

  public getMaxBuildingStructuralPoints(type: BuildingType): number {
    const level = this.getBuildingLevel(type);
    if (level <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint) {
      return 0;
    }

    const cost = blueprint.getCostForLevel(level);
    return Math.max(
      0,
      Math.floor((cost.metal * 2) + cost.crystal + Math.floor(cost.deuterium * 0.5))
    );
  }

  public applyBuildingStructuralDamage(type: BuildingType, rawDamage: number): number {
    const level = this.getBuildingLevel(type);
    if (level <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint) {
      return 0;
    }

    const normalizedRawDamage = Number.isFinite(rawDamage) ? rawDamage : 0;
    const reducedDamage = Math.max(0, normalizedRawDamage - Math.max(0, blueprint.armor));
    const appliedDamage = Math.max(0, Math.floor(reducedDamage * Math.max(0, blueprint.damageMultiplier)));
    if (appliedDamage <= 0) {
      return 0;
    }

    const current = this.getCurrentBuildingStructuralPoints(type);
    const next = Math.max(0, current - appliedDamage);
    this.setCurrentBuildingStructuralPoints(type, next);
    return current - next;
  }

  public repairBuildingStructuralPoints(type: BuildingType, amount: number): number {
    const max = this.getMaxBuildingStructuralPoints(type);
    if (max <= 0) {
      return 0;
    }

    const current = this.getCurrentBuildingStructuralPoints(type);
    if (current >= max) {
      return 0;
    }

    const normalizedAmount = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
    if (normalizedAmount <= 0) {
      return 0;
    }

    const next = Math.min(max, current + normalizedAmount);
    this.setCurrentBuildingStructuralPoints(type, next);
    return next - current;
  }

  public getMetalGain(adaptiveTechnologyLevel: number): number {
    const parameters = this.getEffectivePlanetaryParameters();
    const gain = this.getBuildingProductionValue1(BuildingType.METAL_MINE)
      * Planet.adaptiveTechnologyMultiplier(adaptiveTechnologyLevel)
      * parameters.metalModifier;
    return Number.isFinite(gain) ? Math.floor(gain) : 0;
  }

  public getCrystalGain(adaptiveTechnologyLevel: number): number {
    const parameters = this.getEffectivePlanetaryParameters();
    const gain = this.getBuildingProductionValue1(BuildingType.CRYSTAL_MINE)
      * Planet.adaptiveTechnologyMultiplier(adaptiveTechnologyLevel)
      * parameters.crystalModifier;
    return Number.isFinite(gain) ? Math.floor(gain) : 0;
  }

  public getGrossDeuteriumGain(adaptiveTechnologyLevel: number): number {
    const parameters = this.getEffectivePlanetaryParameters();
    const gain = this.getBuildingProductionValue1(BuildingType.DEUTERIUM_SYNTHESIZER)
      * Planet.adaptiveTechnologyMultiplier(adaptiveTechnologyLevel)
      * parameters.deuteriumModifier;
    return Number.isFinite(gain) ? Math.floor(gain) : 0;
  }

  public getDeuteriumGain(adaptiveTechnologyLevel: number): number {
    return this.getGrossDeuteriumGain(adaptiveTechnologyLevel);
  }

  public getEffectivePlanetaryParameters(): PlanetaryParameters {
    const effective = this.info.planetaryParameters.copy();
    const terraformerPenaltyReduction = this.getTerraformerPenaltyReduction();
    if (terraformerPenaltyReduction <= 0) {
      return effective;
    }

    for (const key of Planet.TERRAFORMER_AFFECTED_PARAMETER_KEYS) {
      const currentValue = effective[key];
      effective[key] = currentValue >= 1
        ? currentValue
        : Math.min(1, currentValue + terraformerPenaltyReduction);
    }

    return effective;
  }

  public getTerraformerPenaltyReduction(): number {
    const terraformerLevel = this.getBuildingLevel(BuildingType.TERRAFORMER);
    if (terraformerLevel <= 0) {
      return 0;
    }

    const buildingEffectiveness = this.getBuildingPowerUtilization(BuildingType.TERRAFORMER)
      * this.getBuildingStructuralUtilization(BuildingType.TERRAFORMER);
    return Math.max(0, (terraformerLevel * buildingEffectiveness) / 100);
  }

  private getRawBuildingProductionValue1(type: BuildingType): number {
    const level = this.getBuildingLevel(type);
    if (level <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint) {
      return 0;
    }

    const value = blueprint.production1[level - 1];
    return Number.isFinite(value) ? value : 0;
  }

  private getRawBuildingProductionValue2(type: BuildingType): number {
    const level = this.getBuildingLevel(type);
    if (level <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint) {
      return 0;
    }

    const production = blueprint.production2[level - 1];
    return Number.isFinite(production) ? production : 0;
  }

  private getRawBuildingProductionValue3(type: BuildingType): number {
    const level = this.getBuildingLevel(type);
    if (level <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint) {
      return 0;
    }

    const production = blueprint.production3[level - 1];
    return Number.isFinite(production) ? production : 0;
  }

  private getFusionReactorRawProductionValue1(stage: number): number {
    return this.getRawBuildingStageProductionValue(BuildingType.FUSION_REACTOR, stage, 'production1');
  }

  private getFusionReactorRawProductionValue2(stage: number): number {
    return this.getRawBuildingStageProductionValue(BuildingType.FUSION_REACTOR, stage, 'production2');
  }

  private getRawBuildingStageProductionValue(
    type: BuildingType,
    stage: number,
    key: 'production1' | 'production2' | 'production3'
  ): number {
    const normalizedStage = Math.max(0, Math.floor(stage));
    if (normalizedStage <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint) {
      return 0;
    }

    const values = blueprint[key];
    const production = values[normalizedStage - 1];
    return Number.isFinite(production) ? production : 0;
  }

  private static adaptiveTechnologyMultiplier(adaptiveTechnologyLevel: number): number {
    const normalized = Number.isFinite(adaptiveTechnologyLevel)
      ? adaptiveTechnologyLevel
      : 0;
    return (normalized / 100) + 1;
  }

  private normalizeCurrentPowerConsumption(type: BuildingType): void {
    const max = this.getMaxBuildingPowerConsumption(type);
    if (max <= 0) {
      this.rBDSFTQ.buildingsCurrentPowerConsumption.delete(type);
      return;
    }

    const existing = this.rBDSFTQ.buildingsCurrentPowerConsumption.get(type);
    if (existing === undefined || !Number.isFinite(existing)) {
      this.rBDSFTQ.buildingsCurrentPowerConsumption.set(type, max);
      return;
    }

    this.rBDSFTQ.buildingsCurrentPowerConsumption.set(type, Math.min(max, Math.max(0, existing)));
  }

  private normalizeFusionReactorSelectedStage(
    type: BuildingType,
    previousLevel: number,
    currentLevel: number
  ): void {
    if (type !== BuildingType.FUSION_REACTOR) {
      return;
    }

    const maxStage = this.getMaxFusionReactorStage();
    if (maxStage <= 0) {
      this.rBDSFTQ.fusionReactorSelectedStage = null;
      return;
    }

    const existing = this.rBDSFTQ.fusionReactorSelectedStage;
    if (existing === null || existing === undefined || !Number.isFinite(existing)) {
      this.rBDSFTQ.fusionReactorSelectedStage = maxStage;
      return;
    }

    if (currentLevel > previousLevel) {
      this.rBDSFTQ.fusionReactorSelectedStage = maxStage;
      return;
    }

    this.rBDSFTQ.fusionReactorSelectedStage = Math.min(maxStage, Math.max(0, Math.floor(existing)));
  }

  private getBuildingQueueEntryRequiredIndustryPower(type: BuildingType, nextLevel: number): number {
    const blueprint = Planet.buildingBlueprints.get(type);
    if (!blueprint || nextLevel < 1) {
      return 0;
    }

    return Math.max(0, Math.floor(blueprint.getCostForLevel(nextLevel).getTotalResourceAmount()));
  }

  private normalizeCurrentStructuralPoints(
    type: BuildingType,
    previousLevel: number,
    previousMaxStructuralPoints: number
  ): void {
    const max = this.getMaxBuildingStructuralPoints(type);
    if (max <= 0) {
      this.rBDSFTQ.buildingsCurrentStructuralPoints.delete(type);
      return;
    }

    if (previousLevel <= 0 || previousMaxStructuralPoints <= 0) {
      this.rBDSFTQ.buildingsCurrentStructuralPoints.set(type, max);
      return;
    }

    const existing = this.rBDSFTQ.buildingsCurrentStructuralPoints.get(type);
    if (existing === undefined || !Number.isFinite(existing)) {
      this.rBDSFTQ.buildingsCurrentStructuralPoints.set(type, max);
      return;
    }

    const previousRatio = Math.min(1, Math.max(0, existing / previousMaxStructuralPoints));
    this.rBDSFTQ.buildingsCurrentStructuralPoints.set(type, Math.floor(max * previousRatio));
  }

  private normalizeTerraformerSizeBonus(
    type: BuildingType,
    previousTerraformerSizeBonus: number,
    currentLevel: number
  ): void {
    if (type !== BuildingType.TERRAFORMER) {
      return;
    }

    this.basicInfo.terraformerSizeBonus = Math.max(
      previousTerraformerSizeBonus,
      Planet.terraformerSizeBonusForLevel(currentLevel)
    );
  }

  private static terraformerSizeBonusForLevel(level: number): number {
    if (level <= 0) {
      return 0;
    }

    const blueprint = Planet.buildingBlueprints.get(BuildingType.TERRAFORMER);
    if (!blueprint) {
      return 0;
    }

    const sizeBonus = blueprint.production1[level - 1];
    return Number.isFinite(sizeBonus) ? Math.max(0, Math.floor(sizeBonus)) : 0;
  }

  public static buildingLevelsFromRecord(
    record: Record<string, number> | null | undefined
  ): Map<BuildingType, number> {
    const map = new Map<BuildingType, number>();
    if (!record) {
      return map;
    }

    for (const [key, value] of Object.entries(record)) {
      if (!Number.isFinite(value)) {
        continue;
      }

      const normalized = Math.max(0, Math.floor(value));
      if (normalized === 0) {
        continue;
      }

      map.set(key as BuildingType, normalized);
    }

    return map;
  }

  public static buildingLevelsToRecord(
    map: Map<BuildingType, number>
  ): Record<string, number> {
    const record: Record<string, number> = {};
    for (const [type, level] of map.entries()) {
      if (!Number.isFinite(level)) {
        continue;
      }

      const normalized = Math.max(0, Math.floor(level));
      if (normalized === 0) {
        continue;
      }

      record[type] = normalized;
    }

    return record;
  }

  public static buildingStructuralPointsToRecord(
    map: Map<BuildingType, number>
  ): Record<string, number> {
    const record: Record<string, number> = {};
    for (const [type, points] of map.entries()) {
      if (!Number.isFinite(points)) {
        continue;
      }

      const normalized = Math.max(0, Math.floor(points));
      record[type] = normalized;
    }

    return record;
  }

  // Per-planet type ranges expressed directly as multipliers (e.g. 0.5..1.5).
  private static readonly PLANET_MODIFIER_RANGES: Record<
    PlanetType,
    Record<ModifierKey, ModifierRange>> = {
    [PlanetType.BARREN]: {
      metalModifier: Planet.percentRange(0.95, 1.45),
      crystalModifier: Planet.percentRange(0.8, 1.25),
      deuteriumModifier: Planet.percentRange(0.65, 1.1),
      energyModifierRES: Planet.percentRange(0.75, 1.15),
      energyModifierNuclear: Planet.percentRange(0.95, 1.25),
      scienceModifier: Planet.percentRange(1.0, 1.4),
      industryModifier: Planet.percentRange(0.95, 1.3),
      anomaliesAndNoise: Planet.percentRange(0.8, 1.6),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
    [PlanetType.DRY]: {
      metalModifier: Planet.percentRange(0.75, 1.2),
      crystalModifier: Planet.percentRange(0.95, 1.4),
      deuteriumModifier: Planet.percentRange(0.5, 0.9),
      energyModifierRES: Planet.percentRange(1.05, 1.45),
      energyModifierNuclear: Planet.percentRange(0.7, 1.1),
      scienceModifier: Planet.percentRange(0.75, 1.15),
      industryModifier: Planet.percentRange(0.95, 1.3),
      anomaliesAndNoise: Planet.percentRange(0.6, 1.6),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
    [PlanetType.ICE]: {
      metalModifier: Planet.percentRange(0.65, 1.1),
      crystalModifier: Planet.percentRange(0.65, 1.1),
      deuteriumModifier: Planet.percentRange(1.1, 1.55),
      energyModifierRES: Planet.percentRange(0.5, 0.95),
      energyModifierNuclear: Planet.percentRange(1.0, 1.35),
      scienceModifier: Planet.percentRange(0.95, 1.35),
      industryModifier: Planet.percentRange(0.65, 1.0),
      anomaliesAndNoise: Planet.percentRange(0.7, 1.6),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
    [PlanetType.JUNGLE]: {
      metalModifier: Planet.percentRange(0.75, 1.25),
      crystalModifier: Planet.percentRange(0.75, 1.25),
      deuteriumModifier: Planet.percentRange(0.75, 1.2),
      energyModifierRES: Planet.percentRange(0.85, 1.3),
      energyModifierNuclear: Planet.percentRange(0.75, 1.2),
      scienceModifier: Planet.percentRange(0.8, 1.15),
      industryModifier: Planet.percentRange(0.8, 1.15),
      anomaliesAndNoise: Planet.percentRange(0.4, 1.4),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
    [PlanetType.SAVANNA]: {
      metalModifier: Planet.percentRange(0.75, 1.25),
      crystalModifier: Planet.percentRange(0.75, 1.2),
      deuteriumModifier: Planet.percentRange(0.7, 1.1),
      energyModifierRES: Planet.percentRange(0.95, 1.35),
      energyModifierNuclear: Planet.percentRange(0.85, 1.2),
      scienceModifier: Planet.percentRange(0.8, 1.1),
      industryModifier: Planet.percentRange(1.0, 1.3),
      anomaliesAndNoise: Planet.percentRange(0.4, 1.4),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
    [PlanetType.OCEANIC]: {
      metalModifier: Planet.percentRange(0.7, 1.2),
      crystalModifier: Planet.percentRange(0.7, 1.2),
      deuteriumModifier: Planet.percentRange(0.95, 1.45),
      energyModifierRES: Planet.percentRange(0.85, 1.25),
      energyModifierNuclear: Planet.percentRange(0.95, 1.3),
      scienceModifier: Planet.percentRange(0.9, 1.25),
      industryModifier: Planet.percentRange(0.75, 1.1),
      anomaliesAndNoise: Planet.percentRange(0.4, 1.4),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
    [PlanetType.VOLCANIC]: {
      metalModifier: Planet.percentRange(1.1, 1.5),
      crystalModifier: Planet.percentRange(0.9, 1.3),
      deuteriumModifier: Planet.percentRange(0.6, 1.0),
      energyModifierRES: Planet.percentRange(0.65, 1.05),
      energyModifierNuclear: Planet.percentRange(1.1, 1.4),
      scienceModifier: Planet.percentRange(0.7, 1.1),
      industryModifier: Planet.percentRange(1.05, 1.4),
      anomaliesAndNoise: Planet.percentRange(0.4, 1.2),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
    [PlanetType.ASTEROIDS]: {
      metalModifier: Planet.percentRange(0.25, 1.75),
      crystalModifier: Planet.percentRange(0.25, 1.75),
      deuteriumModifier: Planet.percentRange(0.25, 1.75),
      energyModifierRES: Planet.percentRange(0, 0.2),
      energyModifierNuclear: Planet.percentRange(0.8, 1.4),
      scienceModifier: Planet.percentRange(0.4, 1.6),
      industryModifier: Planet.percentRange(0.4, 0.8),
      anomaliesAndNoise: Planet.percentRange(0.4, 1.6),
      hyperspaceParameters: Planet.percentRange(0.2, 1.5),
    },
  };

  private static readonly PLANET_COLONIZATION_DIFFICULTY_RANGES: Record<
    PlanetType,
    { min: number; max: number }
  > = {
    [PlanetType.BARREN]: { min: 6, max: 9 },
    [PlanetType.DRY]: { min: 5, max: 8 },
    [PlanetType.ICE]: { min: 4, max: 7 },
    [PlanetType.JUNGLE]: { min: 2, max: 4 },
    [PlanetType.SAVANNA]: { min: 1, max: 3 },
    [PlanetType.OCEANIC]: { min: 3, max: 6 },
    [PlanetType.VOLCANIC]: { min: 7, max: 10 },
    [PlanetType.ASTEROIDS]: { min: 50, max: 50 },
  };

  private static randomPlanetType(): PlanetType {
    const types = Object.values(PlanetType) as PlanetType[];
    return types[Planet.randomInt(0, types.length - 1)];
  }

  private static randomStartingPlanetType(): PlanetType {
    const types: PlanetType[] = [PlanetType.JUNGLE, PlanetType.SAVANNA, PlanetType.OCEANIC];
    return types[Planet.randomInt(0, types.length - 1)];
  }

  private static percentRange(minMultiplier: number, maxMultiplier: number): ModifierRange {
    const min = Number.isFinite(minMultiplier) ? minMultiplier : 1;
    const max = Number.isFinite(maxMultiplier) ? maxMultiplier : 1;
    return {
      min: Math.min(min, max),
      max: Math.max(min, max),
    };
  }

  private static modifierRangesFor(type: PlanetType): Record<ModifierKey, ModifierRange> {
    return Planet.PLANET_MODIFIER_RANGES[type];
  }

  private static colonizationDifficultyRangeFor(type: PlanetType): { min: number; max: number } {
    return Planet.PLANET_COLONIZATION_DIFFICULTY_RANGES[type];
  }

  private static randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  private static randomFloat(min: number, max: number, decimals = 2): number {
    const value = Math.random() * (max - min) + min;
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  private static randomSteppedFloat(min: number, max: number, step: number, decimals = 2): number {
    if (step <= 0) {
      return Planet.randomFloat(min, max, decimals);
    }

    const steps = Math.floor((max - min) / step);
    const value = min + step * Planet.randomInt(0, steps);
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  private static areBalancedModifiersNearNeutral(parameters: PlanetaryParameters): boolean {
    return Planet.BALANCED_MODIFIER_KEYS.every((key) => {
      const value = parameters[key];
      return value >= 0.99 && value <= 1.01;
    });
  }

  private static collectPositiveWeights(parameters: PlanetaryParameters): {
    entries: Array<{ key: BalancedModifierKey; weight: number }>;
    total: number;
  } {
    return Planet.collectWeightedEntries(parameters, (value) => Math.max(0, value - 1));
  }

  private static collectNegativeWeights(parameters: PlanetaryParameters): {
    entries: Array<{ key: BalancedModifierKey; weight: number }>;
    total: number;
  } {
    return Planet.collectWeightedEntries(parameters, (value) => Math.max(0, 1 - value));
  }

  private static collectWeightedEntries(
    parameters: PlanetaryParameters,
    weightResolver: (value: number) => number
  ): {
    entries: Array<{ key: BalancedModifierKey; weight: number }>;
    total: number;
  } {
    const entries: Array<{ key: BalancedModifierKey; weight: number }> = [];
    let total = 0;

    for (const key of Planet.BALANCED_MODIFIER_KEYS) {
      const weight = weightResolver(parameters[key]);
      if (weight <= 0) {
        continue;
      }

      entries.push({ key, weight });
      total += weight;
    }

    return { entries, total };
  }

  private static applyWeightedBonus(
    parameters: PlanetaryParameters,
    entries: Array<{ key: BalancedModifierKey; weight: number }>,
    totalWeight: number,
    bonusPoints: number
  ): void {
    if (bonusPoints <= 0 || totalWeight <= 0 || entries.length <= 0) {
      return;
    }

    for (const entry of entries) {
      parameters[entry.key] += (bonusPoints * (entry.weight / totalWeight)) / 100;
    }
  }

  private static roundModifier(value: number): number {
    const factor = 10000;
    return Math.round(value * factor) / factor;
  }
}




