import { GameNumberPipe } from '../../i18n/game-number.pipe';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { GameApiService } from '../../core/game-api.service';
import { GameStateService } from '../../core/game-state.service';
import { PlayerSessionService } from '../../core/player-session.service';
import { resolveApiErrorMessage } from '../../i18n/api-message.utils';
import { I18nPipe } from '../../i18n/i18n.pipe';
import { resolveMissionCheckText } from '../../i18n/mission-check.utils';
import { I18nService } from '../../i18n/i18n.service';
import { BuildingBlueprintsFactory } from '../../factories/building-blueprints.factory';
import { DefenceBlueprintsFactory } from '../../factories/defence-blueprints.factory';
import { ShipBlueprintsFactory } from '../../factories/ship-blueprints.factory';
import {
  BombardmentPriorities,
  BombardmentPrioritySelection,
  BombardmentPriorityTarget,
  emptyBombardmentPriorities,
  normalizeBombardmentPriorities,
} from '../../models/bombardment/bombardment-priority';
import { BuildingType } from '../../models/enums/building-type';
import { DefenceType } from '../../models/enums/defence-type';
import { FleetMissionType } from '../../models/enums/fleet-mission-type';
import { ShipPurpose } from '../../models/enums/ship-purpose';
import { ShipType } from '../../models/enums/ship-type';
import { TechnologyType } from '../../models/enums/technology-type';
import { Defence } from '../../models/defences/defence';
import {
  countPlanetaryBombs,
  isPlanetaryBombDefenceType,
} from '../../models/defences/planetary-bomb';
import { Fleet, FleetState } from '../../models/fleets/fleet';
import { ManyDefences } from '../../models/defences/many-defences';
import { ManyShips } from '../../models/fleets/many-ships';
import type {
  ClientReportDataDto,
  CreateFleetBombSelectionEntry,
  ClientCoordinates,
  ClientPlanetDto,
  CreateFleetMissionRequest,
  CreateFleetShipSelectionEntry,
} from '../../models/game-api-types';
import { Ship } from '../../models/fleets/ship';
import { calculateJumpGateCapacity } from '../../models/jump-gates/jump-gate-capacity';
import { calculateJumpGateTravelCost } from '../../models/jump-gates/jump-gate-travel-cost';
import { FleetMissionRegistry } from '../../models/missions/fleet-mission-registry';
import type { MissionPlannerContext } from '../../models/missions/mission-context';
import { calculateRepairCapabilityFromEntries } from '../../models/repairs/ship-repair-capability';
import {
  fleetFuelCostForDistance,
  fleetTravelTurnsForDistance,
  fleetTravelWorstShipModifier,
  maxActiveFleets,
} from '../../models/tech/technology-effects';
import { TooltipDirective } from '../../shared/tooltip/tooltip.directive';
import { TutorialService } from '../../tutorial/tutorial.service';
import { TopMenuComponent } from '../ui/top-menu/top-menu.component';
import { MiniPlanetPreviewComponent } from '../ui/mini-planet-preview/mini-planet-preview.component';

type MissionOption = {
  type: FleetMissionType;
  label: string;
  description: string;
};

type ShipSelectionRowVm = {
  type: ShipType;
  label: string;
  imagePath: string;
  purposes: ShipPurpose[];
  available: number;
  availableUndamaged: number;
  availableDamaged: number;
  selected: number;
  selectedUndamaged: number;
  selectedDamaged: number;
  cargoCapacity: number;
  hangarCapacity: number;
  hasWeapons: boolean;
  canJump: boolean;
  isRelevant: boolean;
  isRequired: boolean;
  isUnavailable: boolean;
};

type MissionWarningVm = {
  text: string;
  severity: 'error' | 'note';
};

type BombSelectionRowVm = {
  type: DefenceType;
  label: string;
  available: number;
  selected: number;
  size: number;
  hull: number;
  shots: number;
  damage: number;
};

type BombardmentPriorityOptionVm = {
  value: BombardmentPrioritySelection;
  label: string;
};

type BombardmentPriorityGroupVm = {
  label: string;
  options: BombardmentPriorityOptionVm[];
};

const PHASE_ONE_MISSION_TYPES: FleetMissionType[] = [
  FleetMissionType.ATTACK,
  FleetMissionType.MOVE,
  FleetMissionType.DEFEND,
  FleetMissionType.TRANSPORT,
  FleetMissionType.ARMAMENT_DELIVERY,
  FleetMissionType.SPY,
  FleetMissionType.BOMBARD,
  FleetMissionType.SIEGE,
  FleetMissionType.RECYCLE,
  FleetMissionType.REPAIR,
  FleetMissionType.COLONIZE,
];

const MISSION_REGISTRY = FleetMissionRegistry.createDefault();

@Component({
  selector: 'app-mission-planner-view',
  imports: [GameNumberPipe, FormsModule, TopMenuComponent, MiniPlanetPreviewComponent, TooltipDirective, I18nPipe],
  templateUrl: './mission-planner-view.component.html',
})
export class MissionPlannerViewComponent implements OnInit {
  protected readonly resourceIcons = {
    metal: 'images/icons/small/metal.png',
    crystal: 'images/icons/small/crystal.png',
    deuterium: 'images/icons/small/deuter.png',
  } as const;

  protected readonly shipPurpose = ShipPurpose;
  protected readonly bombardmentPriorityTarget = BombardmentPriorityTarget;
  protected readonly missionOptions: MissionOption[];

  protected selectedMissionType = FleetMissionType.MOVE;
  protected isLoading = false;
  protected isLaunching = false;
  protected loadError: string | null = null;
  protected launchError: string | null = null;
  protected launchNotice: string | null = null;
  protected targetLookupError: string | null = null;
  protected ownedPlanets: ClientPlanetDto[] = [];
  protected activeFleets: Fleet[] = [];
  protected selectedOriginPlanet: ClientPlanetDto | null = null;
  protected selectedOriginFleet: Fleet | null = null;
  protected selectedTargetPlanet: ClientPlanetDto | null = null;
  protected originCoordinatesInput = '';
  protected targetCoordinatesInput = '';
  protected cargoMetal = 0;
  protected cargoCrystal = 0;
  protected cargoDeuterium = 0;
  protected useJumpGate = false;
  protected speedSelectorEnabled = false;
  protected fleetTemplatesEnabled = false;
  protected bombardmentPriorities: BombardmentPriorities = emptyBombardmentPriorities();
  protected readonly bombardmentPriorityGroups: BombardmentPriorityGroupVm[];
  protected readonly purposeFilters = new Map<ShipPurpose, boolean>([
    [ShipPurpose.MILITARY, true],
    [ShipPurpose.BOMBER, true],
    [ShipPurpose.CARGO, true],
    [ShipPurpose.UTILITY, true],
    [ShipPurpose.CARRIER, true],
    [ShipPurpose.RECYCLING, true],
  ]);

