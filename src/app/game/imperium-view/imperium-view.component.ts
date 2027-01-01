import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { GameApiService } from '../../core/game-api.service';
import { storedIncome } from '../ui/resource-forecast';
import { PlayerSessionService } from '../../core/player-session.service';
import { resolveApiErrorMessage } from '../../i18n/api-message.utils';
import { I18nPipe } from '../../i18n/i18n.pipe';
import { I18nService } from '../../i18n/i18n.service';
import { BuildingBlueprintsFactory } from '../../factories/building-blueprints.factory';
import { ShipBlueprintsFactory } from '../../factories/ship-blueprints.factory';
import { Building } from '../../models/buildings/building';
import { BuildingType } from '../../models/enums/building-type';
import { ShipType } from '../../models/enums/ship-type';
import { TechnologyType } from '../../models/enums/technology-type';
import { Fleet, FleetState } from '../../models/fleets/fleet';
import { ManyShips } from '../../models/fleets/many-ships';
import { ManyDefences } from '../../models/defences/many-defences';
import type {
  AbandonPlanetResponse,
  BuildingQueueEntryDto,
  ClientPlanetDto,
  ShipyardQueueEntryDto,
  TechnologyQueueEntryDto
} from '../../models/game-api-types';
import { energyDeficitEfficiencyMultiplier, energyDeficitPenaltyPercent } from '../../models/planets/energy-deficit';
import { resolveFusionReactorOperation, type FusionReactorOperation } from '../../models/planets/fusion-reactor-operation';
import { calculateRepairCapabilityForManyShips } from '../../models/repairs/ship-repair-capability';
import { industryPowerMultiplier, maxOwnedPlanets, researchPowerMultiplier } from '../../models/tech/technology-effects';
import {
  calculateRepairDroneProductionBasePower,
  routeRepairDroneProduction
} from '../../models/turns/repair-drone-production';
import { MiniPlanetPreviewComponent } from '../ui/mini-planet-preview/mini-planet-preview.component';
import { PlanetPowersDisplay, ResourceDisplay, ResourcesComponent } from '../ui/resources/resources.component';
import { TopMenuComponent } from '../ui/top-menu/top-menu.component';
import { TutorialService } from '../../tutorial/tutorial.service';
import { TooltipDirective } from '../../shared/tooltip/tooltip.directive';

type ImperiumSortOption =
  | 'coordinates'
  | 'name'
  | 'metalIncome'
  | 'totalIncome'
  | 'industryPower';

type ImperiumFilterOption =
  | 'all'
  | 'attention'
  | 'activeQueues'
  | 'idleQueues';

type EnergyState = {
  used: number;
  available: number;
};

type PlanetPowerState = {
  industryPower: number;
  droneIndustryPower: number;
  totalIndustryPower: number;
  shipyardPower: number;
  droneShipyardPower: number;
  totalShipyardPower: number;
  researchPower: number;
  shipRepair: number;
  industryRepair: number;
  droneRepair: number;
  industryPowerLimited: boolean;
  shipyardPowerLimited: boolean;
  researchPowerLimited: boolean;
};

type ImperiumPlanetVm = {
  id: string;
  planet: ClientPlanetDto;
  coordinatesLabel: string;
  totalIncome: number;
  metalIncome: number;
  crystalIncome: number;
  deuteriumIncome: number;
  energy: EnergyState;
  powers: PlanetPowerState;
  buildingQueueSummary: string[];
  shipyardQueueSummary: string[];
  researchSummary: string;
  hasAttention: boolean;
  hasActiveQueues: boolean;
  isQueueIdle: boolean;
  attentionLabels: string[];
};

type ImperiumAttentionVm = {
  key: string;
  title: string;
  description: string;
  planets: ImperiumAttentionPlanetVm[];
};

type ImperiumAttentionPlanetVm = {
  label: string;
  x: number;
  y: number;
  z: number;
  warningCount: number;
};

type ImperiumShipSummaryVm = {
  shipType: ShipType;
  amount: number;
  isZero: boolean;
};

type ImperiumBuildingStatsVm = {
  buildingType: BuildingType;
  averageLevel: number;
  minLevel: number;
  maxLevel: number;
  allZero: boolean;
};

@Component({
  selector: 'app-imperium-view',
  imports: [
    TopMenuComponent,
    ResourcesComponent,
    MiniPlanetPreviewComponent,
    FormsModule,
    RouterLink,
    TooltipDirective,
    I18nPipe
  ],
  templateUrl: './imperium-view.component.html',
  styleUrl: './imperium-view.component.css'
})
export class ImperiumViewComponent implements OnInit {
  protected readonly sortOptions: Array<{ value: ImperiumSortOption; label: string }> = [
    { value: 'coordinates', label: 'Coordinates' },
    { value: 'name', label: 'Name' },
    { value: 'metalIncome', label: 'Metal income' },
    { value: 'totalIncome', label: 'Total income' },
    { value: 'industryPower', label: 'Industry power' }
  ];

  protected readonly filterOptions: Array<{ value: ImperiumFilterOption; label: string }> = [
    { value: 'all', label: 'All planets' },
    { value: 'attention', label: 'Needs attention' },
    { value: 'activeQueues', label: 'Active queues' },
    { value: 'idleQueues', label: 'Idle queues' }
  ];

  protected isLoading = false;
  protected loadError: string | null = null;
  protected ownedPlanets: ClientPlanetDto[] = [];
  protected activeFleets: Fleet[] = [];
  protected planetVms: ImperiumPlanetVm[] = [];
  protected attentionItems: ImperiumAttentionVm[] = [];
  protected shipSummaries: ImperiumShipSummaryVm[] = [];
  protected buildingStats: ImperiumBuildingStatsVm[] = [];

  protected selectedSort: ImperiumSortOption = 'coordinates';
  protected selectedFilter: ImperiumFilterOption = 'all';
  protected planetActionError: string | null = null;
  protected confirmingAbandonPlanetId: string | null = null;
  protected activeAbandonPlanetId: string | null = null;

  protected metalDisplay: ResourceDisplay | null = null;
  protected crystalDisplay: ResourceDisplay | null = null;
  protected deuteriumDisplay: ResourceDisplay | null = null;
  protected energyDisplay: ResourceDisplay | null = null;
  protected energyTooltip: string | null = null;
  protected powersDisplay: PlanetPowersDisplay | null = null;

