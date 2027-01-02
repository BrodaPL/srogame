import { describe, expect, it } from 'vitest';
import { routeRepairDroneProduction } from '../repair-drone-production';

describe('planet repair-drone production', () => {
  const both = { hasBuildingQueueWork: true, hasShipyardQueueWork: true };
  it('keeps legacy priority and gives the only active queue all power', () => {
    expect(routeRepairDroneProduction(9, both).droneIndustryPower).toBe(9);
    expect(routeRepairDroneProduction(9, {
      ...both, hasShipyardQueueWork: false, droneIndustryPercent: 0,
    }).droneIndustryPower).toBe(9);
    expect(routeRepairDroneProduction(9, {
      ...both, hasBuildingQueueWork: false, droneIndustryPercent: 100,
    }).droneShipyardPower).toBe(9);
  });
  it('never allocates the same point twice, including odd totals', () => {
    for (let percent = 0; percent <= 100; percent++) {
      const split = routeRepairDroneProduction(17, { ...both, droneIndustryPercent: percent });
      expect(split.droneIndustryPower + split.droneShipyardPower).toBe(17);
      expect(Math.abs(split.droneIndustryPower - 17 * percent / 100)).toBeLessThanOrEqual(0.5);
    }
    expect(routeRepairDroneProduction(0, both).assignedTo).toBe('idle');
  });
});