  private readonly shipBlueprintsByType = new Map<ShipType, Ship>();
  private readonly bombBlueprintsByType = new Map<DefenceType, Defence>();
  private readonly buildingBlueprintsByType =
    BuildingBlueprintsFactory.fromDefaultJson().buildingsMap;
  private readonly undamagedShipSelectionByType = new Map<ShipType, number>();
  private readonly damagedShipSelectionByType = new Map<ShipType, number>();
  private readonly bombSelectionByType = new Map<DefenceType, number>();
  private pendingOriginCoordinates: ClientCoordinates | null = null;
  private pendingTargetCoordinates: ClientCoordinates | null = null;
  private pendingMissionType: FleetMissionType | null = null;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly gameApi: GameApiService,
    private readonly gameState: GameStateService,
    private readonly playerSession: PlayerSessionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly tutorialService: TutorialService,
    private readonly i18n: I18nService,
  ) {
    const shipBlueprints = ShipBlueprintsFactory.fromDefaultJson();
    for (const [shipType, ship] of shipBlueprints.shipsMap.entries()) {
      this.shipBlueprintsByType.set(shipType, ship);
      this.undamagedShipSelectionByType.set(shipType, 0);
      this.damagedShipSelectionByType.set(shipType, 0);
    }

    const defenceBlueprints = DefenceBlueprintsFactory.fromDefaultJson();
    for (const [defenceType, defence] of defenceBlueprints.defencesMap.entries()) {
      if (!isPlanetaryBombDefenceType(defenceType)) {
        continue;
      }

      this.bombBlueprintsByType.set(defenceType, defence);
      this.bombSelectionByType.set(defenceType, 0);
    }

    const buildingBlueprints = BuildingBlueprintsFactory.fromDefaultJson();
    this.missionOptions = MISSION_REGISTRY.supportedMissions(PHASE_ONE_MISSION_TYPES).map(
      (mission) => ({
        type: mission.missionType,
        label: mission.name,
        description: this.resolveMissionDescription(mission.description),
      }),
    );

    const resourceOptions: BombardmentPriorityOptionVm[] = [];
    const facilityOptions: BombardmentPriorityOptionVm[] = [];
    for (const [buildingType, building] of buildingBlueprints.buildingsMap.entries()) {
      const option = {
        value: buildingType,
        label: buildingType,
      } satisfies BombardmentPriorityOptionVm;
      if (building.isFacility) {
        facilityOptions.push(option);
      } else {
        resourceOptions.push(option);
      }
    }

    this.bombardmentPriorityGroups = [
      {
        label: this.i18n.t('missionPlanner.bombardment.groups.categories'),
        options: [
          {
            value: BombardmentPriorityTarget.DEFENCES,
            label: this.i18n.t('missionPlanner.bombardment.labels.defences'),
          },
          {
            value: BombardmentPriorityTarget.DEFENCES_CAN_SHOOT_TO_ORBIT,
            label: this.i18n.t('missionPlanner.bombardment.labels.defencesCanShootToOrbit'),
          },
          {
            value: BombardmentPriorityTarget.DEFENCES_CANNOT_SHOOT_TO_ORBIT,
            label: this.i18n.t('missionPlanner.bombardment.labels.defencesCannotShootToOrbit'),
          },
          {
            value: BombardmentPriorityTarget.RESOURCE_BUILDINGS,
            label: this.i18n.t('missionPlanner.bombardment.labels.resourceBuildings'),
          },
          {
            value: BombardmentPriorityTarget.FACILITIES,
            label: this.i18n.t('missionPlanner.bombardment.labels.facilities'),
          },
        ],
      },
      {
        label: this.i18n.t('missionPlanner.bombardment.groups.resourceBuildings'),
        options: resourceOptions.sort((left, right) => left.label.localeCompare(right.label)),
      },
      {
        label: this.i18n.t('missionPlanner.bombardment.groups.facilities'),
        options: facilityOptions.sort((left, right) => left.label.localeCompare(right.label)),
      },
    ];
  }

  public ngOnInit(): void {
    this.readRoutePrefill();
    this.loadPlannerData();
  }

  protected missionDescription(): string {
    return this.resolveMissionDescription(this.currentMission().description);
  }

  protected missionAllowsCargo(): boolean {
    return this.currentMission().blueprint.shipRules.allowCargo;
  }

  protected planetsWithAvailableShips(): ClientPlanetDto[] {
    return this.ownedPlanets.filter((planet) => this.totalAvailableShips(planet) > 0);
  }

  protected remoteOriginFleets(): Fleet[] {
    return this.activeFleets.filter(
      (fleet) => fleet.state === FleetState.ORBITING && ManyShips.totalShipsCount(fleet.ships) > 0,
    );
  }

  protected totalAvailableShips(planet: ClientPlanetDto): number {
    // TODO: Distinguish damaged-vs-ready launch availability once fleet readiness is redesigned.
    return ManyShips.totalShipsCount(planet.objects.ships);
  }

  protected totalFleetShips(fleet: Fleet): number {
    return ManyShips.totalShipsCount(fleet.ships);
  }

  protected totalSelectedShips(): number {
    let total = 0;
    for (const amount of this.undamagedShipSelectionByType.values()) {
      total += amount;
    }
    for (const amount of this.damagedShipSelectionByType.values()) {
      total += amount;
    }

    return total;
  }

  protected jumpGateCapacitySelectedShips(): number {
    let total = 0;
    for (const [shipType, amount] of this.undamagedShipSelectionByType.entries()) {
      if (this.shipBlueprintsByType.get(shipType)?.canJump) {
        total += amount;
      }
    }
    for (const [shipType, amount] of this.damagedShipSelectionByType.entries()) {
      if (this.shipBlueprintsByType.get(shipType)?.canJump) {
        total += amount;
      }
    }

    return total;
  }

  protected selectedShipRows(): ShipSelectionRowVm[] {
    const originPlanet = this.selectedOriginPlanet;
    const availableByType = this.availableShipCounts(originPlanet);
    const availableUndamagedByType = this.availableUndamagedShipCounts(originPlanet);
    const availableDamagedByType = this.availableDamagedShipCounts(originPlanet);
    const rows: ShipSelectionRowVm[] = [];

    for (const [shipType, ship] of this.shipBlueprintsByType.entries()) {
      const selected = this.selectedShipAmount(shipType);
      if (selected <= 0 && !this.matchesPurposeFilter(ship)) {
        continue;
      }

      const available = availableByType.get(shipType) ?? 0;
      const availableUndamaged = availableUndamagedByType.get(shipType) ?? 0;
      const availableDamaged = availableDamagedByType.get(shipType) ?? 0;
      rows.push({
        type: shipType,
        label: ship.getName(),
        imagePath: ship.imagePath,
        purposes: Array.from(ship.purposes.values()),
        available,
        availableUndamaged,
        availableDamaged,
        selected,
        selectedUndamaged: this.selectedUndamagedShipAmount(shipType),
        selectedDamaged: this.selectedDamagedShipAmount(shipType),
        cargoCapacity: ship.cargoCapacity,
        hangarCapacity: ship.hangarCapacity,
        hasWeapons: ship.weapons.length > 0,
        canJump: ship.canJump,
        isRelevant: this.currentMission().isShipRelevant(shipType, ship),
        isRequired: this.currentMission().isShipRequired(shipType),
        isUnavailable: available <= 0,
      });
    }

    return rows;
  }

  protected warningRows(): MissionWarningVm[] {
    const warnings = this.currentMission()
      .getPlannerChecks(this.buildPlannerContext())
      .map((warning) => ({
        text: resolveMissionCheckText(this.i18n, warning),
        severity: warning.severity,
      }));
    if (this.useJumpGate) {
      warnings.push(...this.jumpGateWarningRows());
    }
    if (this.usedBombHangarCapacity() > this.totalBomberHangarCapacity()) {
      warnings.push({
        text: this.i18n.t('missionPlanner.warnings.bomberHangar'),
        severity: 'error',
      });
    }
    if (
      this.selectedMissionType === FleetMissionType.REPAIR &&
      this.selectedRepairCapability().shipRepair + this.selectedRepairCapability().droneRepair <= 0
    ) {
      warnings.push({
        text: this.i18n.t('missionPlanner.warnings.noRepairCapacity'),
        severity: 'note',
      });
    }

    return warnings;
  }

  protected canLaunch(): boolean {
    return !this.isLaunching && this.warningRows().every((warning) => warning.severity !== 'error');
  }

  protected activeFleetCount(): number {
    return this.activeFleets.length;
  }

  protected maxActiveFleetCount(): number {
    return maxActiveFleets(this.techLevel(TechnologyType.COMPUTER_TECHNOLOGY));
  }

  protected activeFleetCountLabel(): string {
    return `${this.activeFleetCount()}/${this.maxActiveFleetCount()}`;
  }

  protected currentOriginNameLabel(): string {
    if (this.selectedOriginFleet) {
      return `Fleet #${this.selectedOriginFleet.fleetId} @ ${this.selectedOriginFleet.targetPlanetName}`;
    }

    return this.selectedOriginPlanet
      ? `${this.selectedOriginPlanet.basicInfo.name} (${this.originCoordinatesInput})`
      : this.i18n.t('missionPlanner.jumpGate.hintSelectOrigin');
  }

  private resolveMissionDescription(value: string): string {
    return value.startsWith('missionPlanner.') ? this.i18n.t(value) : value;
  }

  protected totalCargoCapacity(): number {
    let total = 0;
    for (const entry of this.selectedShipEntries()) {
      const blueprint = this.shipBlueprintsByType.get(entry.type);
      total += (blueprint?.cargoCapacity ?? 0) * this.selectedShipSelectionAmount(entry);
    }

    return total;
  }

  protected totalHangarCapacity(): number {
    let total = 0;
    for (const entry of this.selectedShipEntries()) {
      const blueprint = this.shipBlueprintsByType.get(entry.type);
      if (!blueprint || !blueprint.canJump || blueprint.hangarCapacity <= 0) {
        continue;
      }

      total += blueprint.hangarCapacity * this.selectedShipSelectionAmount(entry);
    }

    return total;
  }

  protected totalBomberHangarCapacity(): number {
    let total = 0;
    for (const entry of this.selectedShipEntries()) {
      const blueprint = this.shipBlueprintsByType.get(entry.type);
      if (
        !blueprint ||
        !blueprint.canJump ||
        blueprint.hangarCapacity <= 0 ||
        !blueprint.purposes.has(ShipPurpose.BOMBER)
      ) {
        continue;
      }

      total += blueprint.hangarCapacity * this.selectedShipSelectionAmount(entry);
    }

    return total;
  }

  protected usedCargoCapacity(): number {
    return this.cargoMetal + this.cargoCrystal + this.cargoDeuterium;
  }

  protected remainingCargoCapacity(): number {
    return this.totalCargoCapacity() - this.usedCargoCapacity();
  }

  protected usedHangarCapacity(): number {
    let total = 0;
    for (const entry of this.selectedShipEntries()) {
      const blueprint = this.shipBlueprintsByType.get(entry.type);
      if (!blueprint || blueprint.canJump || blueprint.size <= 0) {
        continue;
      }

      total += blueprint.size * this.selectedShipSelectionAmount(entry);
    }

    for (const entry of this.selectedBombEntries()) {
      const blueprint = this.bombBlueprintsByType.get(entry.type);
      if (!blueprint) {
        continue;
      }

      total += blueprint.size * entry.amount;
    }

    return total;
  }

  protected usedBombHangarCapacity(): number {
    let total = 0;
    for (const entry of this.selectedBombEntries()) {
      const blueprint = this.bombBlueprintsByType.get(entry.type);
      if (!blueprint) {
        continue;
      }

      total += blueprint.size * entry.amount;
    }

    return total;
  }

  protected totalSelectedBombs(): number {
    return this.selectedBombEntries().reduce((sum, entry) => sum + entry.amount, 0);
  }

  protected supportsBombardmentPriorities(): boolean {
    return (
      this.selectedMissionType === FleetMissionType.BOMBARD ||
      this.selectedMissionType === FleetMissionType.SIEGE
    );
  }

  protected supportsJumpGate(): boolean {
    return (
      this.selectedMissionType === FleetMissionType.MOVE ||
      this.selectedMissionType === FleetMissionType.DEFEND ||
      this.selectedMissionType === FleetMissionType.TRANSPORT ||
      this.selectedMissionType === FleetMissionType.REPAIR
    );
  }

  protected canToggleJumpGate(): boolean {
    return !this.selectedOriginFleet && this.supportsJumpGate() && this.targetHasKnownJumpGate();
  }

  protected jumpGateHint(): string {
    if (!this.supportsJumpGate()) {
      return this.i18n.t('missionPlanner.jumpGate.hintUnsupported');
    }

    if (!this.selectedTargetPlanet) {
      return this.i18n.t('missionPlanner.jumpGate.hintSelectTarget');
    }

    if (this.selectedOriginFleet) {
      return this.i18n.t('missionPlanner.jumpGate.hintRemoteOrigin');
    }

    if (!this.targetHasKnownJumpGate()) {
      return this.i18n.t('missionPlanner.jumpGate.hintNoTargetGate');
    }

    if (!this.selectedOriginPlanet) {
      return this.i18n.t('missionPlanner.jumpGate.hintSelectOrigin');
    }

    if (this.jumpGateLevelForOwnedPlanet(this.selectedOriginPlanet) <= 0) {
      return this.i18n.t('missionPlanner.jumpGate.hintNoOriginGate');
    }

    if (this.isForeignJumpGateTarget()) {
      return this.i18n.t('missionPlanner.jumpGate.hintForeignApproval');
    }

    return this.i18n.t('missionPlanner.jumpGate.hintReady');
  }

  protected setUseJumpGate(enabled: boolean): void {
    this.useJumpGate = enabled && this.canToggleJumpGate();
    this.launchError = null;
    this.launchNotice = null;
  }

  protected bombardmentPriorityValue(
    slot: keyof BombardmentPriorities,
  ): BombardmentPrioritySelection | '' {
    return this.bombardmentPriorities[slot] ?? '';
  }

  protected setBombardmentPriority(slot: keyof BombardmentPriorities, value: string): void {
    const normalizedValue = value.trim();
    const nextPriorities = normalizeBombardmentPriorities({
      ...this.bombardmentPriorities,
      [slot]: normalizedValue.length > 0 ? (normalizedValue as BombardmentPrioritySelection) : null,
    });
    this.bombardmentPriorities = nextPriorities;
  }

  protected isBombardmentPriorityOptionDisabled(
    slot: keyof BombardmentPriorities,
    option: BombardmentPrioritySelection,
  ): boolean {
    return (['main', 'secondary', 'tertiary'] as const).some(
      (otherSlot) => otherSlot !== slot && this.bombardmentPriorities[otherSlot] === option,
    );
  }

  protected selectedBombRows(): BombSelectionRowVm[] {
    const availableByType = this.availableBombCounts(this.selectedOriginPlanet);
    const rows: BombSelectionRowVm[] = [];

    for (const [type, blueprint] of this.bombBlueprintsByType.entries()) {
      const available = availableByType.get(type) ?? 0;
      const selected = this.selectedBombAmount(type);
      if (available <= 0 && selected <= 0) {
        continue;
      }

      const bombWeapon = blueprint.weapons[0];
      rows.push({
        type,
        label: blueprint.getName(),
        available,
        selected,
        size: blueprint.size,
        hull: blueprint.hullPointsCapacity,
        shots: bombWeapon?.shots ?? 0,
        damage: bombWeapon?.dmg ?? 0,
      });
    }

    return rows;
  }

  protected shipRepairCapabilityLabel(): string {
    return `${this.selectedRepairCapability().shipRepair}`;
  }

  protected droneRepairCapabilityLabel(): string {
    return `${this.selectedRepairCapability().droneRepair}`;
  }

  protected distancePreview(): number {
    if (!this.currentOriginCoordinates() || !this.selectedTargetPlanet) {
      return 0;
    }

    const origin = this.currentOriginCoordinates();
    if (!origin) {
      return 0;
    }
    const target = this.selectedTargetPlanet.coordinates;
    return (
      Math.abs(origin.x - target.x) + Math.abs(origin.y - target.y) + Math.abs(origin.z - target.z)
    );
  }

  protected travelTurnsPreview(): number {
    return this.useJumpGate
      ? 1
      : fleetTravelTurnsForDistance(
          this.distancePreview(),
          this.techLevel(TechnologyType.FUSION_DRIVE),
          this.techLevel(TechnologyType.HYPERSPACE_DRIVE),
          this.techLevel(TechnologyType.GRAVITON_TECHNOLOGY),
          this.selectedTravelShipAmounts(),
        );
  }

  protected travelFormulaLabel(): string {
    if (this.useJumpGate) {
      return this.i18n.t('missionPlanner.travel.formulaJumpGate');
    }

    return this.i18n.t('missionPlanner.travel.formulaEta');
  }

  protected travelFormulaDetailLabel(): string {
    if (this.useJumpGate) {
      return this.i18n.t('missionPlanner.travel.formulaDriveIgnored');
    }

    const startupComponent = 4 / (1 + this.techLevel(TechnologyType.FUSION_DRIVE) / 3);
    const distanceComponent =
      this.distancePreview() / (1 + this.techLevel(TechnologyType.HYPERSPACE_DRIVE) / 6);
    const gravitonTechnologyLevel = this.techLevel(TechnologyType.GRAVITON_TECHNOLOGY);
    const multiplier = 1 + this.travelShipModifier();

    return this.i18n.t('missionPlanner.travel.formulaCurrent', {
      startup: this.formatTravelFormulaValue(startupComponent),
      distance: this.formatTravelFormulaValue(distanceComponent),
      graviton: gravitonTechnologyLevel,
      multiplier: this.formatTravelFormulaValue(multiplier),
      turns: this.travelTurnsPreview(),
    });
  }

  protected travelTechSummaryLabel(): string {
    return this.i18n.t('missionPlanner.travel.techSummary', {
      fusion: this.techLevel(TechnologyType.FUSION_DRIVE),
      hyperspaceDrive: this.techLevel(TechnologyType.HYPERSPACE_DRIVE),
      graviton: this.techLevel(TechnologyType.GRAVITON_TECHNOLOGY),
    });
  }

  protected travelShipModifierSummaryLabel(): string {
    const modifier = this.travelShipModifier();
    if (modifier === 0) {
      return this.i18n.t('missionPlanner.travel.shipModifierNeutral');
    }

    const percent = Math.round(modifier * 100);
    const sign = percent > 0 ? '+' : '';
    return this.i18n.t('missionPlanner.travel.shipModifier', {
      modifier: `${sign}${percent}%`,
    });
  }

  protected travelFormulaTooltipLabel(): string {
    return [
      this.travelFormulaLabel(),
      this.travelFormulaDetailLabel(),
      this.travelShipModifierSummaryLabel(),
      this.travelTechSummaryLabel(),
    ].join('\n');
  }

  protected fuelCostPreview(): number {
    if (this.useJumpGate) {
      return this.jumpGateTravelCostPreview();
    }

    return fleetFuelCostForDistance(
      this.distancePreview(),
      this.selectedTravelShipAmounts(),
      this.currentMission().minimumFuelReserves,
      this.techLevel(TechnologyType.FUSION_DRIVE),
      this.techLevel(TechnologyType.HYPERSPACE_TECHNOLOGY),
      this.techLevel(TechnologyType.HYPERSPACE_DRIVE),
    );
  }

  protected onMissionTypeChange(): void {
    this.launchError = null;
    this.launchNotice = null;
    if (!this.supportsJumpGate()) {
      this.useJumpGate = false;
    }
    this.normalizeShipSelectionForMission();
  }

  protected purposeFilterEntries(): Array<{ purpose: ShipPurpose; checked: boolean }> {
    return Array.from(this.purposeFilters.entries()).map(([purpose, checked]) => ({
      purpose,
      checked,
    }));
  }

  protected togglePurposeFilter(purpose: ShipPurpose, enabled: boolean): void {
    this.purposeFilters.set(purpose, enabled);
  }

  protected selectMissionType(missionType: FleetMissionType): void {
    this.selectedMissionType = missionType;
    this.onMissionTypeChange();
  }

  protected applyTargetCoordinatesInput(): void {
    const coordinates = this.parseCoordinates(this.targetCoordinatesInput);
    if (!coordinates) {
      this.targetLookupError = this.i18n.t('missionPlanner.errors.targetFormat');
      return;
    }

    this.resolveTargetPlanet(coordinates);
  }

  protected selectOriginPlanet(planet: ClientPlanetDto): void {
    this.selectedOriginPlanet = planet;
    this.selectedOriginFleet = null;
    this.originCoordinatesInput = this.coordinatesLabel(planet.coordinates);
    this.launchError = null;
    this.launchNotice = null;
    if (!this.canToggleJumpGate()) {
      this.useJumpGate = false;
    }
    this.normalizeShipSelectionForMission();
  }

  protected selectOriginFleet(fleet: Fleet): void {
    this.selectedOriginFleet = fleet;
    this.selectedOriginPlanet = null;
    this.originCoordinatesInput = this.coordinatesLabel({
      x: fleet.target.x,
      y: fleet.target.y,
      z: fleet.target.z,
    });
    this.useJumpGate = false;
    this.launchError = null;
    this.launchNotice = null;
    this.normalizeShipSelectionForMission();
  }

  protected chooseTargetPlanet(planet: ClientPlanetDto): void {
    this.resolveTargetPlanet(planet.coordinates, planet);
  }

  protected selectedOriginMatches(planet: ClientPlanetDto): boolean {
    return !this.selectedOriginFleet && this.selectedOriginPlanet
      ? this.sameCoordinates(this.selectedOriginPlanet.coordinates, planet.coordinates)
      : false;
  }

  protected selectedOriginFleetMatches(fleet: Fleet): boolean {
    return this.selectedOriginFleet?.fleetId === fleet.fleetId;
  }

  protected selectedTargetMatches(planet: ClientPlanetDto): boolean {
    return this.selectedTargetPlanet
      ? this.sameCoordinates(this.selectedTargetPlanet.coordinates, planet.coordinates)
      : false;
  }

  protected selectedShipAmount(shipType: ShipType): number {
    return this.selectedUndamagedShipAmount(shipType) + this.selectedDamagedShipAmount(shipType);
  }

  protected selectedUndamagedShipAmount(shipType: ShipType): number {
    return this.undamagedShipSelectionByType.get(shipType) ?? 0;
  }

  protected selectedDamagedShipAmount(shipType: ShipType): number {
    return this.damagedShipSelectionByType.get(shipType) ?? 0;
  }

  protected maxUndamagedShipAmount(shipType: ShipType): number {
    return this.availableUndamagedShipCounts(this.selectedOriginPlanet).get(shipType) ?? 0;
  }

  protected maxDamagedShipAmount(shipType: ShipType): number {
    return this.availableDamagedShipCounts(this.selectedOriginPlanet).get(shipType) ?? 0;
  }

  protected setUndamagedShipAmount(shipType: ShipType, value: string | number): void {
    const raw = typeof value === 'string' ? Number.parseInt(value, 10) : value;
    const normalized = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    const capped = Math.min(normalized, this.maxUndamagedShipAmount(shipType));
    this.undamagedShipSelectionByType.set(shipType, capped);
    this.normalizeShipSelectionForMission();
  }

  protected setDamagedShipAmount(shipType: ShipType, value: string | number): void {
    const raw = typeof value === 'string' ? Number.parseInt(value, 10) : value;
    const normalized = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    const capped = Math.min(normalized, this.maxDamagedShipAmount(shipType));
    this.damagedShipSelectionByType.set(shipType, capped);
    this.normalizeShipSelectionForMission();
  }

  protected fillMaxUndamaged(shipType: ShipType): void {
    this.undamagedShipSelectionByType.set(shipType, this.maxUndamagedShipAmount(shipType));
    this.normalizeShipSelectionForMission();
  }

  protected fillMaxDamaged(shipType: ShipType): void {
    this.damagedShipSelectionByType.set(shipType, this.maxDamagedShipAmount(shipType));
    this.normalizeShipSelectionForMission();
  }

  protected clearUndamagedShip(shipType: ShipType): void {
    this.undamagedShipSelectionByType.set(shipType, 0);
  }

  protected clearDamagedShip(shipType: ShipType): void {
    this.damagedShipSelectionByType.set(shipType, 0);
  }

  protected clearShip(shipType: ShipType): void {
    this.clearUndamagedShip(shipType);
    this.clearDamagedShip(shipType);
  }

  protected clearAllShips(): void {
    for (const shipType of this.shipBlueprintsByType.keys()) {
      this.undamagedShipSelectionByType.set(shipType, 0);
      this.damagedShipSelectionByType.set(shipType, 0);
    }
  }

  protected selectedBombAmount(defenceType: DefenceType): number {
    return this.bombSelectionByType.get(defenceType) ?? 0;
  }

  protected maxBombAmount(defenceType: DefenceType): number {
    const available = this.availableBombCounts(this.selectedOriginPlanet).get(defenceType) ?? 0;
    const blueprint = this.bombBlueprintsByType.get(defenceType);
    if (!blueprint) {
      return 0;
    }

    const usedWithoutThisType =
      this.usedBombHangarCapacity() - this.selectedBombAmount(defenceType) * blueprint.size;
    const remainingBomberHangar = Math.max(
      0,
      this.totalBomberHangarCapacity() - usedWithoutThisType,
    );
    const hangarLimitedAmount =
      blueprint.size <= 0 ? available : Math.floor(remainingBomberHangar / blueprint.size);
    return Math.max(0, Math.min(available, hangarLimitedAmount));
  }

  protected setBombAmount(defenceType: DefenceType, value: string | number): void {
    const raw = typeof value === 'string' ? Number.parseInt(value, 10) : value;
    const normalized = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    const capped = Math.min(normalized, this.maxBombAmount(defenceType));
    this.bombSelectionByType.set(defenceType, capped);
    this.normalizeShipSelectionForMission();
  }

  protected fillMaxBomb(defenceType: DefenceType): void {
    this.bombSelectionByType.set(defenceType, this.maxBombAmount(defenceType));
    this.normalizeShipSelectionForMission();
  }

  protected clearBomb(defenceType: DefenceType): void {
    this.bombSelectionByType.set(defenceType, 0);
    this.normalizeShipSelectionForMission();
  }

  protected clearAllBombs(): void {
    for (const defenceType of this.bombBlueprintsByType.keys()) {
      this.bombSelectionByType.set(defenceType, 0);
    }
  }

  protected launchMission(): void {
    const originCoordinates = this.currentOriginCoordinates();
    if (!this.canLaunch() || !originCoordinates || !this.selectedTargetPlanet) {
      return;
    }

    const session = this.playerSession.load();
    if (!session) {
      this.launchError = this.i18n.t('missionPlanner.errors.noSession');
      return;
    }

    const request: CreateFleetMissionRequest = {
      missionType: this.selectedMissionType,
      origin: originCoordinates,
      originFleetId: this.selectedOriginFleet?.fleetId ?? null,
      target: this.selectedTargetPlanet.coordinates,
      ships: this.selectedShipEntries(),
      carriedBombs: this.selectedBombEntries(),
      cargo: {
        metal: this.cargoMetal,
        crystal: this.cargoCrystal,
        deuterium: this.cargoDeuterium,
      },
      useJumpGate: this.useJumpGate,
      bombardmentPriorities: this.supportsBombardmentPriorities()
        ? normalizeBombardmentPriorities(this.bombardmentPriorities)
        : undefined,
    };

    this.isLaunching = true;
    this.launchError = null;
    this.launchNotice = null;

    this.gameApi
      .createFleetMission(request, session.token)
      .pipe(
        finalize(() => {
          this.isLaunching = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          this.ownedPlanets = this.sortPlanets(response.ownedPlanets);
          this.activeFleets = [...response.activeFleets];
          this.launchNotice = response.message ?? null;
          this.selectedOriginPlanet = this.findOwnedPlanet(
            this.selectedOriginPlanet?.coordinates ?? null,
          );
          this.selectedOriginFleet = this.selectedOriginFleet
            ? (this.activeFleets.find(
                (fleet) => fleet.fleetId === this.selectedOriginFleet?.fleetId,
              ) ?? null)
            : null;
          if (this.selectedOriginFleet?.state !== FleetState.ORBITING) {
            this.selectedOriginFleet = null;
          }
          this.selectedTargetPlanet =
            this.findOwnedPlanet(this.selectedTargetPlanet?.coordinates ?? null) ??
            this.selectedTargetPlanet;
          this.clearAllShips();
          this.clearAllBombs();
          this.cargoMetal = 0;
          this.cargoCrystal = 0;
          this.cargoDeuterium = 0;
          this.useJumpGate = false;
        },
        error: (error) => {
          this.launchError = resolveApiErrorMessage(
            this.i18n,
            error,
            this.i18n.t('missionPlanner.errors.createMission'),
          );
        },
      });
  }

  private loadPlannerData(): void {
    const session = this.playerSession.load();
    if (!session) {
      this.loadError = this.i18n.t('missionPlanner.errors.noSession');
      return;
    }

    this.isLoading = true;
    this.loadError = null;

    forkJoin({
      ownedPlanets: this.gameApi.getOwnedPlanets(session.token),
      activeFleets: this.gameApi.getActiveFleets(session.token),
    })
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: ({ ownedPlanets, activeFleets }) => {
          this.ownedPlanets = this.sortPlanets(ownedPlanets);
          this.activeFleets = [...activeFleets];
          const firstWithShips =
            this.planetsWithAvailableShips()[0] ?? this.ownedPlanets[0] ?? null;
          if (firstWithShips) {
            this.selectOriginPlanet(firstWithShips);
          }
          this.applyRoutePrefill();
          this.applyDefaultTargetPlanet();
          this.tutorialService.autoOpenTutorial('missionPlannerView');
        },
        error: () => {
          this.loadError = this.i18n.t('missionPlanner.errors.loadData');
        },
      });
  }

  private resolveTargetPlanet(
    coordinates: ClientCoordinates,
    knownPlanet: ClientPlanetDto | null = null,
  ): void {
    if (knownPlanet) {
      this.selectedTargetPlanet = knownPlanet;
      this.targetCoordinatesInput = this.coordinatesLabel(coordinates);
      this.targetLookupError = null;
      this.launchNotice = null;
      if (!this.canToggleJumpGate()) {
        this.useJumpGate = false;
      }
      return;
    }

    const session = this.playerSession.load();
    if (!session) {
      this.targetLookupError = this.i18n.t('missionPlanner.errors.noSession');
      return;
    }

    this.targetLookupError = null;
    this.gameApi
      .getClientPlanet(coordinates.x, coordinates.y, coordinates.z, session.token)
      .subscribe({
        next: (planet) => {
          this.selectedTargetPlanet = planet;
          this.targetCoordinatesInput = this.coordinatesLabel(coordinates);
          this.launchNotice = null;
          if (!this.canToggleJumpGate()) {
            this.useJumpGate = false;
          }
          this.cdr.markForCheck();
        },
        error: (error) => {
          this.targetLookupError = resolveApiErrorMessage(
            this.i18n,
            error,
            this.i18n.t('missionPlanner.errors.targetResolve'),
          );
          this.selectedTargetPlanet = null;
          this.useJumpGate = false;
          this.cdr.markForCheck();
        },
      });
  }

  private selectedShipEntries(): CreateFleetShipSelectionEntry[] {
    const entries: CreateFleetShipSelectionEntry[] = [];
    for (const [type] of this.shipBlueprintsByType.entries()) {
      const undamagedAmount = this.selectedUndamagedShipAmount(type);
      const damagedAmount = this.selectedDamagedShipAmount(type);
      if (undamagedAmount <= 0 && damagedAmount <= 0) {
        continue;
      }

      entries.push({ type, undamagedAmount, damagedAmount });
    }

    return entries;
  }

  private selectedBombEntries(): CreateFleetBombSelectionEntry[] {
    const entries: CreateFleetBombSelectionEntry[] = [];
    for (const [type] of this.bombBlueprintsByType.entries()) {
      const amount = this.selectedBombAmount(type);
      if (amount <= 0) {
        continue;
      }

      entries.push({ type, amount });
    }

    return entries;
  }

  private availableShipCounts(planet: ClientPlanetDto | null): Map<ShipType, number> {
    if (this.selectedOriginFleet) {
      return ManyShips.countByType(this.selectedOriginFleet.ships);
    }
    if (!planet) {
      return new Map<ShipType, number>();
    }

    // TODO: Damaged ships still count as fully available for launch in the current mission planner.
    return ManyShips.countByType(planet.objects.ships);
  }

  private availableUndamagedShipCounts(planet: ClientPlanetDto | null): Map<ShipType, number> {
    if (this.selectedOriginFleet) {
      return ManyShips.undamagedCountByType(this.selectedOriginFleet.ships);
    }
    if (!planet) {
      return new Map<ShipType, number>();
    }

    return ManyShips.undamagedCountByType(planet.objects.ships);
  }

  private availableDamagedShipCounts(planet: ClientPlanetDto | null): Map<ShipType, number> {
    if (this.selectedOriginFleet) {
      return ManyShips.damagedCountByType(this.selectedOriginFleet.ships);
    }
    if (!planet) {
      return new Map<ShipType, number>();
    }

    return ManyShips.damagedCountByType(planet.objects.ships);
  }

  private normalizeShipSelectionForMission(): void {
    for (const shipType of this.shipBlueprintsByType.keys()) {
      const maxUndamagedAmount = this.maxUndamagedShipAmount(shipType);
      const currentUndamagedAmount = this.selectedUndamagedShipAmount(shipType);
      if (currentUndamagedAmount > maxUndamagedAmount) {
        this.undamagedShipSelectionByType.set(shipType, maxUndamagedAmount);
      }

      const maxDamagedAmount = this.maxDamagedShipAmount(shipType);
      const currentDamagedAmount = this.selectedDamagedShipAmount(shipType);
      if (currentDamagedAmount > maxDamagedAmount) {
        this.damagedShipSelectionByType.set(shipType, maxDamagedAmount);
      }
    }

    for (const defenceType of this.bombBlueprintsByType.keys()) {
      const maxAmount = this.maxBombAmount(defenceType);
      const currentAmount = this.selectedBombAmount(defenceType);
      if (currentAmount > maxAmount) {
        this.bombSelectionByType.set(defenceType, maxAmount);
      }
    }

    this.applyNormalizedSelection(
      this.currentMission().normalizeSelection({
        selection: {
          ships: this.selectedShipEntries(),
          carriedBombs: this.selectedBombEntries(),
          cargo: {
            metal: this.cargoMetal,
            crystal: this.cargoCrystal,
            deuterium: this.cargoDeuterium,
          },
        },
      }),
    );
  }

  private matchesPurposeFilter(ship: Ship): boolean {
    const enabledPurposes = Array.from(this.purposeFilters.entries())
      .filter(([, enabled]) => enabled)
      .map(([purpose]) => purpose);

    if (enabledPurposes.length === 0) {
      return true;
    }

    return enabledPurposes.some((purpose) => ship.purposes.has(purpose));
  }

  private selectedShipSelectionAmount(entry: CreateFleetShipSelectionEntry): number {
    return entry.undamagedAmount + entry.damagedAmount;
  }

  private availableBombCounts(planet: ClientPlanetDto | null): Map<DefenceType, number> {
    if (this.selectedOriginFleet) {
      const counts = new Map<DefenceType, number>();
      for (const [type, amount] of ManyDefences.countByType(
        this.selectedOriginFleet.carriedBombs,
      ).entries()) {
        if (!isPlanetaryBombDefenceType(type)) {
          continue;
        }

        counts.set(type, amount);
      }
      return counts;
    }
    if (!planet) {
      return new Map<DefenceType, number>();
    }

    const counts = new Map<DefenceType, number>();
    for (const [type, amount] of ManyDefences.countByType(planet.objects.defences).entries()) {
      if (!isPlanetaryBombDefenceType(type)) {
        continue;
      }

      counts.set(type, amount);
    }

    return counts;
  }

  private selectedRepairCapability() {
    return calculateRepairCapabilityFromEntries(
      this.selectedShipEntries().map(
        (entry) => [entry.type, this.selectedShipSelectionAmount(entry)] as [ShipType, number],
      ),
    );
  }

  private parseCoordinates(value: string): ClientCoordinates | null {
    const trimmed = value.trim();
    const parts = trimmed.split(':').map((part) => Number.parseInt(part.trim(), 10));
    if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) {
      return null;
    }

    return {
      x: parts[0],
      y: parts[1],
      z: parts[2],
    };
  }

  private coordinatesLabel(coordinates: ClientCoordinates): string {
    return `${coordinates.x}:${coordinates.y}:${coordinates.z}`;
  }

  private formatTravelFormulaValue(value: number): string {
    const rounded = Math.round(value * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
  }

  private selectedTravelShipAmounts(): Array<{ type: ShipType; amount: number }> {
    return this.selectedShipEntries()
      .map((entry) => ({
        type: entry.type,
        amount: this.selectedShipSelectionAmount(entry),
      }))
      .filter((entry) => entry.amount > 0);
  }

  private travelShipModifier(): number {
    return fleetTravelWorstShipModifier(this.selectedTravelShipAmounts());
  }

  private techLevel(technologyType: TechnologyType): number {
    const techLevels =
      (this.selectedOriginFleet
        ? this.ownedPlanets[0]?.reportData?.techLevels
        : this.selectedOriginPlanet?.reportData?.techLevels) ??
      this.ownedPlanets[0]?.reportData?.techLevels ??
      [];
    const matchingEntry = techLevels.find((entry) => entry.type === technologyType);
    return matchingEntry?.level ?? 0;
  }

  private targetHasKnownJumpGate(): boolean {
    if (!this.selectedTargetPlanet) {
      return false;
    }

    if (this.selectedTargetPlanet.info.ownerId !== null) {
      return this.jumpGateLevelForOwnedPlanet(this.selectedTargetPlanet) > 0;
    }

    return this.jumpGateLevelFromReport(this.selectedTargetPlanet.reportData) > 0;
  }

  private isForeignJumpGateTarget(): boolean {
    return !!this.selectedTargetPlanet && this.selectedTargetPlanet.info.ownerId === null;
  }

  private jumpGateWarningRows(): MissionWarningVm[] {
    const warnings: MissionWarningVm[] = [];
    if (!this.supportsJumpGate()) {
      warnings.push({
        text: this.i18n.t('missionPlanner.jumpGate.hintUnsupported'),
        severity: 'error',
      });
      return warnings;
    }

    if (!this.selectedOriginPlanet || !this.selectedTargetPlanet || this.selectedOriginFleet) {
      return warnings;
    }

    if (this.jumpGateLevelForOwnedPlanet(this.selectedOriginPlanet) <= 0) {
      warnings.push({
        text: this.i18n.t('missionPlanner.jumpGate.hintNoOriginGate'),
        severity: 'error',
      });
    }

    if (!this.targetHasKnownJumpGate()) {
      warnings.push({
        text: this.i18n.t('missionPlanner.jumpGate.hintNoTargetGate'),
        severity: 'error',
      });
      return warnings;
    }

    if (this.totalSelectedShips() <= 0) {
      return warnings;
    }

    const capacityShips = this.jumpGateCapacitySelectedShips();
    const originCapacity = this.jumpGateCapacityForOwnedPlanet(this.selectedOriginPlanet);
    if (originCapacity < capacityShips) {
      warnings.push({
        text: this.i18n.t('missionPlanner.jumpGate.warningOriginCapacity', {
          capacity: originCapacity,
          selected: capacityShips,
        }),
        severity: 'error',
      });
    }

    if (this.selectedTargetPlanet.info.ownerId !== null) {
      const targetCapacity = this.jumpGateCapacityForOwnedPlanet(this.selectedTargetPlanet);
      if (targetCapacity < capacityShips) {
        warnings.push({
          text: this.i18n.t('missionPlanner.jumpGate.warningTargetCapacity', {
            capacity: targetCapacity,
            selected: capacityShips,
          }),
          severity: 'error',
        });
      }
      return warnings;
    }

    const estimatedTargetCapacity = this.jumpGateCapacityEstimateFromReport(
      this.selectedTargetPlanet.reportData,
    );
    if (estimatedTargetCapacity < capacityShips) {
      warnings.push({
        text: this.i18n.t('missionPlanner.jumpGate.warningKnownTargetCapacity', {
          capacity: estimatedTargetCapacity,
          selected: capacityShips,
        }),
        severity: 'error',
      });
    } else {
      warnings.push({
        text: this.i18n.t('missionPlanner.jumpGate.warningForeignRecheck'),
        severity: 'note',
      });
    }

    return warnings;
  }

  private jumpGateLevelForOwnedPlanet(planet: ClientPlanetDto): number {
    return (
      planet.objects.buildingsLevels.find((entry) => entry.type === BuildingType.JUMP_GATE)
        ?.level ?? 0
    );
  }

  private jumpGateLevelFromReport(reportData: ClientReportDataDto | null): number {
    return (
      reportData?.buildingsLevels.find((entry) => entry.type === BuildingType.JUMP_GATE)?.level ?? 0
    );
  }

  private techLevelFromReport(
    reportData: ClientReportDataDto | null,
    technologyType: TechnologyType,
  ): number {
    return reportData?.techLevels.find((entry) => entry.type === technologyType)?.level ?? 0;
  }

  private jumpGateCapacityForOwnedPlanet(planet: ClientPlanetDto): number {
    const level = this.jumpGateLevelForOwnedPlanet(planet);
    const buildingEffectiveness = this.ownedPlanetBuildingEffectiveness(
      planet,
      BuildingType.JUMP_GATE,
    );
    return calculateJumpGateCapacity(
      level,
      planet.info.planetaryParameters.hyperspaceParameters,
      this.techLevel(TechnologyType.HYPERSPACE_TECHNOLOGY),
      buildingEffectiveness,
    );
  }

  private jumpGateCapacityEstimateFromReport(reportData: ClientReportDataDto | null): number {
    return calculateJumpGateCapacity(
      this.jumpGateLevelFromReport(reportData),
      reportData?.planetaryParameters.hyperspaceParameters ?? 0,
      this.techLevelFromReport(reportData, TechnologyType.HYPERSPACE_TECHNOLOGY),
      1,
    );
  }

  private jumpGateTravelCostPreview(): number {
    if (!this.selectedOriginPlanet || !this.selectedTargetPlanet) {
      return 0;
    }

    return calculateJumpGateTravelCost(
      this.selectedTravelShipAmounts(),
      this.techLevel(TechnologyType.HYPERSPACE_TECHNOLOGY),
      this.techLevel(TechnologyType.HYPERSPACE_DRIVE),
      Math.min(
        this.jumpGateLevelForOwnedPlanet(this.selectedOriginPlanet),
        this.jumpGateTargetLevelEstimate(this.selectedTargetPlanet),
      ),
    );
  }

  private jumpGateTargetLevelEstimate(planet: ClientPlanetDto): number {
    const ownedPlanet = this.findOwnedPlanet(planet.coordinates);
    if (ownedPlanet) {
      return this.jumpGateLevelForOwnedPlanet(ownedPlanet);
    }

    return this.jumpGateLevelFromReport(planet.reportData);
  }

  private ownedPlanetBuildingEffectiveness(
    planet: ClientPlanetDto,
    buildingType: BuildingType,
  ): number {
    const level =
      planet.objects.buildingsLevels.find((entry) => entry.type === buildingType)?.level ?? 0;
    if (level <= 0) {
      return 0;
    }

    const blueprint = this.buildingBlueprintsByType.get(buildingType);
    const maxPowerConsumption = Math.max(0, (blueprint?.powerConsumption ?? 0) * level);
    const currentPowerConsumption =
      planet.objects.buildingsCurrentPowerConsumption.find((entry) => entry.type === buildingType)
        ?.currentPowerConsumption ?? maxPowerConsumption;
    const powerUtilization =
      maxPowerConsumption <= 0
        ? 1
        : Math.min(1, Math.max(0, currentPowerConsumption / maxPowerConsumption));
    const structuralEntry = planet.objects.buildingsCurrentStructuralPoints.find(
      (entry) => entry.type === buildingType,
    );
    const structuralUtilization =
      !structuralEntry || structuralEntry.maxStructuralPoints <= 0
        ? 1
        : Math.min(
            1,
            Math.max(
              0,
              structuralEntry.currentStructuralPoints / structuralEntry.maxStructuralPoints,
            ),
          );
    return powerUtilization * structuralUtilization;
  }

  private sortPlanets(planets: ClientPlanetDto[]): ClientPlanetDto[] {
    return [...planets].sort(
      (left, right) =>
        left.coordinates.y - right.coordinates.y ||
        left.coordinates.x - right.coordinates.x ||
        left.coordinates.z - right.coordinates.z,
    );
  }

  private sameCoordinates(left: ClientCoordinates, right: ClientCoordinates): boolean {
    return left.x === right.x && left.y === right.y && left.z === right.z;
  }

  private findOwnedPlanet(coordinates: ClientCoordinates | null): ClientPlanetDto | null {
    if (!coordinates) {
      return null;
    }

    return (
      this.ownedPlanets.find((planet) => this.sameCoordinates(planet.coordinates, coordinates)) ??
      null
    );
  }

  private readRoutePrefill(): void {
    const queryParamMap = this.route.snapshot.queryParamMap;
    const mission = queryParamMap.get('mission');
    const originX = this.parseQueryCoordinate(queryParamMap.get('originX'));
    const originY = this.parseQueryCoordinate(queryParamMap.get('originY'));
    const originZ = this.parseQueryCoordinate(queryParamMap.get('originZ'));
    const targetX = this.parseQueryCoordinate(queryParamMap.get('targetX'));
    const targetY = this.parseQueryCoordinate(queryParamMap.get('targetY'));
    const targetZ = this.parseQueryCoordinate(queryParamMap.get('targetZ'));

    if (
      mission &&
      this.missionOptions.some((option) => option.type === (mission as FleetMissionType))
    ) {
      this.pendingMissionType = mission as FleetMissionType;
      this.selectedMissionType = this.pendingMissionType;
      this.onMissionTypeChange();
    }

    if (originX !== null && originY !== null && originZ !== null) {
      this.pendingOriginCoordinates = { x: originX, y: originY, z: originZ };
      this.originCoordinatesInput = this.coordinatesLabel(this.pendingOriginCoordinates);
    }

    if (targetX !== null && targetY !== null && targetZ !== null) {
      this.pendingTargetCoordinates = { x: targetX, y: targetY, z: targetZ };
      this.targetCoordinatesInput = this.coordinatesLabel(this.pendingTargetCoordinates);
    }
  }

  private applyRoutePrefill(): void {
    if (this.pendingMissionType) {
      this.selectedMissionType = this.pendingMissionType;
      this.onMissionTypeChange();
      this.pendingMissionType = null;
    }

    if (this.pendingOriginCoordinates) {
      const originPlanet = this.findOwnedPlanet(this.pendingOriginCoordinates);
      if (originPlanet) {
        this.selectOriginPlanet(originPlanet);
      }
      this.pendingOriginCoordinates = null;
    }

    if (!this.pendingTargetCoordinates) {
      return;
    }

    const targetCoordinates = this.pendingTargetCoordinates;
    this.pendingTargetCoordinates = null;
    this.resolveTargetPlanet(targetCoordinates, this.findOwnedPlanet(targetCoordinates));
  }

  private applyDefaultTargetPlanet(): void {
    if (this.selectedTargetPlanet || !this.selectedOriginPlanet) {
      return;
    }

    const originCoordinates = this.selectedOriginPlanet.coordinates;
    const defaultTarget =
      this.ownedPlanets.find(
        (planet) => !this.sameCoordinates(planet.coordinates, originCoordinates),
      ) ?? null;

    if (!defaultTarget) {
      return;
    }

    this.chooseTargetPlanet(defaultTarget);
  }

  private parseQueryCoordinate(value: string | null): number | null {
    if (value === null) {
      return null;
    }

    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  private currentMission() {
    return MISSION_REGISTRY.require(this.selectedMissionType);
  }

  protected shipRowMetaLabel(row: ShipSelectionRowVm): string {
    return this.i18n.t('missionPlanner.fleet.available', {
      available: row.available,
      damaged: row.availableDamaged,
      cargo: row.cargoCapacity,
      hangar: row.hangarCapacity,
    });
  }

  protected bombRowMetaLabel(row: BombSelectionRowVm): string {
    return this.i18n.t('missionPlanner.bombs.rowMeta', {
      available: row.available,
      size: row.size,
      hull: row.hull,
      damage: row.damage,
      shots: row.shots,
    });
  }

  protected launchSummaryLabel(): string {
    return this.i18n.t('missionPlanner.launch.summary', {
      mission: this.selectedMissionType,
      ships: this.totalSelectedShips(),
      cargo: this.usedCargoCapacity(),
      fuel: this.fuelCostPreview(),
    });
  }

  protected launchRouteLabel(): string | null {
    if ((!this.selectedOriginPlanet && !this.selectedOriginFleet) || !this.selectedTargetPlanet) {
      return null;
    }

    return this.i18n.t('missionPlanner.launch.route', {
      origin: this.currentOriginNameLabel(),
      target: this.selectedTargetPlanet.basicInfo.name,
      coordinates: this.targetCoordinatesInput,
    });
  }

  protected remoteOriginSummaryLabel(fleet: Fleet): string {
    return this.i18n.t('missionPlanner.remoteOrigins.fleetSummary', {
      fleetId: fleet.fleetId,
      targetPlanet: fleet.targetPlanetName,
    });
  }

  protected remoteOriginStatsLabel(fleet: Fleet): string {
    return this.i18n.t('missionPlanner.remoteOrigins.fleetStats', {
      ships: this.totalFleetShips(fleet),
      fuel: fleet.cargo.deuterium,
    });
  }

  private buildPlannerContext(): MissionPlannerContext {
    const selection = {
      ships: this.selectedShipEntries(),
      carriedBombs: this.selectedBombEntries(),
      cargo: {
        metal: this.cargoMetal,
        crystal: this.cargoCrystal,
        deuterium: this.cargoDeuterium,
      },
    };
    const hasMilitaryShips = selection.ships.some((entry) => {
      const blueprint = this.shipBlueprintsByType.get(entry.type);
      return blueprint ? blueprint.weapons.length > 0 : false;
    });

    return {
      selection,
      selectedOriginPlanet: this.selectedOriginFleet
        ? (this.ownedPlanets[0] ?? null)
        : this.selectedOriginPlanet,
      selectedTargetPlanet: this.selectedTargetPlanet,
      activeFleetCount: this.selectedOriginFleet
        ? Math.max(0, this.activeFleets.length - 1)
        : this.activeFleets.length,
      maxActiveFleetCount: this.maxActiveFleetCount(),
      totalSelectedShips: this.totalSelectedShips(),
      totalCargoCapacity: this.totalCargoCapacity(),
      usedCargoCapacity: this.usedCargoCapacity(),
      totalHangarCapacity: this.totalHangarCapacity(),
      usedHangarCapacity: this.usedHangarCapacity(),
      hasMilitaryShips,
      availableDeuterium:
        this.selectedOriginFleet?.cargo.deuterium ??
        this.selectedOriginPlanet?.objects.resources.deuterium ??
        null,
      fuelCost: this.fuelCostPreview(),
      diplomacyResolver: this.gameState.diplomacyResolver(),
    };
  }

  private currentOriginCoordinates(): ClientCoordinates | null {
    if (this.selectedOriginFleet) {
      return {
        x: this.selectedOriginFleet.target.x,
        y: this.selectedOriginFleet.target.y,
        z: this.selectedOriginFleet.target.z,
      };
    }

    return this.selectedOriginPlanet?.coordinates ?? null;
  }

  private applyNormalizedSelection(selection: {
    ships: CreateFleetShipSelectionEntry[];
    carriedBombs: CreateFleetBombSelectionEntry[];
    cargo: { metal: number; crystal: number; deuterium: number };
  }): void {
    this.clearAllShips();
    this.clearAllBombs();
    for (const entry of selection.ships) {
      this.undamagedShipSelectionByType.set(entry.type, Math.max(0, entry.undamagedAmount));
      this.damagedShipSelectionByType.set(entry.type, Math.max(0, entry.damagedAmount));
    }
    for (const entry of selection.carriedBombs ?? []) {
      this.bombSelectionByType.set(entry.type, Math.max(0, entry.amount));
    }

    this.cargoMetal = Math.max(0, selection.cargo.metal);
    this.cargoCrystal = Math.max(0, selection.cargo.crystal);
    this.cargoDeuterium = Math.max(0, selection.cargo.deuterium);
  }
}
