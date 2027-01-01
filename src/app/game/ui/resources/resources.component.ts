import { Component, Input, inject } from '@angular/core';
import { I18nService } from '../../../i18n/i18n.service';
import { InfoPreviewComponent } from '../../../shared/tooltip/info-preview.component';
import { RouterLink } from '@angular/router';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';
import { storedIncome } from '../resource-forecast';

export type ResourceDisplay = {
  current?: number | null;
  productionPerTurn?: number | null;
  storedPerTurn?: number;
  capacity?: number | null;
  used?: number | null;
  available?: number | null;
};

export type PlanetPowersDisplay = {
  industryPower: number;
  droneIndustryPower?: number | null;
  totalIndustryPower?: number | null;
  shipyardPower: number;
  droneShipyardPower?: number | null;
  totalShipyardPower?: number | null;
  researchPower: number;
  industryPowerLimited: boolean;
  shipyardPowerLimited: boolean;
  researchPowerLimited: boolean;
  shipRepair?: number | null;
  industryRepair?: number | null;
  droneRepair?: number | null;
};

export type ResourceHeaderIndicator = {
  label: string;
  isCurrent: boolean;
  tone: 'safe' | 'neutral' | 'danger';
  queryParams: Record<string, string | number | boolean>;
  title?: string;
};

export type ResourceTitleLink = {
  label: string;
  routerLink: string;
  queryParams?: Record<string, string | number | boolean>;
  title?: string;
};

@Component({
  selector: 'app-resources',
  imports: [RouterLink, TooltipDirective, InfoPreviewComponent],
  templateUrl: './resources.component.html'
})
export class ResourcesComponent {
  private readonly i18n = inject(I18nService);
  protected readonly materials = ['metal', 'crystal', 'deuterium'] as const;
  protected readonly resourceIcons = {
    metal: 'images/icons/normal/metal_big.png',
    crystal: 'images/icons/normal/crystal_big.png',
    deuterium: 'images/icons/normal/deuter_big.png',
    energy: 'images/icons/normal/energy_big.png',
    powers: 'images/icons/normal/industry_big.png'
  } as const;

  @Input() aggregate = false;
  @Input() viewName = '';
  @Input() titlePrefix = '';
  @Input() titleLink: ResourceTitleLink | null = null;
  @Input() titleSuffix = '';
  @Input() headerIndicators: ResourceHeaderIndicator[] = [];
  @Input() metal: ResourceDisplay | null = null;
  @Input() crystal: ResourceDisplay | null = null;
  @Input() deuterium: ResourceDisplay | null = null;
  @Input() energy: ResourceDisplay | null = null;
  @Input() energyTooltip: string | null = null;
  @Input() powers: PlanetPowersDisplay | null = null;

  protected label(key: string): string {
    return this.i18n.t('common.resources.' + key);
  }

  protected number(value: number | null | undefined, signed = false): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return (signed && value > 0 ? '+' : '') + value.toLocaleString(this.i18n.language(), {
      maximumFractionDigits: 2
    });
  }

  protected income(resource: ResourceDisplay | null): string {
    const rate = resource?.productionPerTurn;
    if (rate == null || resource?.current == null || resource.capacity == null) return '—';
    const gain = resource.storedPerTurn ?? storedIncome(resource.current, resource.capacity, rate);
    return this.number(gain, true) + ' / ' + this.label('turn');
  }

  protected storageText(name: string, value: ResourceDisplay | null): string {
    const lines = [
      this.label(name) + ' · ' + this.label('storage'),
      this.number(value?.current) + ' / ' + this.number(value?.capacity),
      this.label('available') + ' · ' + this.number(value?.productionPerTurn, true),
      this.label('stored') + ' · ' + this.income(value)
    ];
    // Totals across colonies cannot predict when each local warehouse will fill.
    if (!this.aggregate && value?.capacity && value.current != null &&
        value.productionPerTurn && value.productionPerTurn > 0 && value.current < value.capacity) {
      const turns = Math.ceil((value.capacity - value.current) / value.productionPerTurn);
      lines.push(this.i18n.t('common.resources.untilFull', { turns }));
    }
    return lines.join('\n');
  }

  protected balance(): string {
    if (this.energy?.used == null || this.energy.available == null) return '—';
    return this.number(this.energy.available - this.energy.used, true);
  }

  protected energyText(): string {
    return [this.label('energy'), this.label('used') + ' / ' + this.label('available'),
      this.number(this.energy?.used) + ' / ' + this.number(this.energy?.available),
      this.energyTooltip].filter(Boolean).join('\n');
  }

  protected powerText(): string {
    const p = this.powers;
    if (!p) return '—';
    const split = (base: number, drones?: number | null, total?: number | null) =>
      drones != null && total != null
        ? this.number(base) + ' + ' + this.number(drones) + ' (' + this.label('drones') + ') = ' + this.number(total)
        : this.number(base);
    const lines = [
      this.label('powers'),
      this.label('industry') + '  ' + split(p.industryPower, p.droneIndustryPower, p.totalIndustryPower),
      this.label('shipyard') + '  ' + split(p.shipyardPower, p.droneShipyardPower, p.totalShipyardPower),
      this.label('research') + '  ' + this.number(p.researchPower)
    ];
    for (const key of ['shipRepair', 'industryRepair', 'droneRepair'] as const) {
      if (p[key] != null) lines.push(this.label(key) + '  ' + this.number(p[key]));
    }
    return lines.join('\n');
  }

  protected isEnergyOverloaded(resource: ResourceDisplay | null): boolean {
    const usagePercent = this.energyUsagePercent(resource);
    return usagePercent !== null && usagePercent > 100;
  }

  protected isEnergyAtHundred(resource: ResourceDisplay | null): boolean {
    const usagePercent = this.energyUsagePercent(resource);
    if (usagePercent === null || usagePercent > 100) {
      return false;
    }

    return Math.abs(usagePercent - 100) < 0.0001;
  }

  protected isEnergyNearLimit(resource: ResourceDisplay | null): boolean {
    const usagePercent = this.energyUsagePercent(resource);
    if (usagePercent === null || usagePercent > 100) {
      return false;
    }

    return usagePercent >= 90 && !this.isEnergyAtHundred(resource);
  }

  protected storagePercent(value: ResourceDisplay | null): number | null {
    if (value?.current == null || !value.capacity || value.capacity <= 0) return null;
    return value.current / value.capacity * 100;
  }

  private energyUsagePercent(resource: ResourceDisplay | null): number | null {
    if (!resource) {
      return null;
    }

    if (resource.used === null || resource.used === undefined) {
      return null;
    }

    if (resource.available === null || resource.available === undefined) {
      return null;
    }

    if (resource.available <= 0) {
      return resource.used > 0 ? Number.POSITIVE_INFINITY : 0;
    }

    return (resource.used / resource.available) * 100;
  }
}
