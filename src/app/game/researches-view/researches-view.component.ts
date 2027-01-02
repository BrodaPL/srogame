import { GameNumberPipe } from '../../i18n/game-number.pipe';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';
import { GameApiService } from '../../core/game-api.service';
import { PlayerSessionService } from '../../core/player-session.service';
import { resolveApiErrorMessage } from '../../i18n/api-message.utils';
import { resolveBlueprintText } from '../../i18n/blueprint-text.utils';
import { I18nPipe } from '../../i18n/i18n.pipe';
import { I18nService } from '../../i18n/i18n.service';
import { BuildingBlueprintsFactory } from '../../factories/building-blueprints.factory';
import { TechnologyBlueprintsFactory } from '../../factories/technology-blueprints.factory';
import { Building } from '../../models/buildings/building';
import { BuildingType } from '../../models/enums/building-type';
import { TechnologyType } from '../../models/enums/technology-type';
import type {
  BuildingLevelEntry,
  BuildingPowerConsumptionEntry,
  BuildingStructuralPointsEntry,
  ClientCoordinates,
  ClientPlanetDto,
  StartTechnologyResearchRequest,
  UpdateResearchHelpersRequest,
  TechnologyQueueEntryDto,
} from '../../models/game-api-types';
import { energyDeficitEfficiencyMultiplier } from '../../models/planets/energy-deficit';
import { resolveFusionReactorOperation } from '../../models/planets/fusion-reactor-operation';
import { Technology } from '../../models/tech/technology';
import { researchPowerMultiplier } from '../../models/tech/technology-effects';
import { TopMenuComponent } from '../ui/top-menu/top-menu.component';
import { MiniPlanetPreviewComponent } from '../ui/mini-planet-preview/mini-planet-preview.component';
import { TutorialService } from '../../tutorial/tutorial.service';
import { toRawImagePath } from '../../encyclopedia-menu/encyclopedia-image-paths';
import { PlanetObjectDialogComponent } from '../planet-view/planet-object-dialog.component';
import { investmentPreview, type StockDisplays } from '../ui/investment-preview';
import { InfoPreviewComponent } from '../../shared/tooltip/info-preview.component';
import { TooltipDirective } from '../../shared/tooltip/tooltip.directive';
import {
  smallResourceCostIconPath,
  type ResourceCostIconKey,
} from '../ui/resource-cost-icon-path';
import type {
  PlanetObjectDetailDialogData,
  PlanetObjectDetailRow,
  PlanetObjectDetailSection,
} from '../planet-view/planet-object-dialog.component';

type EnergyState = {
  used: number;
  available: number;
};

type ResearchLabVm = {
  id: string;
  planet: ClientPlanetDto;
  labLevel: number;
  stock: StockDisplays;
  researchPower: number;
  label: string;
  isBusy: boolean;
};

type ResearchCostRowVm = {
  key: ResourceCostIconKey;
  label: string;
  amount: number;
  isEnough: boolean;
};

type ResearchRequirementRowVm = {
  label: string;
  isMet: boolean;
  isPlaceholder: boolean;
};

type ResearchQueueRowVm = {
  position: number;
  mainPlanetId: string;
  mainPlanetCoordinates: ClientCoordinates;
  planetLabel: string;
  mainLabLabel: string;
  technologyType: TechnologyType;
  fromLevel: number;
  toLevel: number;
  helperLabsCount: number;
  helperSlotCount: number;
  status: string;
  investedResearchPower: number;
  baseTotalResearchTime: number;
  estimatedTurnsForCompletion: number | null;
};

@Component({
  selector: 'app-researches-view',
  imports: [
    GameNumberPipe,
    TopMenuComponent,
    MiniPlanetPreviewComponent,
    FormsModule,
    PlanetObjectDialogComponent,
    TooltipDirective,
    InfoPreviewComponent,
    I18nPipe,
  ],
  templateUrl: './researches-view.component.html',
})
export class ResearchesViewComponent implements OnInit {
  private readonly i18n = inject(I18nService);
  protected isLoading = false;
  protected loadError: string | null = null;
  protected startResearchError: string | null = null;
  protected updateResearchHelpersError: string | null = null;
  protected allOwnedPlanetsWithResearchLab: ClientPlanetDto[] = [];
  protected freeResearchLabs: ResearchLabVm[] = [];
  protected maxLabsPerTechnology = 1;
  protected labSlotIndexes: number[] = [0];
  protected helperSlotIndexes: number[] = [];
  protected readonly technologies: Technology[];
  protected selectedTechnologyDetails: PlanetObjectDetailDialogData | null = null;

  private readonly buildingBlueprintsByType: Map<BuildingType, Building>;
  private allOwnedPlanets: ClientPlanetDto[] = [];
  private readonly allOwnedPlanetsById = new Map<string, ClientPlanetDto>();
  private readonly allResearchLabsById = new Map<string, ResearchLabVm>();
  private readonly selectedLabsByTechnology = new Map<TechnologyType, Array<string | null>>();
  private readonly queuedHelperSelectionsByPlanetId = new Map<string, Array<string | null>>();
  private readonly researchStartInFlightByType = new Set<TechnologyType>();
  private readonly researchHelperUpdateInFlightByPlanetId = new Set<string>();
  private techLevelsByType = new Map<TechnologyType, number>();

  constructor(
    private readonly gameApi: GameApiService,
    private readonly playerSession: PlayerSessionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly tutorialService: TutorialService,
  ) {
    const buildingBlueprints = BuildingBlueprintsFactory.fromDefaultJson();
    this.buildingBlueprintsByType = new Map(buildingBlueprints.buildingsMap);

    const technologiesBlueprints = TechnologyBlueprintsFactory.fromDefaultJson();
    this.technologies = Array.from(technologiesBlueprints.techByType.values());
  }

  public ngOnInit(): void {
    this.loadResearchesData();
  }

  protected openTechnologyDetails(technology: Technology): void {
    this.selectedTechnologyDetails = this.createTechnologyDetailDialogData(technology);
  }

  protected closeTechnologyDetails(): void {
    this.selectedTechnologyDetails = null;
  }

  protected researchLabSummaryLabel(planet: ClientPlanetDto): string {
    const lab = this.allResearchLabsById.get(this.planetId(planet));
    if (!lab) {
      return this.i18n.t('researches.labs.unavailable');
    }

    let stateLabel = this.i18n.t('researches.labs.free');
    if (planet.objects.currentResearchQueue) {
      stateLabel = this.i18n.t('researches.labs.researching', {
        technology: planet.objects.currentResearchQueue.technologyType,
      });
    } else if (planet.objects.researchHelperFor) {
      const helper = planet.objects.researchHelperFor;
      const target = helper.mainResearchCoordinates;
      stateLabel = this.i18n.t('researches.labs.helping', {
        technology: helper.technologyType,
        coordinates: `${target.x}:${target.y}:${target.z}`,
      });
    }

    return this.i18n.t('researches.labs.summary', {
      level: lab.labLevel,
      power: lab.researchPower,
      state: stateLabel,
    });
  }

  protected currentTechnologyLevel(technologyType: TechnologyType): number {
    return this.techLevelsByType.get(technologyType) ?? 0;
  }

