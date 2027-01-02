export const commonEn = {
  gameplay: {
    favourites: 'Favourites',
    battle: 'Latest battle',
    close: 'Close',
    turnNumber: 'Turn {{turn}}',
    noBattle: 'No saved battle report for this planet.',
    loadingBattle: 'Loading report…',
    battleError: 'Could not load the report.',
    drones: 'Repair drones',
    droneShare: 'Share of drone power for the shipyard',
    droneHint: 'When both queues are active, the slider splits repair drone power between industry and the shipyard. A single active queue receives all available power. This setting applies to this planet.',
    droneError: 'Could not save the drone allocation.',
    power: 'Power',
    purpose: 'Ship role',
    hull: 'Hull class',
    all: 'All',
    defaultSort: 'Default',
    noMatches: 'No matches for these filters.',
  },
  economy: {
    preview: 'Preview · {{name}}',
    quantity: 'Quantity · {{name}}',
    enterAmount: 'Enter quantity',
    productionTime: 'Batch production time (turns)',
    depot: 'Bomb depot · {{current}}/{{capacity}} · queued {{queued}}',
    selectLab: 'Select a main lab',
    noFreeLab: 'No free labs',
    labBusy: 'Lab busy',
    researchPreview: 'Research cost and duration',
    planetActions: 'Planet details and actions',
    standard: 'All modifiers are at 100%.',
    onlyModifiers: 'Show differences only',
    allParameters: 'Show all parameters',
  },
  resources: {
    stored: 'Added to storage',
    metal: 'Metal', crystal: 'Crystal', deuterium: 'Deuterium', energy: 'Energy', powers: 'Power',
    turn: 'turn', storage: 'Storage', untilFull: 'Storage full in about {{turns}} turns.',
    used: 'Consumption', available: 'Production', balance: 'Balance',
    industry: 'Industry', shipyard: 'Shipyard', research: 'Research', drones: 'drones',
    industryRepair: 'Industry repair', shipRepair: 'Ship repair', droneRepair: 'Drone repair'
  },
  actions: {
    backToMainMenu: 'Back to main menu',
    savePreferences: 'Save preferences',
    saving: 'Saving...',
    resetTutorials: 'Reset tutorials',
    resetting: 'Resetting...'
  },
  status: {
    confirmed: 'Confirmed',
    pendingConfirmation: 'Pending confirmation',
    localAdmin: 'Local Admin',
    regularPlayer: 'Regular player'
  }
} as const;
