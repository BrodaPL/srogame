import { describe, expect, it } from 'vitest';
import { BuildingType } from '../../../../src/app/models/enums/building-type.js';
import { DiplomaticStatus } from '../../../../src/app/models/diplomacy/diplomatic-status.js';
import { FleetMissionType } from '../../../../src/app/models/enums/fleet-mission-type.js';
import { ShipType } from '../../../../src/app/models/enums/ship-type.js';
import { TechnologyType } from '../../../../src/app/models/enums/technology-type.js';
import { createDefaultBotMemoryV2 } from '../bot-v2-memory.js';
import type { BotProposal, BotWorldSnapshot } from '../bot-v2-types.ts';
import { BotSupervisorV2 } from './bot-supervisor.js';

describe('bot supervisor commitments', () => {
  it('respects a same-turn alliance downgrade before requesting support or sending armaments', () => {
    const snapshot = createSnapshot({ metal: 500, crystal: 500, deuterium: 500 }, {
      maxActiveFleetCount: 3, ships: { [ShipType.CARRIER]: 1 }
    });
    const delivery = createFleetProposal(FleetMissionType.ARMAMENT_DELIVERY, ShipType.CARRIER);
    snapshot.empire.strategicDiplomaticFactions.push({
      playerId: 7, currentStatus: DiplomaticStatus.ALLIED,
      knownPlanets: [{ coordinates: delivery.targetCoordinates! }]
    } as BotWorldSnapshot['empire']['strategicDiplomaticFactions'][number]);
    const treaty: BotProposal = {
      ...createRequestDecisionProposal(), kind: 'DIPLOMACY_DECISION', proposalId: 'peace',
      requestPayload: { proposalId: 1, decision: 'ACCEPT', targetPlayerId: 7, requestedStatus: DiplomaticStatus.PEACE }
    };
    const request: BotProposal = {
      ...createRequestDecisionProposal(), kind: 'REQUEST_CREATION', proposalId: 'support',
      requestPayload: {
        requestType: 'SUPPORT', supportType: 'RESOURCE_SUPPORT', targetPlayerId: 7,
        targetCoordinates: snapshot.planets[0].coordinates, requestedResources: { metal: 10 }
      }
    };
    const decision = createSupervisor().decide(snapshot, createDefaultBotMemoryV2(), [delivery, request, treaty]);
    expect(decision.accepted.map(p => p.proposalId)).toEqual(['peace']);
    expect(decision.rejected.map(p => p.reason)).toEqual(expect.arrayContaining([
      'armament_target_not_allied', 'support_not_allowed_after_treaty'
    ]));
  });

  it('reserves approved support before local spending', () => {
    const approval = createRequestDecisionProposal();
    approval.requestedResources = { metal: 90, crystal: 0, deuterium: 0 };
    Object.assign(approval.requestPayload, {
      decision: 'APPROVE', supportType: 'RESOURCE_SUPPORT', approvedResources: approval.requestedResources
    });
    const decision = createSupervisor().decide(
      createSnapshot({ metal: 150, crystal: 100, deuterium: 100 }), createDefaultBotMemoryV2(),
      [createBuildingProposal(), approval]
    );
    expect(decision.accepted.map(p => p.proposalId)).toEqual(['request']);
    expect(decision.pending.map(p => p.proposalId)).toEqual(['new']);
  });

  it('expires a research retry if another subsystem already completed that level', () => {
    const memory = createDefaultBotMemoryV2();
    const supervisor = createSupervisor();
    const research = createResearchProposal('fusion', 'RESEARCH', TechnologyType.FUSION_DRIVE);
    research.debug.nextLevel = 3;
    const first = createSnapshot({ metal: 0, crystal: 0, deuterium: 0 }, { researchLabLevel: 5, defaultTechLevel: 5 });
    first.planets[0].tech.fusionDriveLevel = 2;
    supervisor.decide(first, memory, [research]);
    const second = createSnapshot({ metal: 1000, crystal: 1000, deuterium: 1000 }, {
      turn: 2, researchLabLevel: 5, defaultTechLevel: 5
    });
    second.planets[0].tech.fusionDriveLevel = 3;
    expect(supervisor.decide(second, memory, []).accepted).toHaveLength(0);
    expect(memory.supervisor.pendingCommitments[0].cancelReason).toBe('research_level_completed');
  });

  it('stores unaffordable queue proposals as pending commitments', () => {
    const memory = createDefaultBotMemoryV2();
    const supervisor = new BotSupervisorV2({
      mode: 'LIVE',
      enabledSubsystems: {
        economic: true,
        defensive: true,
        warfare: true,
        critical: true,
        strategicDevelopment: true,
        strategicMilitary: true,
        strategicDiplomatic: true,
        weightManager: true
      }
    });

    const decision = supervisor.decide(
      createSnapshot({ metal: 0, crystal: 0, deuterium: 0 }),
      memory,
      [createBuildingProposal()]
    );

    expect(decision.accepted).toHaveLength(0);
    expect(decision.pending).toHaveLength(1);
    expect(memory.supervisor.pendingCommitments[0]).toMatchObject({
      dedupeKey: 'economic:building:0:0:1:METAL_MINE',
      status: 'PENDING_RESOURCES',
      expiresOnTurn: 6
    });
  });

  it('drops a retry when another subsystem already queued the same building', () => {
    const memory = createDefaultBotMemoryV2();
    const supervisor = createSupervisor();
    supervisor.decide(createSnapshot({ metal: 0, crystal: 0, deuterium: 0 }), memory, [createBuildingProposal()]);
    const snapshot = createSnapshot({ metal: 1000, crystal: 1000, deuterium: 1000 }, { turn: 2 });
    snapshot.planets[0].queues.queuedBuildingTypes.push(BuildingType.METAL_MINE);
    snapshot.planets[0].queues.buildingQueueLength = 1;
    snapshot.planets[0].power.maxBuildingQueueLength = 2;
    const result = supervisor.decide(snapshot, memory, []);
    expect(result.accepted).toHaveLength(0);
    expect(memory.supervisor.pendingCommitments[0]?.cancelReason).toBe('building_already_queued');
  });

  it('accepts affordable queue proposals on owned planets', () => {
    const decision = createSupervisor().decide(
      createSnapshot({ metal: 1000, crystal: 1000, deuterium: 1000 }),
      createDefaultBotMemoryV2(),
      [createBuildingProposal()]
    );

    expect(decision.accepted).toHaveLength(1);
    expect(decision.accepted[0]?.kind).toBe('BUILDING');
  });

  it('rejects an over-budget local proposal when an under-budget same-slot proposal is viable now', () => {
    const memory = createDefaultBotMemoryV2();
    memory.weightManager.planets = [createWeightManagerPlanet({
      economicWeight: 0,
      defensiveWeight: 80,
      warfareWeight: 20,
      budgetScope: 'PLANETARY_ONLY'
    })];
    memory.supervisor.planetarySpendingHistory.push({
      turn: 1,
      proposalId: 'old-warfare',
      dedupeKey: 'old-warfare',
      subsystemId: 'WARFARE',
      kind: 'SHIPYARD',
      targetCoordinates: { x: 0, y: 0, z: 1 },
      planetKey: '0:0:1',
      lane: 'PLANETARY',
      resources: { metal: 1000, crystal: 0, deuterium: 0 },
      weightedResourceValue: 1000
    });

    const warfare = createShipyardProposal('warfare', 'WARFARE', ShipType.FIGHTER);
    const defensive = createShipyardProposal('defensive', 'DEFENSIVE', ShipType.SPY_PROBE);
    const boostedWarfare = {
      ...warfare,
      expectedValue: 1000,
      requestedResources: { metal: 100, crystal: 0, deuterium: 0 }
    };

    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 1000, crystal: 1000, deuterium: 1000 },
        { shipyardLevel: 10, defaultTechLevel: 10 }
      ),
      memory,
      [boostedWarfare, defensive]
    );

    expect(decision.accepted.map((proposal) => proposal.proposalId)).toEqual(['defensive']);
    expect(decision.rejected.find((entry) => entry.proposalId === 'warfare')).toMatchObject({
      reason: 'budget_overrun'
    });
    expect(decision.debug.budgetOverrunRejectedCount).toBe(1);
  });

  it('charges matching Warfare ship production to Strategic Military budget intent', () => {
    const memory = createDefaultBotMemoryV2();
    memory.weightManager.planets = [createWeightManagerPlanet()];
    memory.weightManager.strategicMilitaryWeight = 80;
    const warfareCruiser = createShipyardProposal('warfare-cruiser', 'WARFARE', ShipType.CRUISER);
    const strategicNeed: BotProposal = {
      ...createShipyardProposal('strategic-need-cruiser', 'STRATEGIC_MILITARY', ShipType.CRUISER),
      requestPayload: {
        x: 0,
        y: 0,
        z: 1,
        itemKind: 'ship',
        shipType: ShipType.CRUISER,
        amount: 4,
        demandOnly: true
      },
      expectedValue: 100,
      urgency: 100,
      debug: { queueType: 'SHIP_NEED' }
    };

    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 1000, crystal: 1000, deuterium: 1000 },
        { shipyardLevel: 10, defaultTechLevel: 10 }
      ),
      memory,
      [warfareCruiser, strategicNeed]
    );

    expect(decision.accepted[0]).toMatchObject({
      proposalId: 'warfare-cruiser',
      budgetAttribution: {
        scope: 'IMPERIUM',
        planetKey: '0:0:1',
        intentSubsystemId: 'STRATEGIC_MILITARY',
        executorSubsystemId: 'WARFARE'
      }
    });
    expect(decision.accepted[0]?.debug.matchedStrategicMilitaryShipNeedPressure).toBeGreaterThan(0);
    expect(decision.rejected.find((entry) => entry.proposalId === 'strategic-need-cruiser')).toMatchObject({
      reason: 'ship_need_pressure_only'
    });
  });

  it('reserves the first recovery ship before repeating ordinary combat production', () => {
    const recycler = createShipyardProposal('recycler', 'WARFARE', ShipType.RECYCLER);
    recycler.debug.firstRecycler = true;
    const combat = createShipyardProposal('combat', 'WARFARE', ShipType.CRUISER);
    combat.expectedValue = 100000;
    const decision = createSupervisor().decide(
      createSnapshot({ metal: 1000, crystal: 1000, deuterium: 1000 }, { shipyardLevel: 10, defaultTechLevel: 10 }),
      createDefaultBotMemoryV2(),
      [combat, recycler]
    );
    expect(decision.accepted.map(p => p.proposalId)).toEqual(['recycler']);
  });

  it('does not oversubscribe same-turn local queue resources on one planet', () => {
    const memory = createDefaultBotMemoryV2();
    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 150, crystal: 100, deuterium: 0 },
        { shipyardLevel: 10, defaultTechLevel: 10 }
      ),
      memory,
      [
        createBuildingProposal({ expectedValue: 30 }),
        createShipyardProposal('shipyard-second', 'DEFENSIVE', ShipType.SPY_PROBE)
      ]
    );

    expect(decision.accepted).toHaveLength(1);
    expect(decision.pending).toHaveLength(1);
    expect(new Set([decision.accepted[0]?.kind, decision.pending[0]?.kind])).toEqual(new Set(['BUILDING', 'SHIPYARD']));
    expect(memory.supervisor.pendingCommitments.find((entry) => entry.proposalId === decision.pending[0]?.proposalId)).toMatchObject({
      status: 'PENDING_RESOURCES'
    });
  });

  it('rejects duplicate pending proposals unless clearly better', () => {
    const memory = createDefaultBotMemoryV2();
    memory.supervisor.pendingCommitments.push({
      commitmentKey: 'commitment',
      dedupeKey: 'economic:building:0:0:1:METAL_MINE',
      proposalId: 'old',
      subsystemId: 'ECONOMIC',
      kind: 'BUILDING',
      targetCoordinates: { x: 0, y: 0, z: 1 },
      requestedResources: { metal: 100, crystal: 0, deuterium: 0 },
      weightedResourceValue: 100,
      budgetScope: 'PLANETARY',
      budgetPlanetKey: '0:0:1',
      budgetIntentSubsystemId: 'ECONOMIC',
      score: 100,
      status: 'PENDING_RESOURCES',
      createdTurn: 1,
      updatedTurn: 1,
      expiresOnTurn: 6,
      executionPayload: { x: 0, y: 0, z: 1, buildingType: BuildingType.METAL_MINE },
      cancelReason: null
    });
    const supervisor = new BotSupervisorV2({
      mode: 'LIVE',
      enabledSubsystems: {
        economic: true,
        defensive: true,
        warfare: true,
        critical: true,
        strategicDevelopment: true,
        strategicMilitary: true,
        strategicDiplomatic: true,
        weightManager: true
      }
    });

    const decision = supervisor.decide(
      createSnapshot({ metal: 0, crystal: 0, deuterium: 0 }),
      memory,
      [createBuildingProposal({ expectedValue: 10 })]
    );

    expect(decision.pending).toHaveLength(1);
    expect(decision.rejected.find((entry) => entry.proposalId === 'new')).toMatchObject({
      proposalId: 'new',
      reason: 'already_committed'
    });
  });

  it('accepts allowlisted fleet missions and enforces available ships', () => {
    const memory = createDefaultBotMemoryV2();
    const supervisor = createSupervisor();

    const acceptedDecision = supervisor.decide(
      createSnapshot(
        { metal: 100, crystal: 100, deuterium: 100 },
        {
          activeFleetCount: 0,
          maxActiveFleetCount: 3,
          ships: { [ShipType.SPY_PROBE]: 1 }
        }
      ),
      memory,
      [createFleetProposal(FleetMissionType.SPY, ShipType.SPY_PROBE)]
    );

    expect(acceptedDecision.accepted).toHaveLength(1);
    expect(acceptedDecision.accepted[0]?.kind).toBe('FLEET_MISSION');

    const rejectedDecision = supervisor.decide(
      createSnapshot(
        { metal: 100, crystal: 100, deuterium: 100 },
        {
          activeFleetCount: 0,
          maxActiveFleetCount: 3,
          ships: {}
        }
      ),
      memory,
      [createFleetProposal(FleetMissionType.SPY, ShipType.SPY_PROBE)]
    );

    expect(rejectedDecision.rejected[0]).toMatchObject({
      proposalId: 'fleet',
      reason: 'ships_unavailable'
    });
  });

  it('does not spend outgoing cargo a second time on a local building', () => {
    const shipment = createFleetProposal(FleetMissionType.TRANSPORT, ShipType.TRANSPORTER, { expectedValue: 50000 });
    shipment.requestPayload.cargo = { metal: 80, crystal: 0, deuterium: 0 };
    const decision = createSupervisor().decide(
      createSnapshot({ metal: 100, crystal: 100, deuterium: 1000 }, {
        maxActiveFleetCount: 3, ships: { [ShipType.TRANSPORTER]: 1 }
      }),
      createDefaultBotMemoryV2(),
      [shipment, createBuildingProposal({ requestedResources: { metal: 50, crystal: 0, deuterium: 0 } })]
    );
    expect(decision.accepted.map(p => p.kind)).toEqual(['FLEET_MISSION']);
    expect(decision.pending.map(p => p.kind)).toEqual(['BUILDING']);
  });

  it('rejects fleet missions that lack enough deuterium for cargo and fuel', () => {
    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 0, crystal: 0, deuterium: 1 },
        {
          activeFleetCount: 0,
          maxActiveFleetCount: 3,
          ships: { [ShipType.COLONIZER]: 1 }
        }
      ),
      createDefaultBotMemoryV2(),
      [createFleetProposal(FleetMissionType.COLONIZE, ShipType.COLONIZER, {
        requestPayload: {
          missionType: FleetMissionType.COLONIZE,
          origin: { x: 0, y: 0, z: 1 },
          target: { x: 1, y: 0, z: 1 },
          ships: [{ type: ShipType.COLONIZER, undamagedAmount: 1, damagedAmount: 0 }],
          carriedBombs: [],
          cargo: { metal: 200, crystal: 120, deuterium: 80 },
          useJumpGate: false,
          bombardmentPriorities: null
        }
      })]
    );

    expect(decision.accepted).toHaveLength(0);
    expect(decision.pending).toHaveLength(1);
    expect(decision.pending[0]?.proposalId).toBe('fleet');
  });

  it('reserves colonize deuterium ahead of lower-priority queue spending', () => {
    const memory = createDefaultBotMemoryV2();
    memory.supervisor.pendingCommitments.push({
      commitmentKey: 'colonize',
      dedupeKey: 'fleet:Colonize',
      proposalId: 'fleet',
      subsystemId: 'STRATEGIC_DEVELOPMENT',
      kind: 'FLEET_MISSION',
      targetCoordinates: { x: 1, y: 0, z: 1 },
      requestedResources: { metal: 0, crystal: 0, deuterium: 0 },
      weightedResourceValue: 0,
      budgetScope: 'IMPERIUM',
      budgetPlanetKey: '0:0:1',
      budgetIntentSubsystemId: 'STRATEGIC_DEVELOPMENT',
      score: 500,
      status: 'PENDING_RESOURCES',
      createdTurn: 1,
      updatedTurn: 1,
      expiresOnTurn: 6,
      executionPayload: {
        missionType: FleetMissionType.COLONIZE,
        origin: { x: 0, y: 0, z: 1 },
        target: { x: 1, y: 0, z: 1 },
        ships: [{ type: ShipType.COLONIZER, undamagedAmount: 1, damagedAmount: 0 }],
        carriedBombs: [],
        cargo: { metal: 200, crystal: 120, deuterium: 80 },
        useJumpGate: false,
        bombardmentPriorities: null
      },
      cancelReason: null
    });

    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 400, crystal: 400, deuterium: 200 },
        {
          ships: { [ShipType.COLONIZER]: 1 }
        }
      ),
      memory,
      [createBuildingProposal({
        proposalId: 'deuterium-build',
        requestedResources: { metal: 10, crystal: 10, deuterium: 150 }
      })]
    );

    expect(decision.accepted.some((proposal) => proposal.proposalId === 'deuterium-build')).toBe(false);
    expect(decision.pending.some((proposal) => proposal.proposalId === 'deuterium-build')).toBe(true);
  });

  it('locks incoming concentration resources against unrelated queue spending', () => {
    const memory = createDefaultBotMemoryV2();
    memory.supervisor.incomingResourceReservations.push({
      reservationKey: 'reservation',
      targetKey: 'old-building:0:0:1:Metal Mine:2',
      targetKind: 'OLD_BUILDING',
      intentSubsystemId: 'STRATEGIC_DEVELOPMENT',
      fleetId: 10,
      sourceCoordinates: { x: 1, y: 0, z: 1 },
      targetCoordinates: { x: 0, y: 0, z: 1 },
      buildingType: BuildingType.METAL_MINE,
      technologyType: null,
      nextLevel: 2,
      resources: { metal: 500, crystal: 0, deuterium: 0 },
      createdTurn: 1,
      expiresOnTurn: 4,
      active: true
    });

    const decision = createSupervisor().decide(
      createSnapshot({ metal: 700, crystal: 1000, deuterium: 1000 }, { turn: 2 }),
      memory,
      [createBuildingProposal({
        proposalId: 'unrelated',
        dedupeKey: 'economic:building:0:0:1:CRYSTAL_MINE',
        requestedResources: { metal: 300, crystal: 0, deuterium: 0 },
        requestPayload: { x: 0, y: 0, z: 1, buildingType: BuildingType.CRYSTAL_MINE }
      })]
    );

    expect(decision.accepted).toHaveLength(0);
    expect(decision.pending.map((proposal) => proposal.proposalId)).toEqual(['unrelated']);
  });

  it.each([false, true])('unlocks only the matching investment, including on retry (%s)', retry => {
    const memory = createDefaultBotMemoryV2();
    memory.supervisor.incomingResourceReservations.push({
      reservationKey: 'reservation',
      targetKey: 'old-building:0:0:1:Metal Mine:2',
      targetKind: 'OLD_BUILDING',
      intentSubsystemId: 'STRATEGIC_DEVELOPMENT',
      fleetId: 10,
      sourceCoordinates: { x: 1, y: 0, z: 1 },
      targetCoordinates: { x: 0, y: 0, z: 1 },
      buildingType: BuildingType.METAL_MINE,
      technologyType: null,
      nextLevel: 2,
      resources: { metal: 500, crystal: 0, deuterium: 0 },
      createdTurn: 1,
      expiresOnTurn: 4,
      active: true
    });

    const matching = createBuildingProposal({
      proposalId: 'matching',
      dedupeKey: 'strategic-development:building:0:0:1:Metal Mine',
      subsystemId: 'STRATEGIC_DEVELOPMENT',
      requestedResources: { metal: 300, crystal: 0, deuterium: 0 },
      requestPayload: { x: 0, y: 0, z: 1, buildingType: BuildingType.METAL_MINE },
      debug: {
        finalBuildingType: BuildingType.METAL_MINE,
        finalLevel: 2
      }
    });
    const supervisor = createSupervisor();
    if (retry) {
      const first = supervisor.decide(
        createSnapshot({ metal: 50, crystal: 1000, deuterium: 1000 }, { turn: 1 }), memory, [matching]
      );
      expect(first.pending).toHaveLength(1);
    }
    const decision = supervisor.decide(
      createSnapshot({ metal: 700, crystal: 1000, deuterium: 1000 }, { turn: 2 }),
      memory, retry ? [] : [matching]
    );

    expect(decision.accepted.map(proposal => proposal.dedupeKey)).toEqual([matching.dedupeKey]);
  });

  it('rejects non-colonize fleets that lack enough deuterium for cargo and fuel', () => {
    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 0, crystal: 0, deuterium: 1 },
        {
          activeFleetCount: 0,
          maxActiveFleetCount: 3,
          ships: { [ShipType.TRANSPORTER]: 1 }
        }
      ),
      createDefaultBotMemoryV2(),
      [createFleetProposal(FleetMissionType.TRANSPORT, ShipType.TRANSPORTER, {
        requestPayload: {
          missionType: FleetMissionType.TRANSPORT,
          origin: { x: 0, y: 0, z: 1 },
          target: { x: 1, y: 0, z: 1 },
          ships: [{ type: ShipType.TRANSPORTER, undamagedAmount: 1, damagedAmount: 0 }],
          carriedBombs: [],
          cargo: { metal: 0, crystal: 0, deuterium: 10 },
          useJumpGate: false,
          bombardmentPriorities: null
        }
      })]
    );

    expect(decision.accepted).toHaveLength(0);
    expect(decision.rejected[0]).toMatchObject({
      proposalId: 'fleet',
      reason: 'fuel_resources_unavailable'
    });
  });

  it('prioritizes executable request decisions before normal proposals', () => {
    const decision = createSupervisor().decide(
      createSnapshot({ metal: 1000, crystal: 1000, deuterium: 1000 }),
      createDefaultBotMemoryV2(),
      [createBuildingProposal({ expectedValue: 999 }), createRequestDecisionProposal()]
    );

    expect(decision.accepted[0]?.kind).toBe('REQUEST_DECISION');
    expect(decision.accepted[0]?.proposalId).toBe('request');
  });

  it('accepts combat fleet missions in phase 3 and rejects non-war bombardment', () => {
    const supervisor = createSupervisor();
    const attackDecision = supervisor.decide(
      createSnapshot(
        { metal: 100, crystal: 100, deuterium: 100 },
        {
          activeFleetCount: 0,
          maxActiveFleetCount: 3,
          ships: { [ShipType.FIGHTER]: 1 }
        }
      ),
      createDefaultBotMemoryV2(),
      [createFleetProposal(FleetMissionType.ATTACK, ShipType.FIGHTER)]
    );

    expect(attackDecision.accepted).toHaveLength(1);

    const bombardDecision = supervisor.decide(
      createSnapshot(
        { metal: 100, crystal: 100, deuterium: 100 },
        {
          activeFleetCount: 0,
          maxActiveFleetCount: 3,
          ships: { [ShipType.ATMOSPHERIC_BOMBER]: 1 }
        }
      ),
      createDefaultBotMemoryV2(),
      [createFleetProposal(FleetMissionType.BOMBARD, ShipType.ATMOSPHERIC_BOMBER, {
        debug: { targetStatus: DiplomaticStatus.PEACE }
      })]
    );

    expect(bombardDecision.accepted).toHaveLength(0);
    expect(bombardDecision.rejected[0]).toMatchObject({
      proposalId: 'fleet',
      reason: 'bombard_siege_requires_war'
    });
  });

  it('stores exact fleet proposals as pending when missing ships complete next turn', () => {
    const memory = createDefaultBotMemoryV2();
    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 100, crystal: 100, deuterium: 100 },
        {
          activeFleetCount: 0,
          maxActiveFleetCount: 3,
          ships: {},
          shipsCompletingNextTurnByType: { [ShipType.FIGHTER]: 1 }
        }
      ),
      memory,
      [createFleetProposal(FleetMissionType.ATTACK, ShipType.FIGHTER)]
    );

    expect(decision.accepted).toHaveLength(0);
    expect(decision.pending).toHaveLength(1);
    expect(memory.supervisor.pendingCommitments[0]).toMatchObject({
      status: 'PENDING_SHIPS_NEXT_TURN',
      expiresOnTurn: 2
    });
  });

  it('retries affordable pending queue commitments and marks expired commitments', () => {
    const memory = createDefaultBotMemoryV2();
    memory.supervisor.pendingCommitments.push({
      commitmentKey: 'commitment',
      dedupeKey: 'economic:building:0:0:1:METAL_MINE',
      proposalId: 'old',
      subsystemId: 'ECONOMIC',
      kind: 'BUILDING',
      targetCoordinates: { x: 0, y: 0, z: 1 },
      requestedResources: { metal: 100, crystal: 0, deuterium: 0 },
      weightedResourceValue: 100,
      budgetScope: 'PLANETARY',
      budgetPlanetKey: '0:0:1',
      budgetIntentSubsystemId: 'ECONOMIC',
      score: 100,
      status: 'PENDING_RESOURCES',
      createdTurn: 1,
      updatedTurn: 1,
      expiresOnTurn: 6,
      executionPayload: { x: 0, y: 0, z: 1, buildingType: BuildingType.METAL_MINE },
      cancelReason: null
    }, {
      commitmentKey: 'expired',
      dedupeKey: 'expired',
      proposalId: 'expired',
      subsystemId: 'ECONOMIC',
      kind: 'BUILDING',
      targetCoordinates: { x: 0, y: 0, z: 1 },
      requestedResources: { metal: 100, crystal: 0, deuterium: 0 },
      weightedResourceValue: 100,
      budgetScope: 'PLANETARY',
      budgetPlanetKey: '0:0:1',
      budgetIntentSubsystemId: 'ECONOMIC',
      score: 100,
      status: 'PENDING_RESOURCES',
      createdTurn: 1,
      updatedTurn: 1,
      expiresOnTurn: 1,
      executionPayload: { x: 0, y: 0, z: 1, buildingType: BuildingType.METAL_MINE },
      cancelReason: null
    });

    const decision = createSupervisor().decide(
      createSnapshot({ metal: 1000, crystal: 1000, deuterium: 1000 }, { turn: 5 }),
      memory,
      []
    );

    expect(decision.accepted[0]?.dedupeKey).toBe('economic:building:0:0:1:METAL_MINE');
    expect(memory.supervisor.pendingCommitments.find((entry) => entry.dedupeKey === 'expired')).toMatchObject({
      status: 'EXPIRED',
      cancelReason: 'expired'
    });
  });

  it('does not let expired commitment history block fresh proposals', () => {
    const memory = createDefaultBotMemoryV2();
    memory.supervisor.pendingCommitments.push({
      commitmentKey: 'expired',
      dedupeKey: 'economic:building:0:0:1:METAL_MINE',
      proposalId: 'expired',
      subsystemId: 'ECONOMIC',
      kind: 'BUILDING',
      targetCoordinates: { x: 0, y: 0, z: 1 },
      requestedResources: { metal: 100, crystal: 0, deuterium: 0 },
      weightedResourceValue: 100,
      budgetScope: 'PLANETARY',
      budgetPlanetKey: '0:0:1',
      budgetIntentSubsystemId: 'ECONOMIC',
      score: 1000,
      status: 'EXPIRED',
      createdTurn: 1,
      updatedTurn: 5,
      expiresOnTurn: 1,
      executionPayload: { x: 0, y: 0, z: 1, buildingType: BuildingType.METAL_MINE },
      cancelReason: 'expired'
    });

    const decision = createSupervisor().decide(
      createSnapshot({ metal: 1000, crystal: 1000, deuterium: 1000 }, { turn: 5 }),
      memory,
      [createBuildingProposal({ expectedValue: 10 })]
    );

    expect(decision.accepted).toHaveLength(1);
    expect(decision.rejected.find((entry) => entry.proposalId === 'new')).toBeUndefined();
  });

  it('keeps the original deadline and lets affordable research proceed while another project waits', () => {
    const supervisor = createSupervisor();
    const memory = createDefaultBotMemoryV2();
    const blocked = createResearchProposal('blocked', 'RESEARCH', TechnologyType.ENERGY_TECHNOLOGY);
    blocked.requestedResources.metal = 9000;
    const available = createResearchProposal('available', 'RESEARCH', TechnologyType.MATERIAL_TECHNOLOGY);
    const snapshot = (turn: number) => createSnapshot(
      { metal: 1000, crystal: 1000, deuterium: 1000 }, { researchLabLevel: 1, turn }
    );
    supervisor.decide(snapshot(1), memory, [blocked]);
    const decision = supervisor.decide(snapshot(2), memory, [available]);
    expect(decision.accepted.map(p => p.proposalId)).toEqual(['available']);
    expect(memory.supervisor.pendingCommitments[0]).toMatchObject({ proposalId: 'blocked', expiresOnTurn: 6 });
    supervisor.decide(snapshot(7), memory, []);
    expect(memory.supervisor.pendingCommitments[0]?.status).toBe('EXPIRED');
  });

  it('prefers exact same-technology overlap when competing research proposals are otherwise tied', () => {
    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 1000, crystal: 1000, deuterium: 1000 },
        { researchLabLevel: 1 }
      ),
      createDefaultBotMemoryV2(),
      [
        createResearchProposal('research-main', 'RESEARCH', TechnologyType.ENERGY_TECHNOLOGY),
        createResearchProposal('research-overlap', 'ECONOMIC', TechnologyType.ENERGY_TECHNOLOGY),
        createResearchProposal('research-other', 'STRATEGIC_DEVELOPMENT', TechnologyType.MATERIAL_TECHNOLOGY)
      ]
    );

    expect(decision.accepted).toHaveLength(1);
    expect(decision.accepted[0]?.requestPayload.technologyType).toBe(TechnologyType.ENERGY_TECHNOLOGY);
  });

  it('prefers exact same-item shipyard overlap when competing production proposals are otherwise tied', () => {
    const decision = createSupervisor().decide(
      createSnapshot(
        { metal: 1000, crystal: 1000, deuterium: 1000 },
        { shipyardLevel: 10, defaultTechLevel: 10 }
      ),
      createDefaultBotMemoryV2(),
      [
        createShipyardProposal('zzz-shipyard-overlap-main', 'STRATEGIC_MILITARY', ShipType.FIGHTER),
        createShipyardProposal('yyy-shipyard-overlap-support', 'WARFARE', ShipType.FIGHTER),
        createShipyardProposal('aaa-shipyard-other', 'STRATEGIC_DEVELOPMENT', ShipType.SPY_PROBE)
      ]
    );

    expect(decision.accepted).toHaveLength(1);
    expect(decision.accepted[0]?.requestPayload.shipType).toBe(ShipType.FIGHTER);
  });
});