  protected technologyTargetLevel(technologyType: TechnologyType): number {
    return this.currentTechnologyLevel(technologyType) + 1;
  }

  protected technologyDescription(technology: Technology): string {
    return resolveBlueprintText(this.i18n, technology.description);
  }

  protected technologyCostRows(technology: Technology): ResearchCostRowVm[] {
    const targetLevel = this.technologyTargetLevel(technology.type);
    const cost = technology.getCostForLevel(targetLevel);
    const firstLab = this.firstAssignedLab(technology.type);
    const resources = firstLab?.planet.objects.resources;

    return [
      {
        key: 'metal',
        label: this.i18n.t('researches.labels.metal'),
        amount: cost.metal,
        isEnough: resources ? resources.metal >= cost.metal : true,
      },
      {
        key: 'crystal',
        label: this.i18n.t('researches.labels.crystal'),
        amount: cost.crystal,
        isEnough: resources ? resources.crystal >= cost.crystal : true,
      },
      {
        key: 'deuterium',
        label: this.i18n.t('researches.labels.deuterium'),
        amount: cost.deuterium,
        isEnough: resources ? resources.deuterium >= cost.deuterium : true,
      },
    ];
  }

  protected resourceCostIconPath(resource: ResourceCostIconKey): string {
    return smallResourceCostIconPath(resource);
  }

  protected technologyRequirementRows(technology: Technology): ResearchRequirementRowVm[] {
    const targetLevel = this.technologyTargetLevel(technology.type);
    const firstLab = this.firstAssignedLab(technology.type);
    const rows: ResearchRequirementRowVm[] = [];

    for (const requirement of technology.buildingRequirements) {
      const requiredLevel = Math.ceil(targetLevel * requirement.level);
      const currentLevel = firstLab ? this.buildingLevel(firstLab.planet, requirement.building) : 0;
      rows.push({
        label: `${requirement.building}: ${firstLab ? currentLevel : '—'}/${requiredLevel}`,
        isMet: firstLab ? currentLevel >= requiredLevel : false,
        isPlaceholder: !firstLab,
      });
    }

    for (const requirement of technology.techRequirements) {
      const requiredLevel = Math.ceil(targetLevel * requirement.level);
      const currentLevel = this.currentTechnologyLevel(requirement.tech);
      rows.push({
        label: `${requirement.tech} (Tech): ${currentLevel}/${requiredLevel}`,
        isMet: currentLevel >= requiredLevel,
        isPlaceholder: false,
      });
    }

    if (rows.length === 0) {
      return [
        {
          label: this.i18n.t('researches.labels.none'),
          isMet: true,
          isPlaceholder: true,
        },
      ];
    }

    return rows;
  }

  protected selectedLabId(technologyType: TechnologyType, slotIndex: number): string | null {
    return this.selectionArray(technologyType)[slotIndex] ?? null;
  }

  protected labOptionsForSlot(technologyType: TechnologyType, slotIndex: number): ResearchLabVm[] {
    const selectedId = this.selectedLabId(technologyType, slotIndex);
    const selectedLab = selectedId ? (this.allResearchLabsById.get(selectedId) ?? null) : null;
    if (this.isLabDropdownDisabled(technologyType, slotIndex)) {
      return selectedLab ? [selectedLab] : [];
    }

    const assignedElsewhere = this.assignedLabIdsExcluding(technologyType, slotIndex);
    const options = this.freeResearchLabs.filter((lab) => !assignedElsewhere.has(lab.id));
    if (!selectedLab) {
      return options;
    }

    const alreadyIncluded = options.some((entry) => entry.id === selectedLab.id);
    if (alreadyIncluded) {
      return options;
    }

    return [selectedLab, ...options];
  }

  protected isLabDropdownDisabled(technologyType: TechnologyType, slotIndex: number): boolean {
    if (this.isTechnologyQueued(technologyType)) {
      return true;
    }

    if (this.freeResearchLabs.length === 0) {
      return true;
    }

    if (slotIndex === 0) {
      return false;
    }

    return this.selectedLabId(technologyType, slotIndex - 1) === null;
  }

  protected onLabSelectionChange(
    technologyType: TechnologyType,
    slotIndex: number,
    rawValue: unknown,
  ): void {
    const normalized =
      typeof rawValue === 'string' && rawValue.trim().length > 0 ? rawValue.trim() : null;
    const selected = this.selectionArray(technologyType);

    selected[slotIndex] = normalized;
    for (let index = slotIndex + 1; index < selected.length; index += 1) {
      selected[index] = null;
    }

    if (normalized) {
      this.clearDuplicateLabAssignment(normalized, technologyType, slotIndex);
    }

    this.sanitizeLabSelections();
  }

  protected researchPreview(technology: Technology) {
    const lab = this.firstAssignedLab(technology.type);
    const queued = this.queuedResearchForTechnology(technology.type);
    const level = this.technologyTargetLevel(technology.type);
    const t = (key: string) => this.i18n.t('common.economy.' + key);
    const blocked = this.researchStartInFlightByType.has(technology.type)
      ? this.i18n.t('researches.actions.startingResearch')
      : queued ? this.i18n.t('researches.actions.alreadyResearching')
      : !lab ? this.freeResearchLabs.length ? t('selectLab') : t('noFreeLab')
      : lab.isBusy || lab.planet.objects.currentResearchQueue || lab.planet.objects.researchHelperFor
        ? t('labBusy') : null;
    const power = this.selectionArray(technology.type).reduce((sum, id) =>
      sum + (id ? this.allResearchLabsById.get(id)?.researchPower ?? 0 : 0), 0);
    const remaining = this.baseResearchTime(technology.type, level)
      - (queued ? this.queueEntryInvestedResearchPower(queued.queue) : 0);
    const duration = !lab ? undefined : power > 0 ? Math.ceil(Math.max(0, remaining) / power) : null;
    const result = investmentPreview(this.i18n, {
      title: technology.type + ' · L' + level + (lab ? '\n' + lab.label : ''),
      cost: technology.getCostForLevel(level),
      stock: lab?.stock ?? null,
      requirements: this.technologyRequirementRows(technology).filter(row => !row.isPlaceholder),
      blocked,
      paid: !!queued,
      duration,
    });
    const available = lab ? result.enabled : this.labOptionsForSlot(technology.type, 0).some(option =>
      this.canFundAt(option, technology, level));
    return { ...result, available, duration, power, text: result.text + '\n' + this.technologyDescription(technology) };
  }

  private canFundAt(lab: ResearchLabVm, technology: Technology, level: number): boolean {
    const cost = technology.getCostForLevel(level);
    const stock = lab.planet.objects.resources;
    return !lab.isBusy && stock.metal >= cost.metal && stock.crystal >= cost.crystal &&
      stock.deuterium >= cost.deuterium &&
      technology.buildingRequirements.every(r => this.buildingLevel(lab.planet, r.building) >= Math.ceil(level * r.level)) &&
      technology.techRequirements.every(r => this.currentTechnologyLevel(r.tech) >= Math.ceil(level * r.level));
  }