  protected totalPlanets = 0;
  protected maxPlanets = 1;
  protected totalShips = 0;
  protected activeBuildingQueues = 0;
  protected activeShipyardQueues = 0;
  protected activeResearchRoles = 0;
  protected playerName = 'Player';

  private readonly buildings = Array.from(BuildingBlueprintsFactory.fromDefaultJson().buildingsMap.values());
  private readonly buildingByType = new Map<BuildingType, Building>(
    this.buildings.map((building) => [building.type, building])
  );
  private readonly ships = Array.from(ShipBlueprintsFactory.fromDefaultJson().shipsMap.values());

  constructor(
    private readonly gameApi: GameApiService,
    private readonly playerSession: PlayerSessionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly tutorialService: TutorialService,
    private readonly i18n: I18nService
  ) {}

  public ngOnInit(): void {
    this.loadOwnedPlanets();
  }

  protected visiblePlanets(): ImperiumPlanetVm[] {
    const filtered = this.planetVms.filter((planetVm) => this.matchesFilter(planetVm));
    return [...filtered].sort((left, right) => this.comparePlanets(left, right));
  }

  protected trackPlanet(_index: number, planetVm: ImperiumPlanetVm): string {
    return planetVm.id;
  }

  protected trackAttention(_index: number, attention: ImperiumAttentionVm): string {
    return attention.key;
  }

  protected trackShipSummary(_index: number, shipSummary: ImperiumShipSummaryVm): string {
    return shipSummary.shipType;
  }

  protected trackBuildingStats(_index: number, stats: ImperiumBuildingStatsVm): string {
    return stats.buildingType;
  }

  protected formatNumber(value: number): string {
    if (!Number.isFinite(value)) {
      return '--';
    }

    return `${Math.round(value * 100) / 100}`;
  }

  protected warningCountClass(warningCount: number): string {
    if (warningCount >= 4) {
      return 'imperium-view__attention-link--critical';
    }

    if (warningCount === 3) {
      return 'imperium-view__attention-link--high';
    }

    if (warningCount === 2) {
      return 'imperium-view__attention-link--medium';
    }

    return 'imperium-view__attention-link--low';
  }

  protected planetAlertClass(warningCount: number): string {
    return this.warningCountClass(warningCount);
  }

  protected canAbandonPlanet(_planetVm: ImperiumPlanetVm): boolean {
    return this.ownedPlanets.length > 1;
  }

  protected isAbandonConfirmOpen(planetVm: ImperiumPlanetVm): boolean {
    return this.confirmingAbandonPlanetId === planetVm.id;
  }

  protected isAbandonPending(planetVm: ImperiumPlanetVm): boolean {
    return this.activeAbandonPlanetId === planetVm.id;
  }

  protected abandonBlockedCopy(): string {
    return this.i18n.t('imperium.planets.abandon.blocked');
  }

  protected sortOptionLabel(value: ImperiumSortOption): string {
    return this.i18n.t(`imperium.planets.sortOptions.${value}`);
  }

  protected filterOptionLabel(value: ImperiumFilterOption): string {
    return this.i18n.t(`imperium.planets.filterOptions.${value}`);
  }

  protected attentionDisplayLabel(label: string): string {
    return this.i18n.t(`imperium.attention.labels.${this.attentionLabelKey(label)}`);
  }

  protected idleLabel(): string {
    return this.i18n.t('imperium.planets.queues.idle');
  }

  protected beginAbandonPlanet(planetVm: ImperiumPlanetVm): void {
    if (!this.canAbandonPlanet(planetVm) || this.activeAbandonPlanetId !== null) {
      return;
    }

    this.planetActionError = null;
    this.confirmingAbandonPlanetId = planetVm.id;
  }

  protected cancelAbandonPlanet(): void {
    if (this.activeAbandonPlanetId !== null) {
      return;
    }

    this.confirmingAbandonPlanetId = null;
  }