function createSupervisor(): BotSupervisorV2 {
  return new BotSupervisorV2({
    mode: 'LIVE',
    enabledSubsystems: {
      economic: true,
      defensive: true,
      warfare: true,
      critical: true,
      strategicDevelopment: true,
      strategicMilitary: true,
      strategicDiplomatic: true,
      weightManager: true
    }
  });
}

function createBuildingProposal(overrides: Partial<BotProposal> = {}): BotProposal {
  return {
    proposalId: 'new',
    subsystemId: 'ECONOMIC',
    kind: 'BUILDING',
    status: 'PROPOSED',
    goalKey: 'goal',
    dedupeKey: 'economic:building:0:0:1:METAL_MINE',
    summary: 'Build metal mine',
    planetId: null,
    targetCoordinates: { x: 0, y: 0, z: 1 },
    expectedValue: 10,
    urgency: 10,
    risk: 0,
    confidence: 10,
    requestedResources: { metal: 100, crystal: 0, deuterium: 0 },
    requestPayload: { x: 0, y: 0, z: 1, buildingType: BuildingType.METAL_MINE },
    blockers: [],
    expiresOnTurn: null,
    debug: {},
    ...overrides
  };
}

function createFleetProposal(
  missionType: FleetMissionType,
  shipType: ShipType,
  overrides: Partial<BotProposal> = {}
): BotProposal {
  return {
    proposalId: 'fleet',
    subsystemId: 'STRATEGIC_DEVELOPMENT',
    kind: 'FLEET_MISSION',
    status: 'PROPOSED',
    goalKey: 'fleet-goal',
    dedupeKey: `fleet:${missionType}`,
    summary: 'Fleet mission',
    planetId: null,
    targetCoordinates: { x: 1, y: 0, z: 1 },
    expectedValue: 100,
    urgency: 50,
    risk: 0,
    confidence: 90,
    requestedResources: { metal: 0, crystal: 0, deuterium: 0 },
    requestPayload: {
      missionType,
      origin: { x: 0, y: 0, z: 1 },
      target: { x: 1, y: 0, z: 1 },
      ships: [{ type: shipType, undamagedAmount: 1, damagedAmount: 0 }],
      carriedBombs: [],
      cargo: { metal: 0, crystal: 0, deuterium: 0 },
      useJumpGate: false,
      bombardmentPriorities: null
    },
    blockers: [],
    expiresOnTurn: null,
    debug: {},
    ...overrides
  };
}