  private labStock(planet: ClientPlanetDto): StockDisplays {
    const energy = this.calculateEnergyState(planet);
    const efficiency = energyDeficitEfficiencyMultiplier(energy.available, energy.used);
    const parameters = planet.info.planetaryParameters;
    const adaptive = 1 + this.currentTechnologyLevel(TechnologyType.ADAPTIVE_TECHNOLOGY) / 100;
    const output = (type: BuildingType) => this.buildingProductionValue(planet, type, this.buildingLevel(planet, type));
    const income = (type: BuildingType, modifier: number) =>
      Math.floor(Math.floor(output(type) * adaptive * modifier) * efficiency);
    const stock = planet.objects.resources;
    return {
      metal: { current: stock.metal, capacity: output(BuildingType.METAL_STORAGE),
        productionPerTurn: income(BuildingType.METAL_MINE, parameters.metalModifier) },
      crystal: { current: stock.crystal, capacity: output(BuildingType.CRYSTAL_STORAGE),
        productionPerTurn: income(BuildingType.CRYSTAL_MINE, parameters.crystalModifier) },
      deuterium: { current: stock.deuterium, capacity: output(BuildingType.DEUTERIUM_TANK),
        productionPerTurn: Math.floor(this.resolveFusionReactorOperationForPlanet(planet).netDeuteriumIncome) },
    };
  }

  protected researchButtonLabel(technology: Technology): string {
    if (this.researchStartInFlightByType.has(technology.type)) {
      return this.i18n.t('researches.actions.researching');
    }

    if (this.isTechnologyQueued(technology.type)) {
      return this.i18n.t('researches.actions.researching');
    }

    const firstLab = this.firstAssignedLab(technology.type);
    if (!firstLab) {
      return this.i18n.t('researches.actions.startResearch');
    }

    if (firstLab.planet.objects.currentResearchQueue) {
      return firstLab.planet.objects.currentResearchQueue.technologyType === technology.type
        ? this.i18n.t('researches.actions.researching')
        : this.i18n.t('researches.actions.queued');
    }

    if (firstLab.planet.objects.researchHelperFor) {
      return this.i18n.t('researches.actions.queued');
    }

    return this.i18n.t('researches.actions.startResearch');
  }

  protected onStartResearch(technology: Technology): void {
    if (!this.researchPreview(technology).enabled) {
      return;
    }

    const session = this.playerSession.load();
    const firstLab = this.firstAssignedLab(technology.type);
    if (!session || !firstLab) {
      return;
    }

    const helperPlanets = this.selectedHelperCoordinates(technology.type);
    const request: StartTechnologyResearchRequest = {
      x: firstLab.planet.coordinates.x,
      y: firstLab.planet.coordinates.y,
      z: firstLab.planet.coordinates.z,
      technologyType: technology.type,
      helperPlanets,
    };

    this.researchStartInFlightByType.add(technology.type);
    this.startResearchError = null;
    this.cdr.markForCheck();

    this.gameApi
      .startTechnologyResearch(request, session.token)
      .pipe(
        timeout(10000),
        finalize(() => {
          this.researchStartInFlightByType.delete(technology.type);
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (ownedPlanets) => {
          this.applyOwnedPlanets(ownedPlanets);
          this.openTutorialAfterRender();
          this.cdr.markForCheck();
        },
        error: (error: { error?: { error?: string } }) => {
          this.startResearchError = resolveApiErrorMessage(
            this.i18n,
            error,
            this.i18n.t('researches.errors.addTechnologyToQueue'),
          );
          this.cdr.markForCheck();
        },
      });
  }

  protected queuedHelperSelectedLabId(mainPlanetId: string, slotIndex: number): string | null {
    return this.queuedHelperSelectionArray(mainPlanetId)[slotIndex] ?? null;
  }

  protected queuedHelperOptionsForSlot(
    queuedResearch: ResearchQueueRowVm,
    slotIndex: number,
  ): ResearchLabVm[] {
    const selectedId = this.queuedHelperSelectedLabId(queuedResearch.mainPlanetId, slotIndex);
    const selectedLab = selectedId ? (this.allResearchLabsById.get(selectedId) ?? null) : null;
    if (this.isQueuedHelperDropdownDisabled(queuedResearch.mainPlanetId, slotIndex)) {
      return selectedLab ? [selectedLab] : [];
    }

    const assignedElsewhere = this.assignedQueuedHelperIdsExcluding(
      queuedResearch.mainPlanetId,
      slotIndex,
    );
    const options = Array.from(this.allResearchLabsById.values())
      .filter(
        (lab) =>
          !assignedElsewhere.has(lab.id) &&
          this.canLabBeAssignedAsHelperForResearch(
            lab,
            queuedResearch.mainPlanetId,
            queuedResearch.technologyType,
          ),
      )
      .sort((left, right) => left.label.localeCompare(right.label));
    if (!selectedLab) {
      return options;
    }

    const alreadyIncluded = options.some((entry) => entry.id === selectedLab.id);
    if (alreadyIncluded) {
      return options;
    }

    return [selectedLab, ...options];
  }

  protected isQueuedHelperDropdownDisabled(mainPlanetId: string, slotIndex: number): boolean {
    if (this.helperSlotIndexes.length === 0) {
      return true;
    }

    if (slotIndex === 0) {
      return false;
    }

    return this.queuedHelperSelectedLabId(mainPlanetId, slotIndex - 1) === null;
  }

  protected onQueuedHelperSelectionChange(
    mainPlanetId: string,
    slotIndex: number,
    rawValue: unknown,
  ): void {
    const normalized =
      typeof rawValue === 'string' && rawValue.trim().length > 0 ? rawValue.trim() : null;
    const selected = this.queuedHelperSelectionArray(mainPlanetId);

    selected[slotIndex] = normalized;
    for (let index = slotIndex + 1; index < selected.length; index += 1) {
      selected[index] = null;
    }

    this.sanitizeQueuedHelperSelections();
  }

  protected canApplyQueuedHelperChanges(queuedResearch: ResearchQueueRowVm): boolean {
    if (this.researchHelperUpdateInFlightByPlanetId.has(queuedResearch.mainPlanetId)) {
      return false;
    }

    return this.isQueuedHelperSelectionDirty(queuedResearch);
  }

  protected applyQueuedHelperButtonLabel(queuedResearch: ResearchQueueRowVm): string {
    if (this.researchHelperUpdateInFlightByPlanetId.has(queuedResearch.mainPlanetId)) {
      return this.i18n.t('researches.actions.applying');
    }

    return this.i18n.t('researches.actions.applyHelpers');
  }

  protected onApplyQueuedHelperChanges(queuedResearch: ResearchQueueRowVm): void {
    if (!this.canApplyQueuedHelperChanges(queuedResearch)) {
      return;
    }

    const session = this.playerSession.load();
    if (!session) {
      return;
    }

    const request: UpdateResearchHelpersRequest = {
      x: queuedResearch.mainPlanetCoordinates.x,
      y: queuedResearch.mainPlanetCoordinates.y,
      z: queuedResearch.mainPlanetCoordinates.z,
      helperPlanets: this.selectedQueuedHelperCoordinates(queuedResearch.mainPlanetId),
    };

    this.researchHelperUpdateInFlightByPlanetId.add(queuedResearch.mainPlanetId);
    this.updateResearchHelpersError = null;
    this.cdr.markForCheck();

    this.gameApi
      .updateResearchHelpers(request, session.token)
      .pipe(
        timeout(10000),
        finalize(() => {
          this.researchHelperUpdateInFlightByPlanetId.delete(queuedResearch.mainPlanetId);
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (ownedPlanets) => {
          this.applyOwnedPlanets(ownedPlanets);
          this.cdr.markForCheck();
        },
        error: (error: { error?: { error?: string } }) => {
          this.updateResearchHelpersError = resolveApiErrorMessage(
            this.i18n,
            error,
            this.i18n.t('researches.errors.updateHelpers'),
          );
          this.cdr.markForCheck();
        },
      });
  }

  protected hasResearchQueueEntries(): boolean {
    return this.researchQueueRows().length > 0;
  }

  protected researchQueueRows(): ResearchQueueRowVm[] {
    const rows: ResearchQueueRowVm[] = [];
    let position = 1;
    for (const planet of this.allOwnedPlanets) {
      const queue = planet.objects.currentResearchQueue;
      if (!queue) {
        continue;
      }

      const technologyType = this.queueEntryTechnologyType(queue);
      const toLevel = this.queueEntryNextLevel(queue);
      const investedResearchPower = this.queueEntryInvestedResearchPower(queue);
      const helperLabs = this.queueEntryHelperLabs(queue);
      const baseTotalResearchTime = this.baseResearchTime(technologyType, toLevel);
      const remaining = Math.max(0, baseTotalResearchTime - investedResearchPower);
      const researchPower = this.researchQueuePower(planet, technologyType, helperLabs);
      const estimatedTurnsForCompletion =
        researchPower > 0 ? Math.ceil(remaining / researchPower) : null;

      rows.push({
        position,
        mainPlanetId: this.planetId(planet),
        mainPlanetCoordinates: {
          x: planet.coordinates.x,
          y: planet.coordinates.y,
          z: planet.coordinates.z,
        },
        planetLabel: `${planet.basicInfo.name} [${planet.coordinates.x}:${planet.coordinates.y}:${planet.coordinates.z}]`,
        mainLabLabel: this.researchLabCardLabel(planet),
        technologyType,
        fromLevel: Math.max(0, toLevel - 1),
        toLevel,
        helperLabsCount: helperLabs.length,
        helperSlotCount: this.helperSlotIndexes.length,
        status: this.i18n.t('researches.queue.statusResearching'),
        investedResearchPower,
        baseTotalResearchTime,
        estimatedTurnsForCompletion,
      });
      position += 1;
    }

    return rows;
  }

  private loadResearchesData(): void {
    const session = this.playerSession.load();
    if (!session) {
      this.loadError = this.i18n.t('researches.errors.noSession');
      return;
    }

    this.isLoading = true;
    this.loadError = null;
    this.startResearchError = null;

    this.gameApi
      .getOwnedPlanets(session.token)
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (ownedPlanets) => {
          this.applyOwnedPlanets(ownedPlanets);
          this.openTutorialAfterRender();
          this.cdr.markForCheck();
        },
        error: () => {
          this.loadError = this.i18n.t('researches.errors.loadPlanets');
          this.cdr.markForCheck();
        },
      });
  }

