import { describe, expect, it } from 'vitest';
import { BuildingType } from '../../../../../src/app/models/enums/building-type.js';
import { DefenceType } from '../../../../../src/app/models/enums/defence-type.js';
import { PlayerType } from '../../../../../src/app/models/enums/player-type.js';
import { DiplomaticStatus } from '../../../../../src/app/models/diplomacy/diplomatic-status.js';
import { TechnologyType } from '../../../../../src/app/models/enums/technology-type.js';
import { createDiplomaticRelation } from '../../../../../src/app/models/diplomacy/diplomatic-relation.js';
import { EspionageReportGenerator } from '../../../../../src/app/generators/espionage-report-generator.js';
import { Galaxy } from '../../../../../src/app/models/planets/galaxy.js';
import { Planet } from '../../../../../src/app/models/planets/planet.js';
import { SolarSystem } from '../../../../../src/app/models/planets/solar-system.js';
import { Player } from '../../../../../src/app/models/player.js';
import { FleetReport } from '../../../../../src/app/models/reports/fleet-report.js';
import { encodeRuntimeText } from '../../../../../src/app/i18n/runtime-text.utils.js';
import { createTutorialReadState } from '../../../../../src/app/tutorial/tutorial-types.js';
import { createDefaultBotMemoryV2 } from '../../bot-v2-memory.js';
import { buildBotWorldSnapshot } from '../../snapshot/build-bot-world-snapshot.js';
import { BotWeightManagerSubsystem } from './bot-weight-manager-subsystem.js';