function createRequestDecisionProposal(): BotProposal {
  return {
    proposalId: 'request',
    subsystemId: 'STRATEGIC_DIPLOMATIC',
    kind: 'REQUEST_DECISION',
    status: 'PROPOSED',
    goalKey: 'request',
    dedupeKey: 'request',
    summary: 'Reject request',
    planetId: null,
    targetCoordinates: null,
    expectedValue: 1,
    urgency: 1,
    risk: 0,
    confidence: 90,
    requestedResources: { metal: 0, crystal: 0, deuterium: 0 },
    requestPayload: {
      actionType: 'REQUEST_DECISION',
      requestType: 'SUPPORT',
      requestId: 1,
      decision: 'REJECT',
      approvedResources: null,
      maintenanceApproval: null
    },
    blockers: [],
    expiresOnTurn: null,
    debug: {}
  };
}

function createWeightManagerPlanet(overrides: Partial<ReturnType<typeof createDefaultBotMemoryV2>['weightManager']['planets'][number]> = {}): ReturnType<typeof createDefaultBotMemoryV2>['weightManager']['planets'][number] {
  return {
    coordinates: { x: 0, y: 0, z: 1 },
    economicWeight: 50,
    defensiveWeight: 30,
    warfareWeight: 20,
    avgIndustry: 4,
    avgMilitary: 0,
    avgDefence: 0,
    avgDevelopment: 0,
    selectedFocus: null,
    immaturePlanet: false,
    maturePlanet: true,
    developingPlanet: false,
    developedPlanet: true,
    hubPlanet: true,
    oldPlanet: false,
    budgetScope: 'HYBRID',
    industryFocused: false,
    defenceFocused: false,
    militaryFocused: false,
    developmentFocused: false,
    industryHubPlanet: true,
    damagedPlanet: false,
    inDangerPlanet: false,
    constantlyAttackedPlanet: false,
    veryHeavilyAttackedPlanet: false,
    knownByWarFaction: false,
    recentHostileAttackCountLast20Turns: 0,
    ...overrides
  };
}

