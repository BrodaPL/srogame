export type RepairDroneProductionAssignment = 'industry' | 'shipyard' | 'split' | 'idle';

export type RepairDroneProductionRouting = {
  basePower: number;
  assignedTo: RepairDroneProductionAssignment;
  droneIndustryPower: number;
  droneShipyardPower: number;
};

export function calculateRepairDroneProductionBasePower(options: {
  repairDroneCount: number;
  industryModifier: number;
  adaptiveIndustryMultiplier: number;
  energyEfficiency: number;
  difficultyMultiplier?: number;
}): number {
  const repairDroneCount = Math.max(0, Math.floor(options.repairDroneCount));
  const difficultyMultiplier = Math.max(0, options.difficultyMultiplier ?? 1);
  const basePower = repairDroneCount
    * options.industryModifier
    * options.adaptiveIndustryMultiplier
    * options.energyEfficiency
    * difficultyMultiplier;

  if (!Number.isFinite(basePower) || basePower <= 0) {
    return 0;
  }

  return Math.max(0, Math.floor(basePower));
}

export function routeRepairDroneProduction(
  basePower: number,
  options: {
    droneIndustryPercent?: number;
    hasBuildingQueueWork: boolean;
    hasShipyardQueueWork: boolean;
  }
): RepairDroneProductionRouting {
  const normalizedBasePower = Math.max(0, Math.floor(basePower));
  if (normalizedBasePower <= 0) {
    return {
      basePower: 0,
      assignedTo: 'idle',
      droneIndustryPower: 0,
      droneShipyardPower: 0
    };
  }

  if (options.hasBuildingQueueWork && options.hasShipyardQueueWork) {
    // Split the effective whole power once, preserving the total even for odd amounts.
    const percent = options.droneIndustryPercent ?? 100;
    const share = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 100;
    const industry = Math.round(normalizedBasePower * share / 100);
    return {
      basePower: normalizedBasePower,
      assignedTo: industry === 0 ? 'shipyard' : industry === normalizedBasePower ? 'industry' : 'split',
      droneIndustryPower: industry,
      droneShipyardPower: normalizedBasePower - industry
    };
  }

  if (options.hasBuildingQueueWork) {
    return {
      basePower: normalizedBasePower,
      assignedTo: 'industry',
      droneIndustryPower: normalizedBasePower,
      droneShipyardPower: 0
    };
  }

  if (options.hasShipyardQueueWork) {
    return {
      basePower: normalizedBasePower,
      assignedTo: 'shipyard',
      droneIndustryPower: 0,
      droneShipyardPower: normalizedBasePower
    };
  }

  return {
    basePower: normalizedBasePower,
    assignedTo: 'idle',
    droneIndustryPower: 0,
    droneShipyardPower: 0
  };
}
