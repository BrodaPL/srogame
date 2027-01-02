export const commonPl = {
  gameplay: {
    favourites: 'Ulubione',
    battle: 'Ostatnia bitwa',
    close: 'Zamknij',
    turnNumber: 'Tura {{turn}}',
    noBattle: 'Brak zapisanego raportu z bitwy na tej planecie.',
    loadingBattle: 'Wczytywanie raportu…',
    battleError: 'Nie udało się wczytać raportu.',
    drones: 'Drony naprawcze',
    droneShare: 'Udział mocy dronów dla stoczni',
    droneHint: 'Gdy pracują obie kolejki, suwak dzieli moc dronów naprawczych między przemysł i stocznię. Gdy pracuje tylko jedna, dostaje całość. Ustawienie dotyczy tej planety.',
    droneError: 'Nie udało się zapisać ustawienia dronów.',
    power: 'Pobór',
    purpose: 'Rola statku',
    hull: 'Klasa kadłuba',
    all: 'Wszystkie',
    defaultSort: 'Domyślnie',
    noMatches: 'Brak wyników dla tych filtrów.',
  },
  economy: {
    preview: 'Podgląd · {{name}}',
    quantity: 'Liczba jednostek · {{name}}',
    enterAmount: 'Podaj liczbę sztuk',
    productionTime: 'Czas produkcji partii (tury)',
    depot: 'Magazyn bomb · {{current}}/{{capacity}} · w kolejce {{queued}}',
    selectLab: 'Wybierz główne laboratorium',
    noFreeLab: 'Brak wolnych laboratoriów',
    labBusy: 'Laboratorium zajęte',
    researchPreview: 'Koszt i czas badania',
    planetActions: 'Szczegóły i akcje planety',
    standard: 'Wszystkie modyfikatory wynoszą 100%.',
    onlyModifiers: 'Pokaż tylko różnice',
    allParameters: 'Pokaż wszystkie parametry',
  },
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