describe('BotWeightManagerSubsystem', () => {
  it('pushes immature planets strongly toward local economic growth', () => {
    const { galaxy, bot, immaturePlanet, matureHubPlanet } = createWeightManagerWorld();
    configureIndustryPlanet(immaturePlanet, 2);
    configureIndustryPlanet(matureHubPlanet, 7);

    const result = runWeightManagerSubsystem(galaxy, bot);
    const immatureEntry = result.memory.weightManager.planets.find((planet) =>
      sameCoordinates(planet.coordinates, immaturePlanet)
    );
    const matureHubEntry = result.memory.weightManager.planets.find((planet) =>
      sameCoordinates(planet.coordinates, matureHubPlanet)
    );

    expect(immatureEntry?.immaturePlanet).toBe(true);
    expect(immatureEntry?.economicWeight).toBeGreaterThan(80);
    expect(immatureEntry?.warfareWeight).toBe(0);
    expect(matureHubEntry?.maturePlanet).toBe(true);
    expect(matureHubEntry?.industryHubPlanet).toBe(true);
  });

  it('marks poor war-discovered planets as in danger and raises war emergency mode', () => {
    const { galaxy, bot, enemy, weakPlanet, defenceHubPlanet } = createWeightManagerWorld();
    configureIndustryPlanet(weakPlanet, 5);
    configureIndustryPlanet(defenceHubPlanet, 6);
    defenceHubPlanet.setBuildingLevel(BuildingType.BUNKER_NETWORK, 6);
    defenceHubPlanet.rBDSFTQ.defences.addUndamaged(DefenceType.SAM_SITE, 10);
    weakPlanet.setBuildingLevel(BuildingType.BUNKER_NETWORK, 0);
    markPlanetDiscoveredByForeignPlayer(weakPlanet, bot, enemy, galaxy.currentTurn);
    galaxy.diplomaticRelations.push(
      createDiplomaticRelation(bot.playerId, enemy.playerId, DiplomaticStatus.WAR)
    );

    const result = runWeightManagerSubsystem(galaxy, bot);
    const weakEntry = result.memory.weightManager.planets.find((planet) =>
      sameCoordinates(planet.coordinates, weakPlanet)
    );

    expect(result.memory.weightManager.selectedMode).toBe('WAR_EMERGENCY');
    expect(weakEntry?.knownByWarFaction).toBe(true);
    expect(weakEntry?.inDangerPlanet).toBe(true);
    expect(weakEntry?.defensiveWeight).toBeGreaterThan(30);
    expect(weakEntry?.warfareWeight).toBeGreaterThan(weakEntry?.defensiveWeight ?? 0);
  });

  it('marks a planet as damaged when a crucial building breaches its emergency threshold even below total damage threshold', () => {
    const { galaxy, bot, matureHubPlanet } = createWeightManagerWorld();
    configureIndustryPlanet(matureHubPlanet, 12);
    matureHubPlanet.setBuildingLevel(BuildingType.SOLAR_WIND_GEOTHERMAL, 24);
    matureHubPlanet.setBuildingLevel(BuildingType.NUCLEAR_PLANT, 8);
    matureHubPlanet.setBuildingLevel(BuildingType.FUSION_REACTOR, 4);
    matureHubPlanet.setBuildingLevel(BuildingType.RESEARCH_LAB, 10);
    matureHubPlanet.setBuildingLevel(BuildingType.ALLIANCE_DEPOT, 10);
    matureHubPlanet.setBuildingLevel(BuildingType.BOMB_DEPOT, 10);
    matureHubPlanet.setBuildingLevel(BuildingType.INTERSTELLAR_TRADE_PORT, 10);
    matureHubPlanet.setBuildingLevel(BuildingType.BUNKER_NETWORK, 10);
    applyBuildingDamagePercent(matureHubPlanet, BuildingType.SOLAR_WIND_GEOTHERMAL, 75);

    const snapshot = buildBotWorldSnapshot(galaxy, bot, {
      mode: 'SHADOW',
      enabledSubsystems: {
        economic: false,
        defensive: false,
        warfare: false,
        critical: false,
        strategicDevelopment: false,
        strategicMilitary: false,
        strategicDiplomatic: false,
        weightManager: true
      },
    });
    const damagedSnapshot = snapshot.planets.find((planet) =>
      sameCoordinates(planet.coordinates, matureHubPlanet)
    );

    expect(damagedSnapshot?.infrastructure.totalDamagePercent ?? 100).toBeLessThan(25);
    expect(damagedSnapshot?.infrastructure.emergencyRepairTriggered).toBe(true);

    const result = runWeightManagerSubsystem(galaxy, bot);
    const damagedEntry = result.memory.weightManager.planets.find((planet) =>
      sameCoordinates(planet.coordinates, matureHubPlanet)
    );

    expect(damagedEntry?.damagedPlanet).toBe(true);
  });

  it('calculates average industry with static existence bonuses for Fusion Reactor and Nanite Factory', () => {
    const { galaxy, bot, matureHubPlanet } = createWeightManagerWorld();
    resetAverageIndustryBuildings(matureHubPlanet);
    matureHubPlanet.setBuildingLevel(BuildingType.METAL_MINE, 2);
    matureHubPlanet.setBuildingLevel(BuildingType.ROBOTICS_FACTORY, 4);
    matureHubPlanet.setBuildingLevel(BuildingType.FUSION_REACTOR, 1);
    matureHubPlanet.setBuildingLevel(BuildingType.NANITE_FACTORY, 1);

    const snapshot = buildBotWorldSnapshot(galaxy, bot, {
      mode: 'SHADOW',
      enabledSubsystems: {
        economic: false,
        defensive: false,
        warfare: false,
        critical: false,
        strategicDevelopment: false,
        strategicMilitary: false,
        strategicDiplomatic: false,
        weightManager: true
      },
    });
    const targetSnapshot = snapshot.planets.find((planet) =>
      sameCoordinates(planet.coordinates, matureHubPlanet)
    );

    expect(targetSnapshot?.defense.avgIndustryLevel).toBe(3);
  });

  it('removes industry focus during active war without forcing a replacement focus', () => {
    const { galaxy, bot, enemy, matureLaggingPlanet, matureHubPlanet } = createWeightManagerWorld();
    configureIndustryPlanet(matureHubPlanet, 12);
    matureHubPlanet.setBuildingLevel(BuildingType.RESEARCH_LAB, 3);
    matureHubPlanet.setBuildingLevel(BuildingType.SENSOR_PHALANX, 3);
    configureIndustryPlanet(matureLaggingPlanet, 7);
    matureLaggingPlanet.setBuildingLevel(BuildingType.RESEARCH_LAB, 3);
    matureLaggingPlanet.setBuildingLevel(BuildingType.SENSOR_PHALANX, 3);

    const peacetimeResult = runWeightManagerSubsystem(galaxy, bot);
    const peacetimeEntry = peacetimeResult.memory.weightManager.planets.find((planet) =>
      sameCoordinates(planet.coordinates, matureLaggingPlanet)
    );
    expect(peacetimeEntry?.industryFocused).toBe(true);
    expect(peacetimeEntry?.selectedFocus).toBe('INDUSTRY');

    galaxy.diplomaticRelations.push(
      createDiplomaticRelation(bot.playerId, enemy.playerId, DiplomaticStatus.WAR)
    );

    const wartimeResult = runWeightManagerSubsystem(galaxy, bot, peacetimeResult.memory);
    const wartimeEntry = wartimeResult.memory.weightManager.planets.find((planet) =>
      sameCoordinates(planet.coordinates, matureLaggingPlanet)
    );

    expect(wartimeEntry?.industryFocused).toBe(false);
    expect(wartimeEntry?.selectedFocus).toBeNull();
  });

  it('compresses non-balanced profile personality weights toward balanced values', () => {
    const { galaxy, bot } = createWeightManagerWorld();
    bot.botProfileId = 'AVOIDER';

    const result = runWeightManagerSubsystem(galaxy, bot);

    expect(result.memory.weightManager.aggressionAxis).toBe(18);
    expect(result.memory.weightManager.cautionAxis).toBe(77);
    expect(result.memory.weightManager.strategicMilitaryWeight).toBeGreaterThanOrEqual(26);
  });

  it('adds colonization pressure for one-planet empires when two valid scanned targets exist', () => {
    const system = new SolarSystem('ColonizeA', 1, false, false, { x: 0, y: 0 }, new Set(), new Map());
    const homePlanet = Planet.createStartingPlanet('ColonizeA I', 1, system, 1);
    const targetOne = Planet.createRandomEmpty('ColonizeA II', 2, system, null);
    const targetTwo = Planet.createRandomEmpty('ColonizeA III', 3, system, null);
    system.planets[0] = homePlanet;
    system.planets[1] = targetOne;
    system.planets[2] = targetTwo;

    const bot = new Player(1, 'ColonizeBot', [homePlanet], new Map(), [], PlayerType.BOT, createTutorialReadState(true));
    homePlanet.info.ownerId = bot.playerId;
    configureIndustryPlanet(homePlanet, 5);
    bot.setTechLevel(TechnologyType.ADAPTIVE_TECHNOLOGY, 2);

    const reportOne = new EspionageReportGenerator().createEspionageReport(bot, null, targetOne, 1, { createdTurn: 100 });
    const reportTwo = new EspionageReportGenerator().createEspionageReport(bot, null, targetTwo, 1, { createdTurn: 100 });
    targetOne.lastReportData.set(bot.playerId, reportOne);
    targetTwo.lastReportData.set(bot.playerId, reportTwo);
    targetOne.basicInfo.colonizationDifficulty = 1;
    targetTwo.basicInfo.colonizationDifficulty = 2;

    const galaxy = new Galaxy(
      'ColonizeWeights',
      [bot],
      [[system]],
      101,
      [],
      1,
      new Map(),
      new Map([[bot.playerId, bot]]),
      new Map(),
      new Map([[bot.playerName, bot.playerId]])
    );
    const { memory } = runWeightManagerSubsystem(galaxy, bot);

    expect(memory.weightManager.strategicDevelopmentWeight).toBeGreaterThan(50);
  });

  it('adds strategic military pressure for actionable farms tracked in farm memory before break/raid-ready intel exists', () => {
    const { galaxy, bot } = createWeightManagerWorld();
    bot.botProfileId = 'MINER';
    const targetSystem = galaxy.stars[0][0];
    const targetPlanet = Planet.createRandomEmpty('Actionable Farm', 3, targetSystem, null);
    targetSystem.planets[2] = targetPlanet;
    const neutralOwner = new Player(99, 'N-Test', [targetPlanet], new Map(), [], PlayerType.NEUTRAL, createTutorialReadState(true));
    targetPlanet.info.ownerId = neutralOwner.playerId;
    galaxy.players.push(neutralOwner);
    galaxy.neutralPlayerMap.set(neutralOwner.playerId, neutralOwner);
    galaxy.playerNameMap.set(neutralOwner.playerName, neutralOwner.playerId);
    const memory = createDefaultBotMemoryV2();
    memory.strategicMilitary.farmLedger.push({
      coordinates: {
        x: targetPlanet.basicInfo.solarSystem.coordinates.x,
        y: targetPlanet.basicInfo.solarSystem.coordinates.y,
        z: targetPlanet.basicInfo.order
      },
      intelPhase: 'PROBE_REQUIRED',
      lastSpyTurn: 100,
      lastAttackTurn: null,
      lastSuccessfulPlunderTurn: null,
      knownMineLevels: {
        metalMineLevel: 0,
        crystalMineLevel: 0,
        deuteriumSynthesizerLevel: 0
      },
      knownStorageCapacity: { metal: 0, crystal: 0, deuterium: 0 },
      knownIncome: { metal: 0, crystal: 0, deuterium: 0 },
      knownBunkerReductionPercent: 0,
      knownPlanetaryModifiers: {
        industryModifier: 1,
        metalModifier: 1,
        crystalModifier: 1,
        deuteriumModifier: 1
      },
      knownShipCountsByType: {},
      knownDefenceCountsByType: {},
      farmIntelEnough: false,
      initialDefenseBroken: false,
      lastProcessedAttackTurn: null,
      lastBreakAttemptCombatStrength: null,
      nextBreakAllowedTurn: null,
      lastBreakFailureLossBracket: null,
      lastObservedResources: { metal: 0, crystal: 0, deuterium: 0 },
      lastResourceObservationTurn: null,
      lastCombatObservationTurn: null,
      estimatedNextGoodAttackTurn: null,
      preferredPlunderTransporterCount: 6,
      preferredOriginCoordinates: null
    });

    const { memory: resultMemory } = runWeightManagerSubsystem(galaxy, bot, memory);

    expect(resultMemory.weightManager.strategicMilitaryWeight).toBeGreaterThanOrEqual(32);
  });

  it('prefers newer battle defender counts over later weak spy reports when classifying farm readiness', () => {
    const { galaxy, bot } = createWeightManagerWorld();
    const targetSystem = galaxy.stars[0][0];
    const targetPlanet = Planet.createStartingPlanet('Neutral Farm', 3, targetSystem, null);
    targetSystem.planets[2] = targetPlanet;
    const neutralOwner = new Player(100, 'N-Report', [targetPlanet], new Map(), [], PlayerType.NEUTRAL, createTutorialReadState(true));
    targetPlanet.info.ownerId = neutralOwner.playerId;
    galaxy.players.push(neutralOwner);
    galaxy.neutralPlayerMap.set(neutralOwner.playerId, neutralOwner);
    galaxy.playerNameMap.set(neutralOwner.playerName, neutralOwner.playerId);

    const weakSpyReport = new EspionageReportGenerator().createEspionageReport(bot, null, targetPlanet, 1, {
      createdTurn: 110,
      forcedReportLevel: 4
    });
    targetPlanet.lastReportData.set(bot.playerId, weakSpyReport);

    bot.addReport(new FleetReport(
      {
        reportId: bot.createReportId(),
        createdTurn: 111,
        title: encodeRuntimeText('generated.battleReport.titles.coordinates', {
          x: targetPlanet.basicInfo.solarSystem.coordinates.x,
          y: targetPlanet.basicInfo.solarSystem.coordinates.y,
          z: targetPlanet.basicInfo.order,
        }),
        sourceCoordinates: {
          x: targetPlanet.basicInfo.solarSystem.coordinates.x,
          y: targetPlanet.basicInfo.solarSystem.coordinates.y,
          z: targetPlanet.basicInfo.order
        },
        sourcePlanetName: targetPlanet.basicInfo.name,
        sourceSystemName: targetPlanet.basicInfo.solarSystem.name
      },
      [
        encodeRuntimeText('generated.battleReport.body.battleResult', {
          winner: encodeRuntimeText('generated.battleReport.winners.Defender'),
        }),
        encodeRuntimeText('generated.battleReport.body.enemySurvivorsByType', {
          summary: 'Cruiser x4, Corvette x3',
        }),
        encodeRuntimeText('generated.battleReport.body.enemyDefenceSurvivorsByType', {
          summary: encodeRuntimeText('generated.shared.none'),
        }),
      ].join('\n')
    ));

    const { result } = runWeightManagerSubsystem(galaxy, bot);

    expect(result.debug?.breakNeedFarmCount).toBeGreaterThanOrEqual(1);
    expect(result.debug?.raidReadyFarmCount).toBe(0);
  });
});