function createResearchProposal(
  proposalId: string,
  subsystemId: BotProposal['subsystemId'],
  technologyType: TechnologyType
): BotProposal {
  return {
    proposalId,
    subsystemId,
    kind: 'RESEARCH',
    status: 'PROPOSED',
    goalKey: `research:${technologyType}`,
    dedupeKey: `research:${technologyType}:${proposalId}`,
    summary: `Research ${technologyType}`,
    planetId: null,
    targetCoordinates: { x: 0, y: 0, z: 1 },
    expectedValue: 25,
    urgency: 20,
    risk: 0,
    confidence: 80,
    requestedResources: { metal: 100, crystal: 100, deuterium: 0 },
    requestPayload: { x: 0, y: 0, z: 1, technologyType, helperPlanets: [] },
    blockers: [],
    expiresOnTurn: null,
    debug: {}
  };
}

function createShipyardProposal(
  proposalId: string,
  subsystemId: BotProposal['subsystemId'],
  shipType: ShipType
): BotProposal {
  return {
    proposalId,
    subsystemId,
    kind: 'SHIPYARD',
    status: 'PROPOSED',
    goalKey: `shipyard:${shipType}`,
    dedupeKey: `shipyard:${shipType}:${proposalId}`,
    summary: `Build ${shipType}`,
    planetId: null,
    targetCoordinates: { x: 0, y: 0, z: 1 },
    expectedValue: 25,
    urgency: 20,
    risk: 0,
    confidence: 80,
    requestedResources: { metal: 100, crystal: 100, deuterium: 0 },
    requestPayload: { x: 0, y: 0, z: 1, itemKind: 'ship', shipType, amount: 1 },
    blockers: [],
    expiresOnTurn: null,
    debug: {}
  };
}