  protected confirmAbandonPlanet(planetVm: ImperiumPlanetVm): void {
    if (!this.canAbandonPlanet(planetVm) || this.activeAbandonPlanetId !== null) {
      return;
    }

    const session = this.playerSession.load();
    if (!session) {
      this.planetActionError = this.i18n.t('imperium.errors.noSession');
      return;
    }

    this.activeAbandonPlanetId = planetVm.id;
    this.planetActionError = null;

    this.gameApi.abandonPlanet(planetVm.planet.coordinates, session.token)
      .pipe(finalize(() => {
        this.activeAbandonPlanetId = null;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: (response) => {
          this.applyAbandonPlanetResponse(response);
        },
        error: (error) => {
          this.planetActionError = resolveApiErrorMessage(
            this.i18n,
            error,
            this.i18n.t('imperium.errors.abandon')
          );
        }
      });
  }

  private loadOwnedPlanets(): void {
    const session = this.playerSession.load();
    if (!session) {
      this.loadError = this.i18n.t('imperium.errors.noSession');
      return;
    }

    this.playerName = session.playerName;
    this.isLoading = true;
    this.loadError = null;
    this.planetActionError = null;

    forkJoin({
      ownedPlanets: this.gameApi.getOwnedPlanets(session.token),
      activeFleets: this.gameApi.getActiveFleets(session.token)
    })
      .pipe(finalize(() => {
        this.isLoading = false;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: ({ ownedPlanets, activeFleets }) => {
          this.ownedPlanets = [...ownedPlanets];
          this.activeFleets = [...activeFleets];
          this.rebuildDashboardState();
          this.tutorialService.autoOpenTutorial('imperiumView');
        },
        error: (error) => {
          this.loadError = resolveApiErrorMessage(
            this.i18n,
            error,
            this.i18n.t('imperium.errors.load')
          );
        }
      });
  }

  private rebuildDashboardState(): void {
    const techLevels = this.extractGlobalTechLevels(this.ownedPlanets);
    this.planetVms = this.ownedPlanets.map((planet) => this.createPlanetVm(planet, techLevels));
    this.attentionItems = this.createAttentionItems(this.planetVms);
    this.shipSummaries = this.createShipSummaries(this.ownedPlanets);
    this.buildingStats = this.createBuildingStats(this.ownedPlanets);
    this.rebuildSummaryDisplays(this.planetVms, techLevels);
  }

  private applyAbandonPlanetResponse(response: AbandonPlanetResponse): void {
    this.confirmingAbandonPlanetId = null;
    this.ownedPlanets = [...response.ownedPlanets];
    this.rebuildDashboardState();
  }

  private rebuildSummaryDisplays(
    planetVms: ImperiumPlanetVm[],
    techLevels: Map<TechnologyType, number>
  ): void {
    const totalResources = {
      metal: 0,
      crystal: 0,
      deuterium: 0
    };
    const totalIncome = {
      metal: 0,
      crystal: 0,
      deuterium: 0
    };
    const totalStored = { metal: 0, crystal: 0, deuterium: 0 };
    const totalResourceCapacity = {
      metal: 0,
      crystal: 0,
      deuterium: 0
    };
    let totalEnergyUsed = 0;
    let totalEnergyAvailable = 0;
    let totalEnergyPenalty = 0;
    let totalIndustryPower = 0;
    let totalDroneIndustryPower = 0;
    let totalShipyardPower = 0;
    let totalDroneShipyardPower = 0;
    let totalResearchPower = 0;
    let totalShipRepair = 0;
    let totalIndustryRepair = 0;
    let totalDroneRepair = 0;
    let hasIndustryLimit = false;
    let hasShipyardLimit = false;
    let hasResearchLimit = false;

    this.totalPlanets = planetVms.length;
    this.maxPlanets = maxOwnedPlanets(techLevels.get(TechnologyType.ADAPTIVE_TECHNOLOGY) ?? 0);
    this.totalShips = this.shipSummaries.reduce((sum, entry) => sum + entry.amount, 0);
    this.activeBuildingQueues = 0;
    this.activeShipyardQueues = 0;
    this.activeResearchRoles = 0;

    for (const planetVm of planetVms) {
      const resourceCapacity = this.resourceCapacity(planetVm.planet);
      for (const key of ['metal', 'crystal', 'deuterium'] as const) {
        const current = planetVm.planet.objects.resources[key];
        const rate = planetVm[`${key}Income`];
        totalResources[key] += current;
        totalIncome[key] += rate;
        totalResourceCapacity[key] += resourceCapacity[key];
        totalStored[key] += storedIncome(current, resourceCapacity[key], rate);
      }

      totalEnergyUsed += planetVm.energy.used;
      totalEnergyAvailable += planetVm.energy.available;
      totalEnergyPenalty += energyDeficitPenaltyPercent(planetVm.energy.available, planetVm.energy.used);
      totalIndustryPower += planetVm.powers.totalIndustryPower;
      totalDroneIndustryPower += planetVm.powers.droneIndustryPower;
      totalShipyardPower += planetVm.powers.totalShipyardPower;
      totalDroneShipyardPower += planetVm.powers.droneShipyardPower;
      totalResearchPower += planetVm.powers.researchPower;
      totalShipRepair += planetVm.powers.shipRepair;
      totalIndustryRepair += planetVm.powers.industryRepair;
      totalDroneRepair += planetVm.powers.droneRepair;

      hasIndustryLimit = hasIndustryLimit || planetVm.powers.industryPowerLimited;
      hasShipyardLimit = hasShipyardLimit || planetVm.powers.shipyardPowerLimited;
      hasResearchLimit = hasResearchLimit || planetVm.powers.researchPowerLimited;

      if (planetVm.buildingQueueSummary.length > 0) {
        this.activeBuildingQueues += 1;
      }

      if (planetVm.shipyardQueueSummary.length > 0) {
        this.activeShipyardQueues += 1;
      }

      if (!planetVm.researchSummary.startsWith('Idle')) {
        this.activeResearchRoles += 1;
      }
    }

    this.metalDisplay = {
      current: totalResources.metal,
      productionPerTurn: totalIncome.metal,
      storedPerTurn: totalStored.metal,
      capacity: totalResourceCapacity.metal,
    };
    this.crystalDisplay = {
      current: totalResources.crystal,
      productionPerTurn: totalIncome.crystal,
      storedPerTurn: totalStored.crystal,
      capacity: totalResourceCapacity.crystal,
    };
    this.deuteriumDisplay = {
      current: totalResources.deuterium,
      productionPerTurn: totalIncome.deuterium,
      storedPerTurn: totalStored.deuterium,
      capacity: totalResourceCapacity.deuterium,
    };
    this.energyDisplay = {
      used: this.roundNumber(totalEnergyUsed, 2),
      available: this.roundNumber(totalEnergyAvailable, 2)
    };
    const averageEnergyPenalty = this.ownedPlanets.length <= 0
      ? 0
      : this.roundNumber(totalEnergyPenalty / this.ownedPlanets.length, 2);
    this.energyTooltip = this.i18n.t('imperium.energyTooltip', { penalty: averageEnergyPenalty });
    this.powersDisplay = {
      industryPower: this.roundNumber(totalIndustryPower - totalDroneIndustryPower, 2),
      droneIndustryPower: this.roundNumber(totalDroneIndustryPower, 2),
      totalIndustryPower: this.roundNumber(totalIndustryPower, 2),
      shipyardPower: this.roundNumber(totalShipyardPower - totalDroneShipyardPower, 2),
      droneShipyardPower: this.roundNumber(totalDroneShipyardPower, 2),
      totalShipyardPower: this.roundNumber(totalShipyardPower, 2),
      researchPower: this.roundNumber(totalResearchPower, 2),
      shipRepair: this.roundNumber(totalShipRepair, 2),
      industryRepair: this.roundNumber(totalIndustryRepair, 2),
      droneRepair: this.roundNumber(totalDroneRepair, 2),
      industryPowerLimited: hasIndustryLimit,
      shipyardPowerLimited: hasShipyardLimit,
      researchPowerLimited: hasResearchLimit
    };
  }

  private createPlanetVm(
    planet: ClientPlanetDto,
    techLevels: Map<TechnologyType, number>
  ): ImperiumPlanetVm {
    const incomes = this.resourceIncome(planet, techLevels);
    const energy = this.energyState(planet, techLevels);
    const powers = this.powerState(planet, techLevels);
    const buildingQueueSummary = this.buildingQueueSummary(planet.objects.buildingQueue);
    const shipyardQueueSummary = this.shipyardQueueSummary(planet.objects.shipyardQueue);
    const researchSummary = this.researchSummary(planet);
    const attentionLabels = this.planetAttentionLabels(planet, energy, powers, researchSummary);

    return {
      id: this.coordinatesLabel(planet),
      planet,
      coordinatesLabel: this.coordinatesLabel(planet),
      totalIncome: incomes.metal + incomes.crystal + incomes.deuterium,
      metalIncome: incomes.metal,
      crystalIncome: incomes.crystal,
      deuteriumIncome: incomes.deuterium,
      energy,
      powers,
      buildingQueueSummary,
      shipyardQueueSummary,
      researchSummary,
      hasAttention: attentionLabels.length > 0,
      hasActiveQueues: buildingQueueSummary.length > 0 || shipyardQueueSummary.length > 0 || !researchSummary.startsWith('Idle'),
      isQueueIdle: buildingQueueSummary.length === 0 && shipyardQueueSummary.length === 0 && researchSummary.startsWith('Idle'),
      attentionLabels
    };
  }

  private createAttentionItems(planetVms: ImperiumPlanetVm[]): ImperiumAttentionVm[] {
    return [
      this.createAttentionItem(
        'energyDeficit',
        this.i18n.t('imperium.attention.labels.energyDeficit'),
        this.i18n.t('imperium.attention.descriptions.energyDeficit'),
        planetVms.filter((planetVm) => planetVm.energy.used > planetVm.energy.available)
      ),
      this.createAttentionItem(
        'energyReduction',
        this.i18n.t('imperium.attention.labels.energyReduction'),
        this.i18n.t('imperium.attention.descriptions.energyReduction'),
        planetVms.filter((planetVm) => planetVm.attentionLabels.includes('Energy reduction'))
      ),
      this.createAttentionItem(
        'idleBuildingQueue',
        this.i18n.t('imperium.attention.labels.idleBuildingQueue'),
        this.i18n.t('imperium.attention.descriptions.idleBuildingQueue'),
        planetVms.filter((planetVm) => planetVm.buildingQueueSummary.length === 0)
      ),
      this.createAttentionItem(
        'idleShipyardQueue',
        this.i18n.t('imperium.attention.labels.idleShipyardQueue'),
        this.i18n.t('imperium.attention.descriptions.idleShipyardQueue'),
        planetVms.filter((planetVm) => planetVm.shipyardQueueSummary.length === 0)
      ),
      this.createAttentionItem(
        'idleResearchRole',
        this.i18n.t('imperium.attention.labels.idleResearchRole'),
        this.i18n.t('imperium.attention.descriptions.idleResearchRole'),
        planetVms.filter((planetVm) => planetVm.researchSummary.startsWith('Idle'))
      ),
      this.createAttentionItem(
        'limitedIndustryPower',
        this.i18n.t('imperium.attention.labels.limitedIndustryPower'),
        this.i18n.t('imperium.attention.descriptions.limitedIndustryPower'),
        planetVms.filter((planetVm) => planetVm.powers.industryPowerLimited)
      ),
      this.createAttentionItem(
        'limitedShipyardPower',
        this.i18n.t('imperium.attention.labels.limitedShipyardPower'),
        this.i18n.t('imperium.attention.descriptions.limitedShipyardPower'),
        planetVms.filter((planetVm) => planetVm.powers.shipyardPowerLimited)
      ),
      this.createAttentionItem(
        'limitedResearchPower',
        this.i18n.t('imperium.attention.labels.limitedResearchPower'),
        this.i18n.t('imperium.attention.descriptions.limitedResearchPower'),
        planetVms.filter((planetVm) => planetVm.powers.researchPowerLimited)
      ),
      this.createAttentionItem(
        'damagedShipsPresent',
        this.i18n.t('imperium.attention.labels.damagedShipsPresent'),
        this.i18n.t('imperium.attention.descriptions.damagedShipsPresent'),
        planetVms.filter((planetVm) => planetVm.attentionLabels.includes('Damaged ships present'))
      ),
      this.createAttentionItem(
        'damagedShipsNoRepair',
        this.i18n.t('imperium.attention.labels.damagedShipsNoRepair'),
        this.i18n.t('imperium.attention.descriptions.damagedShipsNoRepair'),
        planetVms.filter((planetVm) => planetVm.attentionLabels.includes('Damaged ships without repair capability'))
      ),
      this.createAttentionItem(
        'damagedBuildingsPresent',
        this.i18n.t('imperium.attention.labels.damagedBuildingsPresent'),
        this.i18n.t('imperium.attention.descriptions.damagedBuildingsPresent'),
        planetVms.filter((planetVm) => planetVm.attentionLabels.includes('Damaged buildings present'))
      ),
      this.createAttentionItem(
        'damagedDefencesPresent',
        this.i18n.t('imperium.attention.labels.damagedDefencesPresent'),
        this.i18n.t('imperium.attention.descriptions.damagedDefencesPresent'),
        planetVms.filter((planetVm) => planetVm.attentionLabels.includes('Damaged defences present'))
      ),
      this.createAttentionItem(
        'damagedGroundNoRepair',
        this.i18n.t('imperium.attention.labels.damagedGroundNoRepair'),
        this.i18n.t('imperium.attention.descriptions.damagedGroundNoRepair'),
        planetVms.filter((planetVm) =>
          planetVm.attentionLabels.includes('Damaged buildings without repair capability')
          || planetVm.attentionLabels.includes('Damaged defences without repair capability')
        )
      )
    ].filter((entry): entry is ImperiumAttentionVm => entry !== null);
  }

  private createAttentionItem(
    key: string,
    title: string,
    description: string,
    planets: ImperiumPlanetVm[]
  ): ImperiumAttentionVm | null {
    if (planets.length === 0) {
      return null;
    }

    return {
      key,
      title,
      description,
      planets: planets.map((planetVm) => ({
        label: `${planetVm.planet.basicInfo.name} (${planetVm.coordinatesLabel})`,
        x: planetVm.planet.coordinates.x,
        y: planetVm.planet.coordinates.y,
        z: planetVm.planet.coordinates.z,
        warningCount: planetVm.attentionLabels.length
      }))
    };
  }

  private createShipSummaries(planets: ClientPlanetDto[]): ImperiumShipSummaryVm[] {
    const totals = new Map<ShipType, number>();

    for (const ship of this.ships) {
      totals.set(ship.type, 0);
    }

    for (const planet of planets) {
      for (const [shipType, amount] of ManyShips.countByType(planet.objects.ships).entries()) {
        totals.set(shipType, (totals.get(shipType) ?? 0) + amount);
      }
    }

    return this.ships.map((ship) => ({
      shipType: ship.type,
      amount: totals.get(ship.type) ?? 0,
      isZero: (totals.get(ship.type) ?? 0) === 0
    }));
  }

  private createBuildingStats(planets: ClientPlanetDto[]): ImperiumBuildingStatsVm[] {
    return this.buildings.map((building) => {
      const levels = planets.map((planet) => this.buildingLevel(planet, building.type));
      const total = levels.reduce((sum, level) => sum + level, 0);
      const averageLevel = levels.length > 0 ? total / levels.length : 0;
      const minLevel = levels.length > 0 ? Math.min(...levels) : 0;
      const maxLevel = levels.length > 0 ? Math.max(...levels) : 0;

      return {
        buildingType: building.type,
        averageLevel: this.roundNumber(averageLevel, 2),
        minLevel,
        maxLevel,
        allZero: maxLevel === 0
      };
    });
  }

  private planetAttentionLabels(
    planet: ClientPlanetDto,
    energy: EnergyState,
    powers: PlanetPowerState,
    researchSummary: string
  ): string[] {
    const labels: string[] = [];

    if (energy.used > energy.available) {
      labels.push('Energy insufficient');
    }

    if (this.hasAnyManualPowerReduction(planet)) {
      labels.push('Energy reduction');
    }

    if (planet.objects.buildingQueue.length === 0) {
      labels.push('Empty building queue');
    }

    if (planet.objects.shipyardQueue.length === 0) {
      labels.push('Empty shipyard queue');
    }

    if (researchSummary.startsWith('Idle')) {
      labels.push('No active research role');
    }

    if (powers.industryPowerLimited) {
      labels.push('Reduced industry power');
    }

    if (powers.shipyardPowerLimited) {
      labels.push('Reduced shipyard power');
    }

    if (powers.researchPowerLimited) {
      labels.push('Reduced research power');
    }

    if (this.hasDamagedShipsAtPlanet(planet)) {
      labels.push('Damaged ships present');
    }

    if (
      this.hasDamagedShipsAtPlanet(planet)
      && powers.shipRepair + powers.droneRepair <= 0
    ) {
      labels.push('Damaged ships without repair capability');
    }

    if (this.hasDamagedBuildingsAtPlanet(planet)) {
      labels.push('Damaged buildings present');
    }

    if (
      this.hasDamagedBuildingsAtPlanet(planet)
      && powers.industryRepair + powers.droneRepair <= 0
    ) {
      labels.push('Damaged buildings without repair capability');
    }

    if (this.hasDamagedDefencesAtPlanet(planet)) {
      labels.push('Damaged defences present');
    }

    if (
      this.hasDamagedDefencesAtPlanet(planet)
      && powers.industryRepair + powers.droneRepair <= 0
    ) {
      labels.push('Damaged defences without repair capability');
    }

    return labels;
  }

  private resourceIncome(
    planet: ClientPlanetDto,
    techLevels: Map<TechnologyType, number>
  ): { metal: number; crystal: number; deuterium: number } {
    const adaptiveTechLevel = techLevels.get(TechnologyType.ADAPTIVE_TECHNOLOGY) ?? 0;
    const adaptiveMultiplier = 1 + (adaptiveTechLevel / 100);
    const planetaryParameters = planet.info.planetaryParameters;
    const energyState = this.energyState(planet, techLevels);
    const energyEfficiency = energyDeficitEfficiencyMultiplier(energyState.available, energyState.used);

    const metal = Math.floor(
      Math.floor(this.currentBuildingProduction(planet, BuildingType.METAL_MINE)
        * adaptiveMultiplier * planetaryParameters.metalModifier) * energyEfficiency
    );
    const crystal = Math.floor(
      Math.floor(this.currentBuildingProduction(planet, BuildingType.CRYSTAL_MINE)
        * adaptiveMultiplier * planetaryParameters.crystalModifier) * energyEfficiency
    );
    const deuterium = Math.floor(
      this.resolveFusionReactorOperationForPlanet(planet, techLevels).netDeuteriumIncome
    );

    return { metal, crystal, deuterium };
  }

  private energyState(
    planet: ClientPlanetDto,
    techLevels: Map<TechnologyType, number>
  ): EnergyState {
    const planetaryParameters = planet.info.planetaryParameters;
    const energyTechLevel = techLevels.get(TechnologyType.ENERGY_TECHNOLOGY) ?? 0;

    const solarProduction = this.currentBuildingProduction(planet, BuildingType.SOLAR_WIND_GEOTHERMAL);
    const nuclearProduction = this.currentBuildingProduction(planet, BuildingType.NUCLEAR_PLANT);
    const fusionProduction = this.resolveFusionReactorOperationForPlanet(planet, techLevels).powerOutput;

    const available = (
      (solarProduction * planetaryParameters.energyModifierRES)
      + (nuclearProduction * planetaryParameters.energyModifierNuclear)
      + fusionProduction
    ) * (1 + ((energyTechLevel * 2) / 100));

    let used = 0;
    for (const building of this.buildings) {
      used += this.currentPowerConsumption(planet, building.type);
    }

    return {
      used: this.roundNumber(used, 2),
      available: this.roundNumber(available, 2)
    };
  }

  private powerState(
    planet: ClientPlanetDto,
    techLevels: Map<TechnologyType, number>
  ): PlanetPowerState {
    const industryModifier = planet.info.planetaryParameters.industryModifier;
    const scienceModifier = planet.info.planetaryParameters.scienceModifier;
    const adaptiveTechnologyLevel = techLevels.get(TechnologyType.ADAPTIVE_TECHNOLOGY) ?? 0;
    const computerTechnologyLevel = techLevels.get(TechnologyType.COMPUTER_TECHNOLOGY) ?? 0;
    const intergalacticResearchNetworkLevel = techLevels.get(TechnologyType.INTERGALACTIC_RESEARCH_NETWORK) ?? 0;

    const roboticsFactoryLevel = this.buildingLevel(planet, BuildingType.ROBOTICS_FACTORY);
    const shipyardLevel = this.buildingLevel(planet, BuildingType.SHIPYARD);
    const researchLabLevel = this.buildingLevel(planet, BuildingType.RESEARCH_LAB);
    const naniteFactoryLevel = this.buildingLevel(planet, BuildingType.NANITE_FACTORY);

    const roboticsPower = roboticsFactoryLevel <= 0
      ? 5
      : this.currentBuildingProduction(planet, BuildingType.ROBOTICS_FACTORY);
    const naniteMultiplier = naniteFactoryLevel <= 0
      ? 1
      : this.currentBuildingProductionExact(planet, BuildingType.NANITE_FACTORY);
    const shipyardBasePower = shipyardLevel <= 0
      ? 0
      : this.currentBuildingProduction(planet, BuildingType.SHIPYARD);
    const researchLabProduction = this.currentBuildingProduction(planet, BuildingType.RESEARCH_LAB);
    const adaptiveIndustryMultiplier = industryPowerMultiplier(adaptiveTechnologyLevel);
    const totalResearchMultiplier = researchPowerMultiplier(
      computerTechnologyLevel,
      adaptiveTechnologyLevel,
      intergalacticResearchNetworkLevel
    );
    const energyState = this.energyState(planet, techLevels);
    const energyEfficiency = energyDeficitEfficiencyMultiplier(energyState.available, energyState.used);
    const industryPower = Math.max(0, Math.floor(
      roboticsPower * naniteMultiplier * industryModifier * adaptiveIndustryMultiplier * energyEfficiency
    ));
    const droneProductionRouting = routeRepairDroneProduction(
      calculateRepairDroneProductionBasePower({
        repairDroneCount: ManyShips.countByType(planet.objects.ships).get(ShipType.REPAIR_DRONE) ?? 0,
        industryModifier,
        adaptiveIndustryMultiplier,
        energyEfficiency
      }),
      {
        hasBuildingQueueWork: planet.objects.buildingQueue.length > 0,
        hasShipyardQueueWork: planet.objects.shipyardQueue.length > 0
      }
    );
    const shipyardPower = Math.max(0, Math.floor(
      shipyardBasePower * naniteMultiplier * industryModifier * adaptiveIndustryMultiplier * energyEfficiency
    ));
    const researchPower = Math.max(0, Math.floor(
      researchLabProduction * totalResearchMultiplier * scienceModifier * energyEfficiency
    ));
    let shipRepair = calculateRepairCapabilityForManyShips(planet.objects.ships, { shipyardPower }).shipRepair;
    let droneRepair = calculateRepairCapabilityForManyShips(planet.objects.ships).droneRepair;
    for (const fleet of this.idleRepairFleetsForPlanet(planet)) {
      const fleetCapability = calculateRepairCapabilityForManyShips(fleet.ships);
      shipRepair += fleetCapability.shipRepair;
      droneRepair += fleetCapability.droneRepair;
    }

    return {
      industryPower,
      droneIndustryPower: droneProductionRouting.droneIndustryPower,
      totalIndustryPower: industryPower + droneProductionRouting.droneIndustryPower,
      shipyardPower,
      droneShipyardPower: droneProductionRouting.droneShipyardPower,
      totalShipyardPower: shipyardPower + droneProductionRouting.droneShipyardPower,
      researchPower,
      shipRepair,
      industryRepair: industryPower,
      droneRepair,
      industryPowerLimited: this.isBuildingPowerLimited(planet, BuildingType.ROBOTICS_FACTORY)
        || this.isBuildingPowerLimited(planet, BuildingType.NANITE_FACTORY),
      shipyardPowerLimited: this.isBuildingPowerLimited(planet, BuildingType.SHIPYARD)
        || this.isBuildingPowerLimited(planet, BuildingType.NANITE_FACTORY),
      researchPowerLimited: researchLabLevel > 0 && this.isBuildingPowerLimited(planet, BuildingType.RESEARCH_LAB)
    };
  }

  private currentBuildingProduction(planet: ClientPlanetDto, buildingType: BuildingType): number {
    if (buildingType === BuildingType.FUSION_REACTOR) {
      return this.resolveFusionReactorOperationForPlanet(planet, this.extractGlobalTechLevels([planet])).powerOutput;
    }

    const blueprint = this.buildingByType.get(buildingType);
    const level = this.buildingLevel(planet, buildingType);
    if (!blueprint || level <= 0) {
      return 0;
    }

    const rawProduction = blueprint.production1[level - 1];
    if (!Number.isFinite(rawProduction) || rawProduction <= 0) {
      return 0;
    }

    return Math.floor(rawProduction * this.powerUtilization(planet, buildingType)
      * this.structuralUtilization(planet, buildingType));
  }

  private currentBuildingProductionExact(planet: ClientPlanetDto, buildingType: BuildingType): number {
    if (buildingType === BuildingType.FUSION_REACTOR) {
      return this.resolveFusionReactorOperationForPlanet(planet, this.extractGlobalTechLevels([planet])).powerOutput;
    }

    const blueprint = this.buildingByType.get(buildingType);
    const level = this.buildingLevel(planet, buildingType);
    if (!blueprint || level <= 0) {
      return 0;
    }

    const rawProduction = blueprint.production1[level - 1];
    if (!Number.isFinite(rawProduction) || rawProduction <= 0) {
      return 0;
    }

    return rawProduction * this.powerUtilization(planet, buildingType)
      * this.structuralUtilization(planet, buildingType);
  }

  private powerUtilization(planet: ClientPlanetDto, buildingType: BuildingType): number {
    const blueprint = this.buildingByType.get(buildingType);
    const level = this.buildingLevel(planet, buildingType);
    if (!blueprint || level <= 0) {
      return 0;
    }

    const powerPerLevel = blueprint.powerConsumption ?? 0;
    if (powerPerLevel <= 0) {
      return 1;
    }

    const maxConsumption = level * powerPerLevel;
    if (maxConsumption <= 0) {
      return 1;
    }

    return this.currentPowerConsumption(planet, buildingType) / maxConsumption;
  }

  private currentPowerConsumption(planet: ClientPlanetDto, buildingType: BuildingType): number {
    const blueprint = this.buildingByType.get(buildingType);
    const level = this.buildingLevel(planet, buildingType);
    if (!blueprint || level <= 0) {
      return 0;
    }

    const maxConsumption = level * (blueprint.powerConsumption ?? 0);
    if (maxConsumption <= 0) {
      return 0;
    }

    const currentPowerEntry = planet.objects.buildingsCurrentPowerConsumption
      .find((entry) => entry.type === buildingType);
    if (!currentPowerEntry || !Number.isFinite(currentPowerEntry.currentPowerConsumption)) {
      return this.roundNumber(maxConsumption, 2);
    }

    return this.roundNumber(
      Math.max(0, Math.min(maxConsumption, currentPowerEntry.currentPowerConsumption)),
      2
    );
  }

  private isBuildingPowerLimited(planet: ClientPlanetDto, buildingType: BuildingType): boolean {
    const blueprint = this.buildingByType.get(buildingType);
    const level = this.buildingLevel(planet, buildingType);
    if (!blueprint || level <= 0) {
      return false;
    }

    const maxConsumption = level * (blueprint.powerConsumption ?? 0);
    if (maxConsumption <= 0) {
      return false;
    }

    return this.currentPowerConsumption(planet, buildingType) < maxConsumption;
  }

  private hasAnyManualPowerReduction(planet: ClientPlanetDto): boolean {
    for (const entry of planet.objects.buildingsLevels) {
      const buildingType = entry.type as BuildingType;
      if (this.isBuildingPowerLimited(planet, buildingType)) {
        return true;
      }
    }

    return false;
  }

  private resourceCapacity(planet: ClientPlanetDto): { metal: number; crystal: number; deuterium: number } {
    return {
      metal: this.currentBuildingProduction(planet, BuildingType.METAL_STORAGE),
      crystal: this.currentBuildingProduction(planet, BuildingType.CRYSTAL_STORAGE),
      deuterium: this.currentBuildingProduction(planet, BuildingType.DEUTERIUM_TANK)
    };
  }

  private buildingQueueSummary(buildingQueue: BuildingQueueEntryDto[]): string[] {
    return buildingQueue.map((entry) => `${entry.buildingType} L${entry.nextLevel}`);
  }

  private shipyardQueueSummary(shipyardQueue: ShipyardQueueEntryDto[]): string[] {
    return shipyardQueue.map((entry) => {
      const itemLabel = entry.itemKind === 'defence'
        ? (entry.defenceType ?? 'Unknown defence')
        : (entry.shipType ?? 'Unknown ship');
      return `${itemLabel} x${entry.amount}`;
    });
  }

  private researchSummary(planet: ClientPlanetDto): string {
    if (planet.objects.currentResearchQueue) {
      const entry = planet.objects.currentResearchQueue;
      return `Researching ${entry.technologyType} L${entry.nextLevel}`;
    }

    if (planet.objects.researchHelperFor) {
      return `Helping ${planet.objects.researchHelperFor.technologyType}`;
    }

    return 'Idle';
  }

  private extractGlobalTechLevels(planets: ClientPlanetDto[]): Map<TechnologyType, number> {
    const techLevels = new Map<TechnologyType, number>();

    for (const planet of planets) {
      for (const techEntry of planet.reportData?.techLevels ?? []) {
        const previous = techLevels.get(techEntry.type) ?? 0;
        techLevels.set(techEntry.type, Math.max(previous, techEntry.level));
      }
    }

    return techLevels;
  }

  private hasDamagedShipsAtPlanet(planet: ClientPlanetDto): boolean {
    if (ManyShips.hasDamagedShips(planet.objects.ships)) {
      return true;
    }

    return this.idleRepairFleetsForPlanet(planet).some((fleet) => ManyShips.hasDamagedShips(fleet.ships));
  }

  private hasDamagedBuildingsAtPlanet(planet: ClientPlanetDto): boolean {
    return planet.objects.buildingsLevels.some((entry) => {
      const structuralEntry = planet.objects.buildingsCurrentStructuralPoints.find((candidate) => candidate.type === entry.type);
      const currentStructuralPoints = structuralEntry?.currentStructuralPoints;
      return entry.level > 0 && currentStructuralPoints !== undefined && currentStructuralPoints > 0
        ? currentStructuralPoints < this.buildingMaxStructuralPoints(planet, entry.type, entry.level)
        : entry.level > 0 && currentStructuralPoints === 0;
    });
  }

  private hasDamagedDefencesAtPlanet(planet: ClientPlanetDto): boolean {
    return ManyDefences.hasDamagedDefences(planet.objects.defences);
  }

  private buildingMaxStructuralPoints(
    planet: ClientPlanetDto,
    buildingType: BuildingType,
    level: number
  ): number {
    const blueprint = this.buildingByType.get(buildingType);
    if (!blueprint || level <= 0) {
      return 0;
    }

    const cost = blueprint.getCostForLevel(level);
    return Math.max(0, (cost.metal * 2) + cost.crystal + Math.floor(cost.deuterium * 0.5));
  }

  private idleRepairFleetsForPlanet(planet: ClientPlanetDto): Fleet[] {
    return this.activeFleets.filter((fleet) => {
      if (fleet.state !== FleetState.ORBITING) {
        return false;
      }

      const coordinates = fleet.target;
      return coordinates.x === planet.coordinates.x
        && coordinates.y === planet.coordinates.y
        && coordinates.z === planet.coordinates.z;
    });
  }

  private resolveFusionReactorOperationForPlanet(
    planet: ClientPlanetDto,
    techLevels: Map<TechnologyType, number>
  ): FusionReactorOperation {
    const fusionLevel = this.buildingLevel(planet, BuildingType.FUSION_REACTOR);

    let otherEnergyUsed = 0;
    for (const entry of planet.objects.buildingsLevels) {
      const buildingType = entry.type as BuildingType;
      if (entry.level <= 0 || buildingType === BuildingType.FUSION_REACTOR) {
        continue;
      }

      otherEnergyUsed += this.currentPowerConsumption(planet, buildingType);
    }

    return resolveFusionReactorOperation({
      selectedStage: this.selectedFusionReactorStage(planet),
      maxStage: fusionLevel,
      structuralUtilization: this.structuralUtilization(planet, BuildingType.FUSION_REACTOR),
      energyTechnologyLevel: techLevels.get(TechnologyType.ENERGY_TECHNOLOGY) ?? 0,
      adaptiveTechnologyLevel: techLevels.get(TechnologyType.ADAPTIVE_TECHNOLOGY) ?? 0,
      solarProduction: this.baseEffectiveBuildingProduction(planet, BuildingType.SOLAR_WIND_GEOTHERMAL),
      nuclearProduction: this.baseEffectiveBuildingProduction(planet, BuildingType.NUCLEAR_PLANT),
      otherEnergyUsed,
      energyModifierRES: planet.info.planetaryParameters.energyModifierRES,
      energyModifierNuclear: planet.info.planetaryParameters.energyModifierNuclear,
      deuteriumSynthesizerProduction: this.baseEffectiveBuildingProduction(planet, BuildingType.DEUTERIUM_SYNTHESIZER),
      deuteriumModifier: planet.info.planetaryParameters.deuteriumModifier,
      fusionPowerAtStage: (stage) => this.rawBuildingProductionAtStage(BuildingType.FUSION_REACTOR, stage, 'production1'),
      fusionDeuteriumAtStage: (stage) => this.rawBuildingProductionAtStage(BuildingType.FUSION_REACTOR, stage, 'production2')
    });
  }

  private selectedFusionReactorStage(planet: ClientPlanetDto): number {
    const level = this.buildingLevel(planet, BuildingType.FUSION_REACTOR);
    if (level <= 0) {
      return 0;
    }

    const stored = planet.objects.fusionReactorStage?.selectedStage;
    if (stored === null || stored === undefined || !Number.isFinite(stored)) {
      return level;
    }

    return Math.min(level, Math.max(0, Math.floor(stored)));
  }

  private rawBuildingProductionAtStage(
    buildingType: BuildingType,
    stage: number,
    key: 'production1' | 'production2'
  ): number {
    if (stage <= 0) {
      return 0;
    }

    const blueprint = this.buildingByType.get(buildingType);
    if (!blueprint) {
      return 0;
    }

    const value = blueprint[key][stage - 1];
    return Number.isFinite(value) ? value : 0;
  }

  private baseEffectiveBuildingProduction(planet: ClientPlanetDto, buildingType: BuildingType): number {
    const blueprint = this.buildingByType.get(buildingType);
    const level = this.buildingLevel(planet, buildingType);
    if (!blueprint || level <= 0) {
      return 0;
    }

    const rawProduction = blueprint.production1[level - 1];
    if (!Number.isFinite(rawProduction) || rawProduction <= 0) {
      return 0;
    }

    return Math.floor(rawProduction * this.powerUtilization(planet, buildingType)
      * this.structuralUtilization(planet, buildingType));
  }

  private structuralUtilization(planet: ClientPlanetDto, buildingType: BuildingType): number {
    const level = this.buildingLevel(planet, buildingType);
    if (level <= 0) {
      return 0;
    }

    const structuralEntry = planet.objects.buildingsCurrentStructuralPoints.find((entry) => entry.type === buildingType);
    if (!structuralEntry || structuralEntry.maxStructuralPoints <= 0) {
      return 1;
    }

    if (buildingType === BuildingType.TERRAFORMER) return 1;
    const minimum = [BuildingType.JUMP_GATE, BuildingType.SENSOR_PHALANX, BuildingType.BOMB_DEPOT].includes(buildingType)
      ? 0 : 0.02 + this.buildingLevel(planet, BuildingType.BUNKER_NETWORK) * 0.01;
    return Math.min(1, Math.max(minimum, structuralEntry.currentStructuralPoints / structuralEntry.maxStructuralPoints));
  }

  private buildingLevel(planet: ClientPlanetDto, buildingType: BuildingType): number {
    const entry = planet.objects.buildingsLevels.find((building) => building.type === buildingType);
    return entry?.level ?? 0;
  }

  private comparePlanets(left: ImperiumPlanetVm, right: ImperiumPlanetVm): number {
    if (this.selectedSort === 'name') {
      return left.planet.basicInfo.name.localeCompare(right.planet.basicInfo.name);
    }

    if (this.selectedSort === 'metalIncome') {
      return right.metalIncome - left.metalIncome
        || left.coordinatesLabel.localeCompare(right.coordinatesLabel);
    }

    if (this.selectedSort === 'totalIncome') {
      return right.totalIncome - left.totalIncome
        || left.coordinatesLabel.localeCompare(right.coordinatesLabel);
    }

    if (this.selectedSort === 'industryPower') {
      return right.powers.totalIndustryPower - left.powers.totalIndustryPower
        || left.coordinatesLabel.localeCompare(right.coordinatesLabel);
    }

    return left.coordinatesLabel.localeCompare(right.coordinatesLabel);
  }

  private matchesFilter(planetVm: ImperiumPlanetVm): boolean {
    if (this.selectedFilter === 'attention') {
      return planetVm.hasAttention;
    }

    if (this.selectedFilter === 'activeQueues') {
      return planetVm.hasActiveQueues;
    }

    if (this.selectedFilter === 'idleQueues') {
      return planetVm.isQueueIdle;
    }

    return true;
  }

  private coordinatesLabel(planet: ClientPlanetDto): string {
    return `${planet.coordinates.x}:${planet.coordinates.y}:${planet.coordinates.z}`;
  }

  private roundNumber(value: number, precision: number): number {
    const multiplier = 10 ** precision;
    return Math.round(value * multiplier) / multiplier;
  }

  private attentionLabelKey(label: string): string {
    switch (label) {
      case 'Energy insufficient':
        return 'energyDeficit';
      case 'Energy reduction':
        return 'energyReduction';
      case 'Empty building queue':
        return 'idleBuildingQueue';
      case 'Empty shipyard queue':
        return 'idleShipyardQueue';
      case 'No active research role':
        return 'idleResearchRole';
      case 'Reduced industry power':
        return 'limitedIndustryPower';
      case 'Reduced shipyard power':
        return 'limitedShipyardPower';
      case 'Reduced research power':
        return 'limitedResearchPower';
      case 'Damaged ships present':
        return 'damagedShipsPresent';
      case 'Damaged ships without repair capability':
        return 'damagedShipsNoRepair';
      case 'Damaged buildings present':
        return 'damagedBuildingsPresent';
      case 'Damaged buildings without repair capability':
        return 'damagedBuildingsNoRepair';
      case 'Damaged defences present':
        return 'damagedDefencesPresent';
      case 'Damaged defences without repair capability':
        return 'damagedDefencesNoRepair';
      default:
        return 'energyDeficit';
    }
  }
}