function runWeightManagerSubsystem(
  galaxy: Galaxy,
  bot: Player,
  memory = createDefaultBotMemoryV2()
): {
  result: ReturnType<BotWeightManagerSubsystem['generate']>;
  memory: ReturnType<typeof createDefaultBotMemoryV2>;
} {
  const snapshot = buildBotWorldSnapshot(galaxy, bot, {
      mode: 'SHADOW',
    enabledSubsystems: {
      economic: false,
      defensive: false,
      warfare: false,
      critical: false,
      strategicDevelopment: false,
      strategicMilitary: false,
      strategicDiplomatic: false,
      weightManager: true
    },
  });

  return {
    result: new BotWeightManagerSubsystem().generate({
      snapshot,
      memory
    }),
    memory
  };
}

function createWeightManagerWorld(): {
  galaxy: Galaxy;
  bot: Player;
  enemy: Player;
  immaturePlanet: Planet;
  matureLaggingPlanet: Planet;
  matureHubPlanet: Planet;
  weakPlanet: Planet;
  defenceHubPlanet: Planet;
} {
  const botSystemA = new SolarSystem('WeightA', 1, false, false, { x: 0, y: 0 }, new Set(), new Map());
  const botSystemB = new SolarSystem('WeightB', 2, false, false, { x: 1, y: 0 }, new Set(), new Map());
  const enemySystem = new SolarSystem('WeightEnemy', 3, false, false, { x: 2, y: 0 }, new Set(), new Map());

  const immaturePlanet = Planet.createStartingPlanet('WeightA I', 1, botSystemA, 1);
  const matureLaggingPlanet = Planet.createStartingPlanet('WeightA II', 2, botSystemA, 1);
  botSystemA.planets[0] = immaturePlanet;
  botSystemA.planets[1] = matureLaggingPlanet;

  const matureHubPlanet = Planet.createStartingPlanet('WeightB I', 1, botSystemB, 1);
  const defenceHubPlanet = Planet.createStartingPlanet('WeightB II', 2, botSystemB, 1);
  botSystemB.planets[0] = matureHubPlanet;
  botSystemB.planets[1] = defenceHubPlanet;

  const weakPlanet = Planet.createStartingPlanet('WeightB III', 3, botSystemB, 1);
  botSystemB.planets[2] = weakPlanet;

  const enemyPlanet = Planet.createStartingPlanet('WeightEnemy I', 1, enemySystem, 2);
  enemySystem.planets[0] = enemyPlanet;

  const bot = new Player(1, 'WeightBot', [
    immaturePlanet,
    matureLaggingPlanet,
    matureHubPlanet,
    defenceHubPlanet,
    weakPlanet
  ], new Map(), [], PlayerType.BOT, createTutorialReadState(true));
  const enemy = new Player(2, 'WeightEnemy', [enemyPlanet], new Map(), [], PlayerType.BOT, createTutorialReadState(true));

  for (const planet of bot.planets) {
    planet.info.ownerId = bot.playerId;
    configureIndustryPlanet(planet, 5);
    planet.rBDSFTQ.resources.metal = 1000;
    planet.rBDSFTQ.resources.crystal = 1000;
    planet.rBDSFTQ.resources.deuterium = 1000;
  }
  enemyPlanet.info.ownerId = enemy.playerId;
  configureIndustryPlanet(enemyPlanet, 5);

  const galaxy = new Galaxy(
    'Weight Test',
    [bot, enemy],
    [[botSystemA, botSystemB, enemySystem]],
    1,
    [],
    1,
    new Map(),
    new Map([[bot.playerId, bot], [enemy.playerId, enemy]]),
    new Map(),
    new Map([[bot.playerName, bot.playerId], [enemy.playerName, enemy.playerId]])
  );

  return {
    galaxy,
    bot,
    enemy,
    immaturePlanet,
    matureLaggingPlanet,
    matureHubPlanet,
    weakPlanet,
    defenceHubPlanet
  };
}