  private applyOwnedPlanets(ownedPlanets: ClientPlanetDto[]): void {
    const sorted = [...ownedPlanets].sort((left, right) =>
      this.comparePlanetCoordinates(left, right),
    );
    this.allOwnedPlanets = sorted;
    this.allOwnedPlanetsById.clear();
    for (const planet of sorted) {
      this.allOwnedPlanetsById.set(this.planetId(planet), planet);
    }

    this.techLevelsByType = this.buildTechLevelsMap(sorted);

    const planetsWithResearchLab = sorted.filter(
      (planet) => this.buildingLevel(planet, BuildingType.RESEARCH_LAB) > 0,
    );
    this.allOwnedPlanetsWithResearchLab = planetsWithResearchLab;

    const allResearchLabs = planetsWithResearchLab.map((planet) => this.toResearchLabVm(planet));
    this.allResearchLabsById.clear();
    for (const lab of allResearchLabs) {
      this.allResearchLabsById.set(lab.id, lab);
    }

    this.freeResearchLabs = allResearchLabs
      .filter((lab) => !lab.isBusy)
      .sort((left, right) => left.label.localeCompare(right.label));

    this.maxLabsPerTechnology = this.calculateMaxLabsPerTechnology();
    this.labSlotIndexes = Array.from({ length: this.maxLabsPerTechnology }, (_, index) => index);
    this.helperSlotIndexes = Array.from(
      { length: Math.max(0, this.maxLabsPerTechnology - 1) },
      (_, index) => index,
    );
    this.rebuildLabSelections();
    this.rebuildQueuedHelperSelections();
  }

  private toResearchLabVm(planet: ClientPlanetDto): ResearchLabVm {
    const labLevel = this.buildingLevel(planet, BuildingType.RESEARCH_LAB);
    const researchPower = this.researchPower(planet, labLevel);
    const id = this.planetId(planet);

    return {
      id,
      planet,
      labLevel,
      stock: this.labStock(planet),
      researchPower,
      label: this.i18n.t('researches.labs.optionLabel', {
        name: planet.basicInfo.name,
        level: labLevel,
        power: researchPower,
      }),
      isBusy:
        planet.objects.currentResearchQueue !== null || planet.objects.researchHelperFor !== null,
    };
  }

  private researchLabCardLabel(planet: ClientPlanetDto): string {
    const lab = this.allResearchLabsById.get(this.planetId(planet));
    if (!lab) {
      return `${planet.basicInfo.name} [${planet.coordinates.x}:${planet.coordinates.y}:${planet.coordinates.z}]`;
    }

    return `${planet.basicInfo.name} L${lab.labLevel} (${lab.researchPower})`;
  }

  private researchPower(planet: ClientPlanetDto, researchLabLevel: number): number {
    const basePower = this.buildingProductionValue(
      planet,
      BuildingType.RESEARCH_LAB,
      researchLabLevel,
    );
    const computerLevel = this.currentTechnologyLevel(TechnologyType.COMPUTER_TECHNOLOGY);
    const adaptiveLevel = this.currentTechnologyLevel(TechnologyType.ADAPTIVE_TECHNOLOGY);
    const irnLevel = this.currentTechnologyLevel(TechnologyType.INTERGALACTIC_RESEARCH_NETWORK);
    const scienceModifier = planet.info.planetaryParameters.scienceModifier;
    const energyState = this.calculateEnergyState(planet);
    const result =
      basePower *
      researchPowerMultiplier(computerLevel, adaptiveLevel, irnLevel) *
      scienceModifier *
      energyDeficitEfficiencyMultiplier(energyState.available, energyState.used);
    return Number.isFinite(result) ? Math.floor(result) : 0;
  }

  private calculateMaxLabsPerTechnology(): number {
    const irnLevel = this.currentTechnologyLevel(TechnologyType.INTERGALACTIC_RESEARCH_NETWORK);
    const formulaResult = Math.floor(1.5 * Math.sqrt(irnLevel) + 1);
    return Math.max(1, formulaResult);
  }