function createSnapshot(
  resources: { metal: number; crystal: number; deuterium: number },
  options: {
    turn?: number;
    activeFleetCount?: number;
    maxActiveFleetCount?: number;
    ships?: Partial<Record<ShipType, number>>;
    shipsCompletingNextTurnByType?: Partial<Record<ShipType, number>>;
    shipyardLevel?: number;
    researchLabLevel?: number;
    defaultTechLevel?: number;
  } = {}
): BotWorldSnapshot {
  const defaultTechLevel = options.defaultTechLevel ?? 0;
  return {
    turn: options.turn ?? 1,
    playerId: 1,
    playerName: 'Bot',
    profileId: 'BALANCED',
    planets: [{
      planetId: 1,
      name: 'Home',
      coordinates: { x: 0, y: 0, z: 1 },
      maturityStage: 'BOOTSTRAP',
      tech: {
        energyTechnologyLevel: defaultTechLevel,
        materialTechnologyLevel: defaultTechLevel,
        adaptiveTechnologyLevel: defaultTechLevel,
        computerTechnologyLevel: defaultTechLevel,
        intergalacticResearchNetworkLevel: defaultTechLevel,
        shieldingTechnologyLevel: defaultTechLevel,
        armourTechnologyLevel: defaultTechLevel,
        railgunsWeaponsLevel: defaultTechLevel,
        beamsWeaponsLevel: defaultTechLevel,
        missilesWeaponsLevel: defaultTechLevel,
        fusionDriveLevel: defaultTechLevel,
        hyperspaceDriveLevel: defaultTechLevel,
        hyperspaceTechnologyLevel: defaultTechLevel,
        espionageTechnologyLevel: defaultTechLevel,
        astrophysicsTechnologyLevel: defaultTechLevel,
        gravitonTechnologyLevel: defaultTechLevel
      },
      economy: {
        metalMineLevel: 0,
        crystalMineLevel: 0,
        deuteriumSynthesizerLevel: 0,
        solarLevel: 0,
        nuclearLevel: 0,
        fusionLevel: 0,
        roboticsLevel: 0,
        naniteLevel: 0,
        shipyardLevel: options.shipyardLevel ?? 0,
        researchLabLevel: options.researchLabLevel ?? 0,
        sensorPhalanxLevel: 0,
        jumpGateLevel: 0,
        allianceDepotLevel: 0,
        bombDepotLevel: 0,
        interstellarTradePortLevel: 0,
        metalStorageLevel: 0,
        crystalStorageLevel: 0,
        deuteriumTankLevel: 0,
        averageMineLevel: 0,
        availableEnergy: 0,
        usedEnergy: 0,
        energyGap: 0,
        storagePressure: { metal: 0, crystal: 0, deuterium: 0 },
        storageCapacity: { metal: 0, crystal: 0, deuterium: 0 },
        income: { metal: 0, crystal: 0, deuterium: 0 }
      },
      modifiers: {} as BotWorldSnapshot['planets'][number]['modifiers'],
      power: {
        industryPower: 1,
        researchPower: 1,
        buildingQueueRemainingEtc: 0,
        researchQueueRemainingEtc: 0,
        maxBuildingQueueLength: 1,
        shipyardPower: 1,
        shipyardQueueRemainingEtc: 0,
        maxShipyardQueueLength: 1
      },
      queues: {
        buildingQueueLength: 0,
        shipyardQueueLength: 0,
        hasActiveResearch: false,
        isResearchHelper: false,
        queuedBuildingTypes: [],
        queuedDefenceTypes: [],
        queuedShipTypes: [],
        shipsCompletingNextTurnByType: options.shipsCompletingNextTurnByType ?? {},
        currentResearchType: null
      },
      defense: {
        bunkerLevel: 0,
        avgIndustryLevel: 0,
        planetSize: 100,
        knownByWarFaction: false,
        recentHostileAttackCountLast20Turns: 0,
        recentHostileAttackCountLast100Turns: 0,
        recentHostileAttackStep: 0,
        totalBunkerValue: 0,
        totalInstalledDefenseValue: 0,
        installedCountByType: {},
        installedValueByType: {}
      },
      ships: {
        undamagedCountByType: options.ships ?? {},
        damagedCountByType: {},
        installedCountByType: options.ships ?? {},
        installedValueByType: {},
        totalInstalledShipValue: 0
      },
      infrastructure: {} as BotWorldSnapshot['planets'][number]['infrastructure'],
      localResources: resources,
      blockers: {
        energyStarved: false,
        storageBlocked: false,
        queueSaturated: false,
        missingRoboticsForGrowth: false
      }
    }],
    empire: {
      ownedPlanetCount: 1,
      computerTechnologyLevel: 0,
      imperiumFleetCap: 0,
      activeFleetCount: options.activeFleetCount ?? 0,
      maxActiveFleetCount: options.maxActiveFleetCount ?? 0,
      activeColonizeFleetCount: 0,
      totalResources: resources,
      atWar: false,
      hasCriticalEnergyProblem: false,
      hasCriticalStorageProblem: false,
      intelCandidates: [],
      strategicMilitaryTargets: [],
      strategicDiplomaticFactions: []
    },
    flags: {
      shadowMode: false,
      currentBotStillExecutes: false,
      mode: 'LIVE'
    }
  };
}
