export const imperiumPl = {
  loading: {
    title: 'Wczytywanie imperium',
    body: 'Planety i statystyki imperium są agregowane.'
  },
  unavailable: {
    title: 'Imperium niedostępne'
  },
  summary: {
    viewName: 'Podsumowanie imperium: {{playerName}}',
    title: 'Suma imperium',
    subtitle: 'Najważniejsze liczby dla planet, statków i aktywnych kolejek.',
    ownedPlanets: 'Posiadane planety',
    totalShips: 'Łącznie statków',
    buildingQueuesActive: 'Aktywne kolejki budynków',
    shipyardQueuesActive: 'Aktywne kolejki stoczni',
    researchRolesActive: 'Aktywne role badawcze'
  },
  attention: {
    title: 'Wymaga uwagi',
    subtitle: 'Planety bez pracy, z brakiem energii albo obniżoną mocą.',
    none: 'Brak ostrzeżeń w tej chwili.',
    labels: {
      energyDeficit: 'Brak energii',
      energyReduction: 'Obniżenie energii',
      idleBuildingQueue: 'Pusta kolejka budynków',
      idleShipyardQueue: 'Pusta kolejka stoczni',
      idleResearchRole: 'Wolne laboratorium',
      limitedIndustryPower: 'Obniżona moc przemysłu',
      limitedShipyardPower: 'Obniżona moc stoczni',
      limitedResearchPower: 'Obniżona moc badań',
      damagedShipsPresent: 'Uszkodzone statki',
      damagedShipsNoRepair: 'Uszkodzone statki bez naprawy',
      damagedBuildingsPresent: 'Uszkodzone budynki',
      damagedBuildingsNoRepair: 'Uszkodzone budynki bez naprawy',
      damagedDefencesPresent: 'Uszkodzona obrona',
      damagedDefencesNoRepair: 'Uszkodzona obrona bez naprawy',
      damagedGroundNoRepair: 'Uszkodzone struktury bez naprawy'
    },
    descriptions: {
      energyDeficit: 'Zużycie energii przekracza dostępną produkcję.',
      energyReduction: 'Co najmniej jeden budynek działa poniżej maksymalnego poboru mocy.',
      idleBuildingQueue: 'Brak aktualnie zaplanowanej budowy.',
      idleShipyardQueue: 'Brak statków w kolejce produkcji.',
      idleResearchRole: 'Planeta nie prowadzi badań ani nie pomaga innemu laboratorium.',
      limitedIndustryPower: 'Alokacja mocy Robotyki lub Nanitów jest poniżej wybranego maksimum.',
      limitedShipyardPower: 'Alokacja mocy Stoczni lub Nanitów jest poniżej wybranego maksimum.',
      limitedResearchPower: 'Alokacja mocy Laboratorium badawczego jest poniżej wybranego maksimum.',
      damagedShipsPresent: 'Stacjonujące albo bezczynne floty orbitalne nad tymi planetami mają uszkodzenia kadłuba.',
      damagedShipsNoRepair: 'Są uszkodzone statki, ale ta lokalizacja nie ma obecnie zdolności naprawy.',
      damagedBuildingsPresent: 'Infrastruktura planety jest uszkodzona i działa poniżej pełnej wydajności.',
      damagedDefencesPresent: 'Obrona planetarna przetrwała walkę, ale nadal wymaga napraw.',
      damagedGroundNoRepair: 'Budynki albo obrona są uszkodzone, ale lokalizacja nie ma skutecznej naprawy przemysłowej ani dronów.'
    }
  },
  planets: {
    title: 'Posiadane planety',
    subtitle: 'Kompaktowe karty planet z kolejkami i lokalną produkcja.',
    sort: 'Sortuj',
    filter: 'Filtr',
    noMatches: 'Żadna planeta nie pasuje do aktualnego filtra.',
    sortOptions: {
      coordinates: 'Współrzędne',
      name: 'Nazwa',
      metalIncome: 'Przychód metalu',
      totalIncome: 'Łączny przychód',
      industryPower: 'Moc przemysłu'
    },
    filterOptions: {
      all: 'Wszystkie planety',
      attention: 'Wymaga uwagi',
      activeQueues: 'Aktywne kolejki',
      idleQueues: 'Puste kolejki'
    },
    stats: {
      metal: 'M',
      crystal: 'K',
      deuterium: 'D',
      energy: 'E',
      industry: 'P',
      drone: 'D',
      shipyard: 'S',
      research: 'B',
      shipRepair: 'Nap. statków',
      industryRepair: 'Nap. przem.',
      droneRepair: 'Nap. dronów'
    },
    queues: {
      researching: '{{name}} L{{level}}',
      helping: 'Wsparcie · {{name}}',
      buildings: 'Budynki',
      shipyard: 'Stocznia',
      research: 'Badania',
      idle: 'Wolne'
    },
    actions: {
      title: 'Akcja planety',
      abandon: 'Porzuć planetę',
      abandoning: 'Porzucanie...',
      keep: 'Zachowaj planetę',
      confirm: 'Potwierdź: utrać planetę, anuluj kolejki, zostaw zasoby'
    },
    abandon: {
      tooltip: 'Zmień tę planetę w pasywny neutralny świat.',
      blocked: 'Nie można porzucić ostatniej posiadanej planety.',
      hint: 'Kolejki i badania zostaną anulowane. Zasoby, statki i obrona pozostaną na miejscu.',
      confirmBody: 'Ta planeta opuści twoje imperium, dostanie nowego neutralnego właściciela i stanie się wobec ciebie PASYWNA.',
      confirmIntel: 'Aktywne floty pozostaną przy obecnych właścicielach. Zachowasz dane wywiadowcze i mozesz później skolonizować ten świat Kolonizatorem.'
    }
  },
  fleetTotals: {
    title: 'Suma flot',
    subtitle: 'Łączna liczba posiadanych statków według typu na wszystkich planetach.'
  },
  buildingStats: {
    title: 'Statystyki budynków',
    subtitle: 'Średnie, minimalne i maksymalne poziomy wszystkich typow budynków, włącznie z zerami.',
    building: 'Budynek',
    average: 'Średnio',
    min: 'Min',
    max: 'Maks'
  },
  errors: {
    noSession: 'Nie znaleziono sesji gracza.',
    load: 'Nie udało się wczytać posiadanych planet.',
    abandon: 'Nie udało się porzucić planety.'
  },
  energyTooltip: 'Srednia kara energii: {{penalty}}%.'
} as const;