  private rebuildLabSelections(): void {
    const next = new Map<TechnologyType, Array<string | null>>();
    for (const technology of this.technologies) {
      const existing = this.selectedLabsByTechnology.get(technology.type) ?? [];
      const resized = Array.from(
        { length: this.maxLabsPerTechnology },
        (_, index) => existing[index] ?? null,
      );

      const queued = this.queuedResearchForTechnology(technology.type);
      if (queued) {
        resized[0] = this.planetId(queued.planet);
        const helperIds = this.queuedHelperLabIds(queued.queue);
        for (let slotIndex = 1; slotIndex < resized.length; slotIndex += 1) {
          resized[slotIndex] = helperIds[slotIndex - 1] ?? null;
        }
      }

      next.set(technology.type, resized);
    }

    this.selectedLabsByTechnology.clear();
    for (const [technologyType, selection] of next.entries()) {
      this.selectedLabsByTechnology.set(technologyType, selection);
    }

    this.sanitizeLabSelections();
  }

  private rebuildQueuedHelperSelections(): void {
    const next = new Map<string, Array<string | null>>();
    for (const planet of this.allOwnedPlanets) {
      const queue = planet.objects.currentResearchQueue;
      if (!queue) {
        continue;
      }

      const helperIds = this.queuedHelperLabIds(queue);
      const selection = Array.from(
        { length: this.helperSlotIndexes.length },
        (_, index) => helperIds[index] ?? null,
      );
      next.set(this.planetId(planet), selection);
    }

    this.queuedHelperSelectionsByPlanetId.clear();
    for (const [planetId, selection] of next.entries()) {
      this.queuedHelperSelectionsByPlanetId.set(planetId, selection);
    }

    this.sanitizeQueuedHelperSelections();
  }

  private sanitizeLabSelections(): void {
    const freeLabIds = new Set(this.freeResearchLabs.map((lab) => lab.id));
    const globallyAssigned = new Set<string>();
    const lockedMainLabByTechnology = new Map<TechnologyType, string>();
    const queuedHelperLabIdsByTechnology = new Map<TechnologyType, Set<string>>();
    for (const technology of this.technologies) {
      const queued = this.queuedResearchForTechnology(technology.type);
      if (!queued) {
        continue;
      }

      lockedMainLabByTechnology.set(technology.type, this.planetId(queued.planet));
      queuedHelperLabIdsByTechnology.set(
        technology.type,
        new Set(this.queuedHelperLabIds(queued.queue)),
      );
    }

    for (const technology of this.technologies) {
      const selection = this.selectionArray(technology.type);
      const lockedMainLabId = lockedMainLabByTechnology.get(technology.type) ?? null;
      if (lockedMainLabId) {
        selection[0] = lockedMainLabId;
      }

      const queuedHelperIds =
        queuedHelperLabIdsByTechnology.get(technology.type) ?? new Set<string>();
      for (let slotIndex = 0; slotIndex < selection.length; slotIndex += 1) {
        const previousSelected = slotIndex === 0 || selection[slotIndex - 1] !== null;
        const selectedLabId = selection[slotIndex];
        if (!previousSelected || !selectedLabId) {
          selection[slotIndex] = null;
          continue;
        }

        const isLockedMain = slotIndex === 0 && lockedMainLabId === selectedLabId;
        const isQueuedHelper = slotIndex > 0 && queuedHelperIds.has(selectedLabId);
        const isSelectable = freeLabIds.has(selectedLabId) || isLockedMain || isQueuedHelper;
        if (!isSelectable || globallyAssigned.has(selectedLabId)) {
          selection[slotIndex] = null;
          continue;
        }

        globallyAssigned.add(selectedLabId);
      }
    }
  }

  private sanitizeQueuedHelperSelections(): void {
    const globallyAssigned = new Set<string>();
    for (const planet of this.allOwnedPlanets) {
      const queue = planet.objects.currentResearchQueue;
      if (!queue) {
        continue;
      }

      const mainPlanetId = this.planetId(planet);
      const selection = this.queuedHelperSelectionArray(mainPlanetId);
      const technologyType = this.queueEntryTechnologyType(queue);
      for (let slotIndex = 0; slotIndex < selection.length; slotIndex += 1) {
        const previousSelected = slotIndex === 0 || selection[slotIndex - 1] !== null;
        const selectedLabId = selection[slotIndex];
        if (!previousSelected || !selectedLabId) {
          selection[slotIndex] = null;
          continue;
        }

        const selectedLab = this.allResearchLabsById.get(selectedLabId) ?? null;
        if (
          !selectedLab ||
          globallyAssigned.has(selectedLabId) ||
          !this.canLabBeAssignedAsHelperForResearch(selectedLab, mainPlanetId, technologyType)
        ) {
          selection[slotIndex] = null;
          continue;
        }

        globallyAssigned.add(selectedLabId);
      }
    }
  }

  private clearDuplicateLabAssignment(
    selectedLabId: string,
    keepTechnologyType: TechnologyType,
    keepSlotIndex: number,
  ): void {
    for (const technology of this.technologies) {
      const selection = this.selectionArray(technology.type);
      for (let slotIndex = 0; slotIndex < selection.length; slotIndex += 1) {
        const shouldKeep = technology.type === keepTechnologyType && slotIndex === keepSlotIndex;
        if (shouldKeep) {
          continue;
        }

        if (selection[slotIndex] === selectedLabId) {
          selection[slotIndex] = null;
        }
      }
    }
  }

  private assignedLabIdsExcluding(technologyType: TechnologyType, slotIndex: number): Set<string> {
    const assigned = new Set<string>();
    for (const technology of this.technologies) {
      const selection = this.selectionArray(technology.type);
      for (let index = 0; index < selection.length; index += 1) {
        const selectedLabId = selection[index];
        if (!selectedLabId) {
          continue;
        }

        if (technology.type === technologyType && index === slotIndex) {
          continue;
        }

        assigned.add(selectedLabId);
      }
    }

    return assigned;
  }

  private canLabBeAssignedAsHelperForResearch(
    lab: ResearchLabVm,
    mainPlanetId: string,
    technologyType: TechnologyType,
  ): boolean {
    if (lab.id === mainPlanetId) {
      return false;
    }

    if (lab.planet.objects.currentResearchQueue) {
      return false;
    }

    const helperReference = lab.planet.objects.researchHelperFor;
    if (!helperReference) {
      return true;
    }

    return (
      helperReference.technologyType === technologyType &&
      this.coordinatesId(helperReference.mainResearchCoordinates) === mainPlanetId
    );
  }

  private isQueuedHelperSelectionDirty(queuedResearch: ResearchQueueRowVm): boolean {
    const currentHelperIds = this.queuedHelperLabIdsForPlanetId(queuedResearch.mainPlanetId);
    const selectedHelperIds = this.queuedHelperSelectionArray(queuedResearch.mainPlanetId).filter(
      (entry): entry is string => Boolean(entry),
    );
    if (currentHelperIds.length !== selectedHelperIds.length) {
      return true;
    }

    for (let index = 0; index < currentHelperIds.length; index += 1) {
      if (currentHelperIds[index] !== selectedHelperIds[index]) {
        return true;
      }
    }

    return false;
  }

