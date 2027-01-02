import type { I18nService } from '../../i18n/i18n.service';
import type { Building } from '../../models/buildings/building';
import { BuildingType } from '../../models/enums/building-type';
import type { ResourcesPack } from '../../models/resources-pack';
import type { ResourceDisplay } from './resources/resources.component';
import { savingTurns } from './resource-forecast';

type Stock = Pick<ResourcesPack, 'metal' | 'crystal' | 'deuterium'>;
export type StockDisplays = Record<keyof Stock, ResourceDisplay | null>;
type Requirement = { label: string; isMet: boolean };
type Row = { label: string; value: string; tone?: 'bad' };
type Options = {
  title: string;
  cost: Stock;
  stock: StockDisplays | null;
  requirements: Requirement[];
  blocked: string | null;
  duration?: number | null;
  durationLabel?: string;
  paid?: boolean;
};

const materials = ['metal', 'crystal', 'deuterium'] as const;

export function investmentPreview(i18n: I18nService, options: Options) {
  const { title, stock, cost, requirements, paid, duration } = options;
  const t = (key: string) => i18n.t('buildings.preview.' + key);
  const number = (value: number) => value.toLocaleString(i18n.language(), { maximumFractionDigits: 2 });
  const unmet = requirements.filter(row => !row.isMet);
  const budget = materials.map(key => ({
    label: i18n.t('common.resources.' + key),
    current: stock?.[key]?.current ?? 0,
    income: stock?.[key]?.productionPerTurn ?? 0,
    capacity: stock?.[key]?.capacity ?? 0,
    cost: cost[key],
  }));
  const missing = budget.filter(r => r.cost > r.current);
  const blocker = options.blocked ?? (unmet.length
    ? i18n.t('buildings.requirements.unmet', { unmet: unmet.length, total: requirements.length })
    : missing.length || !stock ? t('stock') : null);
  const status = blocker ?? t('available');
  const rows: Row[] = [{ label: i18n.t('buildings.dialog.status'), value: status }];
  if (!paid) {
    for (const row of unmet) {
      rows.push({ label: i18n.t('buildings.requirements.missing'), value: row.label });
    }
    rows.push({ label: t('cost'), value: budget.map(r => r.label + ' ' + number(r.cost)).join('  ') });
    if (stock && missing.length) {
      rows.push({
        label: t('missing'), tone: 'bad',
        value: missing.map(r => r.label + ' ' + number(r.cost - r.current)).join('  '),
      });
      const turns = savingTurns(budget);
      rows.push(turns === null ? { label: t('blocked'), value: '' }
        : { label: t('saving'), value: number(turns) });
    } else if (stock && !blocker) {
      rows.push({ label: t('after'),
        value: budget.map(r => r.label + ' ' + number(r.current - r.cost)).join('  ') });
    }
  }
  if (duration !== undefined) {
    rows.push({ label: options.durationLabel ?? i18n.t('buildings.table.eta'),
      value: duration === null ? '—' : number(duration) });
  }
  return { rows, status, enabled: !blocker, text: previewText(title, rows) };
}

function previewText(title: string, rows: Row[]): string {
  return [title, ...rows.map(r => r.value ? r.label + ' · ' + r.value : r.label)].join('\n');
}

export function buildingUpgradePreview(i18n: I18nService, building: Building, level: number,
  options: Omit<Options, 'title' | 'cost'>, production: string, description: string) {
  const title = `${building.type} · L${level} → L${level + 1}`;
  const result = investmentPreview(i18n, { ...options, title, cost: building.getCostForLevel(level + 1) });
  const next = building.production1[level];
  if (next != null && building.type !== BuildingType.FUSION_REACTOR) {
    const delta = (a: number, b: number) =>
      a.toLocaleString(i18n.language(), { maximumFractionDigits: 2 }) + ' → ' + b.toLocaleString(i18n.language(), { maximumFractionDigits: 2 });
    result.rows.push({
      label: production + ' (' + i18n.t('buildings.preview.nominal') + ')',
      value: delta(building.production1[level - 1] ?? 0, next),
    });
    if (building.powerConsumption > 0) {
      result.rows.push({
        label: i18n.t('buildings.preview.consumption'),
        value: delta(level * building.powerConsumption, (level + 1) * building.powerConsumption),
      });
    }
  } else {
    result.rows.push({ label: description, value: '' });
  }
  result.text = previewText(title, result.rows);
  return result;
}

export function shipyardPreview(i18n: I18nService, options: {
  type: string;
  amount: number | null;
  unitCost: ResourcesPack;
  stock: StockDisplays;
  requirements: Requirement[];
  hasShipyard: boolean;
  busy: boolean;
  full: boolean;
  exceedsDepot: boolean;
  power: number;
}) {
  const { type, amount, unitCost, stock, requirements, power } = options;
  const canAffordOne = materials.every(key => (stock[key]?.current ?? 0) >= unitCost[key]);
  const needsAmount = amount === null && canAffordOne && requirements.every(r => r.isMet);
  const blocked = options.busy ? i18n.t('buildings.preview.busy')
    : !options.hasShipyard ? i18n.t('production.actions.buildShipyardFirst')
    : options.full ? i18n.t('buildings.preview.full')
    : options.exceedsDepot ? i18n.t('production.actions.bombDepotCapacityReached')
    : needsAmount ? i18n.t('common.economy.enterAmount')
    : null;
  // With an empty or invalid input show only the cost of one unit. Never order by default.
  const quantity = amount ?? 1;
  const result = investmentPreview(i18n, {
    title: type + ' × ' + quantity,
    cost: { metal: unitCost.metal * quantity, crystal: unitCost.crystal * quantity,
      deuterium: unitCost.deuterium * quantity },
    stock, requirements, blocked,
    durationLabel: i18n.t('common.economy.productionTime'),
    duration: power > 0 ? Math.ceil(Math.floor(unitCost.getTotalResourceAmount()) * quantity / power) : null,
  });
  return { ...result, available: result.enabled || (needsAmount && options.hasShipyard &&
    !options.busy && !options.full && !options.exceedsDepot) };
}
