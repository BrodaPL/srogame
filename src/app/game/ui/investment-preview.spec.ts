import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { englishTestI18n as i18n } from '../../i18n/testing/runtime-text-test.utils';
import { ResourcesPack } from '../../models/resources-pack';
import { investmentPreview, shipyardPreview } from './investment-preview';
import { attentionTone, planetAttentionTab } from './planet-attention';

const stock = {
  metal: { current: 90, productionPerTurn: 10, capacity: 1000 },
  crystal: { current: 80, productionPerTurn: 5, capacity: 1000 },
  deuterium: { current: 50, productionPerTurn: 1, capacity: 1000 },
};

const order = {
  type: 'Fighter',
  amount: 2,
  unitCost: new ResourcesPack(40, 20, 0),
  stock,
  requirements: [],
  hasShipyard: true,
  full: false,
  busy: false,
  exceedsDepot: false,
  power: 30,
};

describe('UI investment previews', () => {
  it('distinguishes an affordable unit awaiting quantity from a blocked order', () => {
    const empty = { ...order, amount: null };
    expect(shipyardPreview(i18n, empty)).toMatchObject({ enabled: false, available: true });
    for (const blocked of [
      { exceedsDepot: true }, { full: true }, { busy: true }, { hasShipyard: false },
      { unitCost: new ResourcesPack(91, 20, 0) },
      { requirements: [{ label: 'Lab', isMet: false }] },
    ]) {
      expect(shipyardPreview(i18n, { ...empty, ...blocked })).toMatchObject({
        enabled: false, available: false,
      });
    }
  });

  it('uses the entire batch for payment, time and shortages without modifying stock', () => {
    const ready = shipyardPreview(i18n, order);
    expect(ready.enabled).toBe(true);
    expect(ready.text).toContain('After payment · Metal 10  Crystal 40  Deuterium 50');
    expect(ready.rows.at(-1)?.value).toBe('4');

    const short = shipyardPreview(i18n, { ...order, amount: 3 });
    expect(short.enabled).toBe(false);
    expect(short.text).toContain('Missing · Metal 30');
    expect(short.text).toContain('income (turns) · 3');
    expect(short.text).not.toContain('After payment');
    expect(stock.metal.current).toBe(90);
  });

  it('keeps invalid quantity, busy, full queue, depot and prerequisite states distinct', () => {
    const cases = [
      { amount: null }, { busy: true }, { full: true }, { exceedsDepot: true },
      { hasShipyard: false }, { requirements: [{ label: 'Lab 1/2', isMet: false }] },
    ].map(overrides => shipyardPreview(i18n, { ...order, ...overrides }));
    expect(cases.every(preview => !preview.enabled)).toBe(true);
    expect(new Set(cases.map(preview => preview.status)).size).toBe(cases.length);
    expect(cases[5].text).toContain('Lab 1/2');
  });

  it('does not present a missing lab as an empty warehouse or charge a queued job again', () => {
    const options = { title: 'Research', cost: order.unitCost, requirements: [] };
    const unassigned = investmentPreview(i18n, { ...options, stock: null, blocked: 'Select lab' });
    expect(unassigned.status).toBe('Select lab');
    expect(unassigned.text).not.toContain('Missing');
    const running = investmentPreview(i18n, {
      ...options, stock, blocked: 'Researching', paid: true, duration: 7,
    });
    expect(running.enabled).toBe(false);
    expect(running.text).not.toContain('Cost');
    expect(running.rows.at(-1)?.value).toBe('7');
  });
});

describe('planet alerts', () => {
  it('keeps spare capacity distinct from low energy and opens the relevant planet tab', () => {
    expect(attentionTone('Empty building queue')).toBe('idle');
    expect(attentionTone('Energy insufficient')).toBe('danger');
    expect(planetAttentionTab('Empty shipyard queue')).toBe('ships');
    expect(planetAttentionTab('Reduced research power')).toBe('facilities');
    expect(planetAttentionTab('Damaged defences present')).toBe('defences');
  });
});
