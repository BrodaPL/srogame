export const commonPl = {
  resources: {
    stored: 'Przyrost w magazynie',
    metal: 'Metal', crystal: 'Kryształ', deuterium: 'Deuter', energy: 'Energia', powers: 'Moce',
    turn: 'turę', storage: 'Magazyn', untilFull: 'Do pełnego magazynu ok. {{turns}} tur.',
    used: 'Zużycie', available: 'Produkcja', balance: 'Bilans',
    industry: 'Przemysł', shipyard: 'Stocznia', research: 'Badania', drones: 'drony',
    industryRepair: 'Naprawa infrastruktury', shipRepair: 'Naprawa statków', droneRepair: 'Naprawa dronami'
  },
  actions: {
    backToMainMenu: 'Powrot do menu glownego',
    savePreferences: 'Zapisz ustawienia',
    saving: 'Zapisywanie...',
    resetTutorials: 'Resetuj samouczki',
    resetting: 'Resetowanie...'
  },
  status: {
    confirmed: 'Potwierdzone',
    pendingConfirmation: 'Oczekuje na potwierdzenie',
    localAdmin: 'Lokalny administrator',
    regularPlayer: 'Zwykly gracz'
  }
} as const;