function configureIndustryPlanet(planet: Planet, level: number): void {
  planet.setBuildingLevel(BuildingType.METAL_MINE, level);
  planet.setBuildingLevel(BuildingType.CRYSTAL_MINE, level);
  planet.setBuildingLevel(BuildingType.DEUTERIUM_SYNTHESIZER, level);
  planet.setBuildingLevel(BuildingType.METAL_STORAGE, level);
  planet.setBuildingLevel(BuildingType.CRYSTAL_STORAGE, level);
  planet.setBuildingLevel(BuildingType.DEUTERIUM_TANK, level);
  planet.setBuildingLevel(BuildingType.SOLAR_WIND_GEOTHERMAL, level + 1);
  planet.setBuildingLevel(BuildingType.ROBOTICS_FACTORY, Math.max(1, level - 1));
  planet.setBuildingLevel(BuildingType.SHIPYARD, Math.max(1, level - 1));
  planet.setBuildingLevel(BuildingType.NANITE_FACTORY, level >= 6 ? 1 : 0);
}

function resetAverageIndustryBuildings(planet: Planet): void {
  for (const buildingType of [
    BuildingType.METAL_MINE,
    BuildingType.CRYSTAL_MINE,
    BuildingType.DEUTERIUM_SYNTHESIZER,
    BuildingType.METAL_STORAGE,
    BuildingType.CRYSTAL_STORAGE,
    BuildingType.DEUTERIUM_TANK,
    BuildingType.SOLAR_WIND_GEOTHERMAL,
    BuildingType.NUCLEAR_PLANT,
    BuildingType.FUSION_REACTOR,
    BuildingType.ROBOTICS_FACTORY,
    BuildingType.SHIPYARD,
    BuildingType.NANITE_FACTORY
  ]) {
    planet.setBuildingLevel(buildingType, 0);
  }
}

function markPlanetDiscoveredByForeignPlayer(
  targetPlanet: Planet,
  targetOwner: Player,
  foreignViewer: Player,
  createdTurn: number
): void {
  const report = new EspionageReportGenerator().createEspionageReport(
    foreignViewer,
    targetOwner,
    targetPlanet,
    6,
    { createdTurn }
  );
  targetPlanet.lastReportData.set(foreignViewer.playerId, report);
}

function sameCoordinates(
  coordinates: { x: number; y: number; z: number },
  planet: Planet
): boolean {
  return coordinates.x === planet.basicInfo.solarSystem.coordinates.x
    && coordinates.y === planet.basicInfo.solarSystem.coordinates.y
    && coordinates.z === planet.basicInfo.order;
}

function applyBuildingDamagePercent(planet: Planet, buildingType: BuildingType, remainingPercent: number): void {
  const maxStructuralPoints = planet.getMaxBuildingStructuralPoints(buildingType);
  planet.setCurrentBuildingStructuralPoints(
    buildingType,
    Math.floor(maxStructuralPoints * Math.max(0, Math.min(100, remainingPercent)) / 100)
  );
}