  private assignedQueuedHelperIdsExcluding(mainPlanetId: string, slotIndex: number): Set<string> {
    const assigned = new Set<string>();
    for (const [planetId, selection] of this.queuedHelperSelectionsByPlanetId.entries()) {
      for (let index = 0; index < selection.length; index += 1) {
        const selectedLabId = selection[index];
        if (!selectedLabId) {
          continue;
        }

        if (planetId === mainPlanetId && index === slotIndex) {
          continue;
        }

        assigned.add(selectedLabId);
      }
    }

    return assigned;
  }

  private firstAssignedLab(technologyType: TechnologyType): ResearchLabVm | null {
    const firstLabId = this.selectedLabId(technologyType, 0);
    if (!firstLabId) {
      return null;
    }

    return this.allResearchLabsById.get(firstLabId) ?? null;
  }

  private isTechnologyQueued(technologyType: TechnologyType): boolean {
    return this.queuedResearchForTechnology(technologyType) !== null;
  }

  private queuedResearchForTechnology(
    technologyType: TechnologyType,
  ): { planet: ClientPlanetDto; queue: TechnologyQueueEntryDto } | null {
    for (const planet of this.allOwnedPlanets) {
      const queue = planet.objects.currentResearchQueue;
      if (!queue) {
        continue;
      }

      if (this.queueEntryTechnologyType(queue) === technologyType) {
        return { planet, queue };
      }
    }

    return null;
  }

  private queuedHelperLabIds(queue: TechnologyQueueEntryDto): string[] {
    const ids: string[] = [];
    for (const helperCoordinates of this.queueEntryHelperLabs(queue)) {
      ids.push(this.coordinatesId(helperCoordinates));
    }

    return ids;
  }

  private queuedHelperLabIdsForPlanetId(mainPlanetId: string): string[] {
    const mainPlanet = this.allOwnedPlanetsById.get(mainPlanetId);
    const queue = mainPlanet?.objects.currentResearchQueue ?? null;
    if (!queue) {
      return [];
    }

    return this.queuedHelperLabIds(queue);
  }

  private selectedHelperCoordinates(technologyType: TechnologyType): ClientCoordinates[] {
    const selection = this.selectionArray(technologyType);
    const helperCoordinates: ClientCoordinates[] = [];
    const ids = new Set<string>();
    for (let slotIndex = 1; slotIndex < selection.length; slotIndex += 1) {
      const helperLabId = selection[slotIndex];
      if (!helperLabId || ids.has(helperLabId)) {
        continue;
      }

      const helperLab = this.allResearchLabsById.get(helperLabId);
      if (!helperLab) {
        continue;
      }

      ids.add(helperLabId);
      helperCoordinates.push({
        x: helperLab.planet.coordinates.x,
        y: helperLab.planet.coordinates.y,
        z: helperLab.planet.coordinates.z,
      });
    }

    return helperCoordinates;
  }

  private selectedQueuedHelperCoordinates(mainPlanetId: string): ClientCoordinates[] {
    const selection = this.queuedHelperSelectionArray(mainPlanetId);
    const helperCoordinates: ClientCoordinates[] = [];
    const ids = new Set<string>();
    for (const helperLabId of selection) {
      if (!helperLabId || ids.has(helperLabId)) {
        continue;
      }

      const helperLab = this.allResearchLabsById.get(helperLabId);
      if (!helperLab) {
        continue;
      }

      ids.add(helperLabId);
      helperCoordinates.push({
        x: helperLab.planet.coordinates.x,
        y: helperLab.planet.coordinates.y,
        z: helperLab.planet.coordinates.z,
      });
    }

    return helperCoordinates;
  }

  private queueEntryTechnologyType(entry: TechnologyQueueEntryDto): TechnologyType {
    return entry.technologyType as TechnologyType;
  }

  private queueEntryNextLevel(entry: TechnologyQueueEntryDto): number {
    const parsed = Number(entry.nextLevel);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 1;
    }

