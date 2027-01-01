export const commonEn = {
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