    return Math.max(1, Math.floor(parsed));
  }

  private queueEntryInvestedResearchPower(entry: TechnologyQueueEntryDto): number {
    const parsed = Number(entry.investedResearchPower);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 0;
    }

    return Math.floor(parsed);
  }

  private queueEntryHelperLabs(entry: TechnologyQueueEntryDto): ClientCoordinates[] {
    if (!Array.isArray(entry.helperLabs)) {
      return [];
    }

    const uniqueIds = new Set<string>();
    const result: ClientCoordinates[] = [];
    for (const helper of entry.helperLabs) {
      if (
        !helper ||
        !Number.isInteger(helper.x) ||
        !Number.isInteger(helper.y) ||
        !Number.isInteger(helper.z)
      ) {
        continue;
      }

      if (helper.x < 0 || helper.y < 0 || helper.z < 0) {
        continue;
      }

      const id = `${helper.x}:${helper.y}:${helper.z}`;
      if (uniqueIds.has(id)) {
        continue;
      }

      uniqueIds.add(id);
      result.push({ x: helper.x, y: helper.y, z: helper.z });
    }

    return result;
  }

  private baseResearchTime(technologyType: TechnologyType, toLevel: number): number {
    const technology = this.technologies.find((entry) => entry.type === technologyType);
    if (!technology) {
      return 0;
    }

    const cost = technology.getCostForLevel(toLevel);
    const total = cost.getTotalResourceAmount();
    if (!Number.isFinite(total) || total <= 0) {
      return 0;
    }

    return Math.floor(total);
  }

  private researchQueuePower(
    starterPlanet: ClientPlanetDto,
    technologyType: TechnologyType,
    helperLabs: ClientCoordinates[],
  ): number {
    let total = this.researchPower(
      starterPlanet,
      this.buildingLevel(starterPlanet, BuildingType.RESEARCH_LAB),
    );

    for (const helperCoordinates of helperLabs) {
      const helperPlanet = this.allOwnedPlanetsById.get(
        `${helperCoordinates.x}:${helperCoordinates.y}:${helperCoordinates.z}`,
      );
      if (!helperPlanet) {
        continue;
      }

      const helperReference = helperPlanet.objects.researchHelperFor;
      if (!helperReference || helperReference.technologyType !== technologyType) {
        continue;
      }

      const target = helperReference.mainResearchCoordinates;
      if (
        target.x !== starterPlanet.coordinates.x ||
        target.y !== starterPlanet.coordinates.y ||
        target.z !== starterPlanet.coordinates.z
      ) {
        continue;
      }

      const helperLevel = this.buildingLevel(helperPlanet, BuildingType.RESEARCH_LAB);
      total += this.researchPower(helperPlanet, helperLevel);
    }

    return Math.max(0, Math.floor(total));
  }

  private selectionArray(technologyType: TechnologyType): Array<string | null> {
    const existing = this.selectedLabsByTechnology.get(technologyType);
    if (existing) {
      return existing;
    }

    const initialized = Array.from({ length: this.maxLabsPerTechnology }, () => null);
    this.selectedLabsByTechnology.set(technologyType, initialized);
    return initialized;
  }

  private queuedHelperSelectionArray(mainPlanetId: string): Array<string | null> {
    const existing = this.queuedHelperSelectionsByPlanetId.get(mainPlanetId);
    if (existing) {
      return existing;
    }

    const initialized = Array.from({ length: this.helperSlotIndexes.length }, () => null);
    this.queuedHelperSelectionsByPlanetId.set(mainPlanetId, initialized);
    return initialized;
  }

  private buildTechLevelsMap(planets: ClientPlanetDto[]): Map<TechnologyType, number> {
    const map = new Map<TechnologyType, number>();
    for (const planet of planets) {
      for (const entry of planet.reportData?.techLevels ?? []) {
        const techType = entry.type as TechnologyType;
        const previous = map.get(techType) ?? 0;
        if (entry.level > previous) {
          map.set(techType, entry.level);
        }
      }
    }

    return map;
  }

  private calculateEnergyState(planet: ClientPlanetDto): EnergyState {
    const solarProduction = this.buildingProductionValue(
      planet,
      BuildingType.SOLAR_WIND_GEOTHERMAL,
      this.buildingLevel(planet, BuildingType.SOLAR_WIND_GEOTHERMAL),
    );
    const nuclearProduction = this.buildingProductionValue(
      planet,
      BuildingType.NUCLEAR_PLANT,
      this.buildingLevel(planet, BuildingType.NUCLEAR_PLANT),
    );
    const fusionProduction = this.resolveFusionReactorOperationForPlanet(planet).powerOutput;

    const energyModifierRES = planet.info.planetaryParameters.energyModifierRES;
    const energyModifierNuclear = planet.info.planetaryParameters.energyModifierNuclear;
    const energyTechLevel = this.currentTechnologyLevel(TechnologyType.ENERGY_TECHNOLOGY);

    const availableEnergy =
      (solarProduction * energyModifierRES +
        nuclearProduction * energyModifierNuclear +
        fusionProduction) *
      (1 + (energyTechLevel * 2) / 100);

    let usedEnergy = 0;
    for (const entry of planet.objects.buildingsLevels) {
      const buildingType = entry.type as BuildingType;
      const level = entry.level;
      if (level <= 0) {
        continue;
      }

      const blueprint = this.buildingBlueprintsByType.get(buildingType);
      if (!blueprint) {
        continue;
      }

      const powerPerLevel = blueprint.powerConsumption ?? 0;
      if (powerPerLevel <= 0) {
        continue;
      }

      const maxConsumption = Math.max(0, level * powerPerLevel);
      const current = this.currentPowerConsumption(planet, buildingType);
      usedEnergy += Math.min(maxConsumption, Math.max(0, current));
    }

    return {
      used: usedEnergy,
      available: availableEnergy,
    };
  }

  private buildingProductionValue(
    planet: ClientPlanetDto,
    buildingType: BuildingType,
    level: number,
  ): number {
    if (level <= 0) {
      return 0;
    }

    const blueprint = this.buildingBlueprintsByType.get(buildingType);
    if (!blueprint) {
      return 0;
    }

    const raw = blueprint.production1[level - 1] * this.structuralUtilizationForPlanet(planet, buildingType);
    if (!Number.isFinite(raw)) {
      return 0;
    }

    const powerPerLevel = blueprint.powerConsumption ?? 0;
    if (powerPerLevel <= 0) {
      return Math.floor(raw);
    }

    const maxConsumption = Math.max(0, level * powerPerLevel);
    if (maxConsumption <= 0) {
      return Math.floor(raw);
    }

    const currentConsumption = this.currentPowerConsumption(planet, buildingType);
    const utilization = Math.min(maxConsumption, Math.max(0, currentConsumption)) / maxConsumption;
    return Math.floor(raw * utilization);
  }

  private currentPowerConsumption(planet: ClientPlanetDto, buildingType: BuildingType): number {
    const level = this.buildingLevel(planet, buildingType);
    if (level <= 0) {
      return 0;
    }

    const blueprint = this.buildingBlueprintsByType.get(buildingType);
    const powerPerLevel = blueprint?.powerConsumption ?? 0;
    const maxConsumption = Math.max(0, level * powerPerLevel);
    if (maxConsumption <= 0) {
      return 0;
    }

    const entry = this.findPowerConsumptionEntry(
      planet.objects.buildingsCurrentPowerConsumption,
      buildingType,
    );
    if (!entry) {
      return maxConsumption;
    }

    return Math.min(maxConsumption, Math.max(0, entry.currentPowerConsumption));
  }

  private resolveFusionReactorOperationForPlanet(planet: ClientPlanetDto) {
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
      selectedStage: this.selectedFusionReactorStageForPlanet(planet),
      maxStage: fusionLevel,
      structuralUtilization: this.structuralUtilizationForPlanet(
        planet,
        BuildingType.FUSION_REACTOR,
      ),
      energyTechnologyLevel: this.currentTechnologyLevel(TechnologyType.ENERGY_TECHNOLOGY),
      adaptiveTechnologyLevel: this.currentTechnologyLevel(TechnologyType.ADAPTIVE_TECHNOLOGY),
      solarProduction: this.buildingProductionValue(
        planet,
        BuildingType.SOLAR_WIND_GEOTHERMAL,
        this.buildingLevel(planet, BuildingType.SOLAR_WIND_GEOTHERMAL),
      ),
      nuclearProduction: this.buildingProductionValue(
        planet,
        BuildingType.NUCLEAR_PLANT,
        this.buildingLevel(planet, BuildingType.NUCLEAR_PLANT),
      ),
      otherEnergyUsed,
      energyModifierRES: planet.info.planetaryParameters.energyModifierRES,
      energyModifierNuclear: planet.info.planetaryParameters.energyModifierNuclear,
      deuteriumSynthesizerProduction: this.buildingProductionValue(
        planet,
        BuildingType.DEUTERIUM_SYNTHESIZER,
        this.buildingLevel(planet, BuildingType.DEUTERIUM_SYNTHESIZER),
      ),
      deuteriumModifier: planet.info.planetaryParameters.deuteriumModifier,
      fusionPowerAtStage: (stage) =>
        this.rawBuildingProductionAtStage(BuildingType.FUSION_REACTOR, stage, 'production1'),
      fusionDeuteriumAtStage: (stage) =>
        this.rawBuildingProductionAtStage(BuildingType.FUSION_REACTOR, stage, 'production2'),
    });
  }

  private selectedFusionReactorStageForPlanet(planet: ClientPlanetDto): number {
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
    key: 'production1' | 'production2',
  ): number {
    if (stage <= 0) {
      return 0;
    }

    const blueprint = this.buildingBlueprintsByType.get(buildingType);
    if (!blueprint) {
      return 0;
    }

    const value = blueprint[key][stage - 1];
    return Number.isFinite(value) ? value : 0;
  }

  private buildingLevel(planet: ClientPlanetDto, buildingType: BuildingType): number {
    const entry = this.findBuildingLevelEntry(planet.objects.buildingsLevels, buildingType);
    return entry?.level ?? 0;
  }

  private findBuildingLevelEntry(
    entries: BuildingLevelEntry[],
    buildingType: BuildingType,
  ): BuildingLevelEntry | null {
    for (const entry of entries) {
      if ((entry.type as BuildingType) === buildingType) {
        return entry;
      }
    }

    return null;
  }

  private findPowerConsumptionEntry(
    entries: BuildingPowerConsumptionEntry[],
    buildingType: BuildingType,
  ): BuildingPowerConsumptionEntry | null {
    for (const entry of entries) {
      if ((entry.type as BuildingType) === buildingType) {
        return entry;
      }
    }

    return null;
  }

  private structuralUtilizationForPlanet(
    planet: ClientPlanetDto,
    buildingType: BuildingType,
  ): number {
    const entry = this.findStructuralPointsEntry(
      planet.objects.buildingsCurrentStructuralPoints,
      buildingType,
    );
    if (!entry || entry.maxStructuralPoints <= 0) {
      return 1;
    }

    const minimum = 0.02 + this.buildingLevel(planet, BuildingType.BUNKER_NETWORK) * 0.01;
    return Math.min(1, Math.max(minimum, entry.currentStructuralPoints / entry.maxStructuralPoints));
  }

  private findStructuralPointsEntry(
    entries: BuildingStructuralPointsEntry[],
    buildingType: BuildingType,
  ): BuildingStructuralPointsEntry | null {
    for (const entry of entries) {
      if ((entry.type as BuildingType) === buildingType) {
        return entry;
      }
    }

    return null;
  }

  private planetId(planet: ClientPlanetDto): string {
    return this.coordinatesId(planet.coordinates);
  }

  private coordinatesId(coordinates: ClientCoordinates): string {
    return `${coordinates.x}:${coordinates.y}:${coordinates.z}`;
  }

  private openTutorialAfterRender(): void {
    setTimeout(() => {
      this.cdr.detectChanges();
      this.tutorialService.autoOpenTutorial('researchesView');
    });
  }

  private comparePlanetCoordinates(left: ClientPlanetDto, right: ClientPlanetDto): number {
    if (left.coordinates.y !== right.coordinates.y) {
      return left.coordinates.y - right.coordinates.y;
    }

    if (left.coordinates.x !== right.coordinates.x) {
      return left.coordinates.x - right.coordinates.x;
    }

    return left.coordinates.z - right.coordinates.z;
  }

  private createTechnologyDetailDialogData(technology: Technology): PlanetObjectDetailDialogData {
    const currentLevel = this.currentTechnologyLevel(technology.type);
    const targetLevel = this.technologyTargetLevel(technology.type);
    const firstLab = this.firstAssignedLab(technology.type);
    const queuedResearch = this.queuedResearchForTechnology(technology.type);
    const selectedHelpers = this.selectedHelperCoordinates(technology.type);
    const preview = this.researchPreview(technology);

    const summaryRows: PlanetObjectDetailRow[] = [
      {
        label: this.i18n.t('researches.details.currentLevel'),
        value: String(currentLevel),
      },
      {
        label: this.i18n.t('researches.details.targetLevel'),
        value: `L${targetLevel}`,
      },
    ];

    const assignmentRows: PlanetObjectDetailRow[] = [
      {
        label: this.i18n.t('researches.details.mainLab'),
        value: firstLab ? firstLab.label : this.i18n.t('researches.details.notSelected'),
        tone: firstLab ? 'default' : 'warn',
      },
      {
        label: this.i18n.t('researches.details.helperLabs'),
        value:
          selectedHelpers.length > 0
            ? selectedHelpers
                .map((coordinates) => `${coordinates.x}:${coordinates.y}:${coordinates.z}`)
                .join(', ')
            : this.i18n.t('researches.details.noneSelected'),
        tone: selectedHelpers.length > 0 ? 'default' : 'muted',
      },
    ];

    if (queuedResearch) {
      assignmentRows.push(
        {
          label: this.i18n.t('researches.details.queuedOn'),
          value: `${queuedResearch.planet.basicInfo.name} [${queuedResearch.planet.coordinates.x}:${queuedResearch.planet.coordinates.y}:${queuedResearch.planet.coordinates.z}]`,
          tone: 'good',
        },
        {
          label: this.i18n.t('researches.details.queueStatus'),
          value: this.i18n.t('researches.queue.statusResearching'),
          tone: 'good',
        },
      );
    } else {
      assignmentRows.push({
        label: this.i18n.t('researches.details.queueStatus'),
        value: preview.enabled
          ? this.i18n.t('researches.details.readyToStart')
          : this.i18n.t('researches.details.notReady'),
        tone: preview.enabled ? 'good' : 'warn',
      });
    }

    const sections: PlanetObjectDetailSection[] = [
      this.createDetailSection(this.i18n.t('researches.details.summary'), summaryRows),
      this.createDetailSection(this.i18n.t('common.economy.researchPreview'), preview.rows),
      this.createDetailSection(this.i18n.t('researches.sections.labAssignment'), assignmentRows),
      this.createDetailSection(
        this.i18n.t('researches.list.nextLevelCost', { level: targetLevel }),
        this.detailRowsFromCostRows(this.technologyCostRows(technology)),
      ),
      this.createDetailSection(
        this.i18n.t('researches.sections.requirements'),
        this.detailRowsFromRequirementRows(this.technologyRequirementRows(technology)),
      ),
    ];

    return {
      kindLabel: this.i18n.t('researches.details.kindLabel'),
      title: technology.type,
      subtitle: firstLab
        ? `${firstLab.planet.basicInfo.name} | ${this.i18n.t('researches.details.subtitleView')}`
        : `${this.i18n.t('researches.details.subtitleView')} | ${this.i18n.t('researches.details.subtitleObject')}`,
      description: this.technologyDescription(technology),
      previewImagePath: technology.imagePath,
      rawImagePath: toRawImagePath(technology.imagePath),
      sections,
    };
  }

  private createDetailSection(
    title: string,
    rows: PlanetObjectDetailRow[],
  ): PlanetObjectDetailSection {
    return {
      title,
      rows,
    };
  }

  private detailRowsFromCostRows(rows: ResearchCostRowVm[]): PlanetObjectDetailRow[] {
    return rows.map((row) => ({
      label: row.label,
      value: String(row.amount),
      tone: row.isEnough ? 'default' : 'bad',
    }));
  }

  private detailRowsFromRequirementRows(rows: ResearchRequirementRowVm[]): PlanetObjectDetailRow[] {
    return rows.map((row) => {
      if (row.isPlaceholder) {
        return {
          label: this.i18n.t('researches.details.requirement'),
          value: row.label,
          tone: 'muted',
        };
      }

      const separatorIndex = row.label.indexOf(':');
      const rawLabel = separatorIndex >= 0 ? row.label.slice(0, separatorIndex).trim() : row.label;
      const value =
        separatorIndex >= 0
          ? row.label.slice(separatorIndex + 1).trim()
          : row.isMet
            ? this.i18n.t('researches.details.met')
            : this.i18n.t('researches.details.missing');

      return {
        label: rawLabel,
        value,
        tone: row.isMet ? 'good' : 'bad',
      };
    });
  }
}
