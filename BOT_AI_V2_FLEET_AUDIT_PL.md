# Floty AI V2 po etapach I–III

**Najpierw odblokować pierwszy recykler i ograniczyć powtarzające się dostawy dronów.** Kolejny eksperyment powinien sprawdzić, czy bot potrafi w odpowiednim czasie zbudować i wysłać flotę do konkretnej misji. Zwiększenie ogólnej produkcji wojskowej może powiększyć zapasy na planetach bez poprawy skuteczności ataków.

## 1. Co zamawiają stocznie

Porównanie T1–300. Liczba jednostek bota to średnia z 30 rozgrywek poszczególnych profili na pięciu mapach. Udział kosztu liczę z sumy wartości zamówień wszystkich botów. Gracz pochodzi z Kurvix5. Obie strony wyceniam według obecnych cen jednostek.

| Grupa | Szt. na bota | Szt. gracza | Budżet botów | Budżet gracza |
|---|---:|---:|---:|---:|
| Cruiser, Battle Ship, Frigate | 210,9 | 138 | 56,5% | 18,5% |
| Repair Drone | 233,9 | 682 | 15,0% | 21,3% |
| Battle Cruiser, Destroyer, Dreadnought i większe liniowe | 12,4 | 46 | 7,9% | 14,7% |
| Transporter, Cargo Support, Mass Hauler | 39,0 | 75 | 7,9% | 6,1% |
| Colonizer | 4,4 | 5 | 4,6% | 2,5% |
| Małe bojowe, w tym Atmospheric Bomber | 57,4 | 592 | 3,2% | 16,3% |
| Lotniskowce | 4,2 | 27 | 2,0% | 6,2% |
| Spy Probe | 44,9 | 304 | 1,8% | 6,0% |
| Bombowce z własnym napędem skokowym | 1,6 | 20 | 1,2% | 7,4% |
| Recycler | 0 | 4 | 0% | 1,0% |

Gracz wydał na zamówienia statków równowartość 313 404, a przeciętny bot 153 082. Różnica wynika częściowo z większego budżetu gracza. Mimo tego bot zamawiał średnio 140 Battle Ship wobec 70 gracza. Sam ten typ pochłonął **43,3% budżetu stoczniowego botów**.

W T1–300 boty zamówiły 18 261 statków, a ukończyły 17 474. Do T320 było to odpowiednio 21 234 i 20 373. W pierwszej tabeli są zamówienia brutto, włącznie z trzema później anulowanymi partiami gracza obejmującymi łącznie 20 statków.

## 2. Co dzieje się z flotą

### Recykling nie startuje

Do T320 w 8 z 30 rozgrywek przez łącznie **766 tur bota** Warfare widział cel i zwracał `NO_RECYCLERS_AVAILABLE`. Powtarzające się zgłoszenia mogą dotyczyć tego samego pola szczątków. Nie powstał żaden recykler i nie wystartowała żadna misja Recycle.

W [Warfare](server/src/bots-v2/subsystems/warfare/bot-warfare-subsystem.ts) przy zerowym stanie powstaje tylko `createRecycleShipNeedProposal` z `demandOnly`. Zwykła lista produkcji pomija Recycler, a bezpośrednie zlecenie w gałęzi odzysku wymaga już posiadania recyklera. Supervisor może podbić ocenę istniejącej propozycji, lecz sam jej nie tworzy.

**Zmiana do przetestowania.** Gdy opłacalny cel jest znany i istnieje gotowa stocznia, zamówić jeden recykler. Uwzględnić egzemplarze w kolejce i w locie. Sprawdzić wymagania technologiczne, ryzyko, koszt paliwa i czas dotarcia. Test powinien przejść od zera sztuk przez budowę do faktycznego odzysku surowców, z przypadkiem kontrolnym zbyt małego pola.

### Drony zajmują znaczną część dostępnych flot

W T1–300 dostawy uzbrojenia zajęły **7811 z 30 666 tur aktywnych flot**, czyli 25,5%. Dla TURTLE było to 40,7%. Na 1306 startów takich misji 1295 zabierało drony. Z 1219 dostaw z Battle Ship każda wykorzystywała jeden taki okręt.

[Strategic Development](server/src/bots-v2/subsystems/strategic-development/bot-strategic-development-subsystem.ts) odpowiadał za 1242 dostawy. W 674 przypadkach wcześniejsza dostawa do tej samej planety wciąż była w drodze według ETA. W 861 przypadkach cel miał już co najmniej 10 dronów, a flota nie przewoziła dodatkowych surowców. Te zbiory się pokrywają. Dziesięć dronów to próg opisowy, a nie ustalony optymalny stan.

`resolveTargetSupportNeed` przyznaje priorytet również za sam niski mnożnik przemysłu. `buildRepairSupportRequest` żąda minimum jednej sztuki. W `createRepairArmamentRequest` zapotrzebowanie wpływa na dobór lotniskowca, lecz liczba wysyłanych dronów zależy od dostępnego zapasu i hangaru. Jednocześnie drony wspomagają budowę i produkcję, więc ograniczanie całej ich produkcji byłoby przedwczesne.

**Zmiana do przetestowania.** Od celu lokalnego odjąć sprawne drony na miejscu, zamówione i lecące. Ograniczyć ładunek do pozostałego braku. Dopuścić dodatkową dostawę po nowych uszkodzeniach. Mierzyć zaoszczędzone tury flot, tempo rozwoju kolonii oraz czas usuwania szkód.

### Małe statki docierają późno i rzadko walczą

- Mediana pierwszego zamówienia małego statku bojowego wyniosła T201 wśród 29 botów, które zamówiły taki statek do T320. Gracz zaczął w T13. Mediana czasu od zlecenia do ukończenia partii wyniosła 14 tur dla małych statków i 6 dla średnich, wliczając oczekiwanie w kolejce i turę zamówienia.
- Do T300 w zaledwie **10 z 2382 ataków** boty zabrały małe jednostki. U gracza było to 16 ze 114. Na 40 ataków przełamujących neutralną obronę małe statki leciały w 9. W 1020 lotach po łup na już otwarte cele nie leciały ani razu. Brak eskorty małych jednostek przy bezpiecznej grabieży może być racjonalny.
- W T161–300 tylko 0,2% czasu małe jednostki spędzały w aktywnych flotach. Z 1826 ataków w tym okresie zabrały je trzy. W T1–300 tylko w 44 atakach na planecie startu pozostała po wysyłkach mała jednostka mieszcząca się w wolnym hangarze. To przybliżenie uwzględnia też uszkodzone statki i nie rozstrzyga, czy byłyby użyteczne.
- W T1–300 w 2131 turach bota pojawiło się zapotrzebowanie na Atmospheric Bomber. W 1747 z nich Warfare proponował ten typ, a tylko w jednej w tej samej turze powstało zamówienie. Łącznie z innymi turami zamówiono 28 sztuk w 9 partiach, wobec 161 sztuk gracza. Porównanie dotyczy całego imperium, a nie jednej konkretnej stoczni.

Warfare po osiągnięciu ośmiu lokalnych bojowych statków skokowych mnoży oceniany czas małych jednostek przez 2,4. Supervisor daje za zapotrzebowanie mnożnik najwyżej 1,75. Dodatkowo `resolveFollowThroughShipType` wybiera wyłącznie między Battle Ship i Frigate, z rozstrzyganiem remisu po nazwie. Te reguły sprzyjają dalszemu budowaniu Battle Ship. Ich indywidualny wpływ wymaga osobnego eksperymentu.

**Zmiana do przetestowania.** Dla konkretnego przełamania lub bombardowania policzyć brakujące miejsca i skład skrzydła w porcie startu. Zamówić krótką partię we właściwym miejscu albo przemieścić istniejące jednostki. Mierzyć liczbę przełamań, koszt strat i czas do pierwszego łupu. Osobno sprawdzić, czy zamówienia znikają po otwarciu celu.

### Krążowniki, pancerniki i rozpoznanie

W T1–300 na 1279 ataków dyplomatycznych `DIRECT` aż 1097 to samotny Cruiser. AGGRESSOR na seedzie 2026052001 wysłał 119 takich ataków na jeden cel w T179–297. Część kończyła się grabieżą. Nie wszystkie można uznać za straty. W 43 przypadkach Supervisor zaakceptował dwukrotnie identyczny identyfikator ataku w jednej turze. Różne składy mogą dostać taki sam identyfikator.

W T161–300 Battle Ship spędzały 4,5% czasu w aktywnych flotach. Stacjonowanie na planecie ma wartość obronną. Przed kolejnym zamówieniem warto sprawdzać zapas ponad wymaganą obronę, realne zagrożenie i dostępne cele.

Wszystkie 1585 zarejestrowanych startów Spy botów do T300 zabierało jedną sondę. Gracz także wysyłał najczęściej jedną, w 55 z 61 lotów. W pozostałych wysłał 2, 4, 5, 10, 29 i 30. Boty rozpoczynają z sondami. W T161–300 w 3896 z 4200 tur bota po decyzjach nie było sondy na żadnej jego planecie ani nowego startu z sondą. Sondy mogły już być w drodze.

**Zmiana do przetestowania.** Rozdzielić w śladzie decyzji rozpoznanie bojowe, właściwy atak i powtórną grabież. Porównać koszt powtarzania ataków jednym krążownikiem z kosztem dodatkowych sond i zorganizowanego nalotu. Blokować powtórzenie tej samej intencji do uzyskania wyniku pierwszego lotu. Uwzględnić celowe serie rentownych nalotów.

### Transportowce i kolonizatory

W T1–300 każdy z 1020 startów `PLUNDER` miał statek transportowy. Mediana pojemności wyniosła 1850. W 966 raportach z kolejnych grabieży na tej samej neutralnej planecie łączne wykorzystanie pojemności wyniosło **39,9%**, a 126 lotów wróciło z celu z mniej niż 25% pojemności. Wszystkie 90 odnotowanych grabieży gracza dało 88,3% wykorzystania. Porównanie ma ograniczenia, bo gracz miał inne cele, a jego próbka obejmuje też pierwsze naloty. Zwykłe misje Transport botów startowały ze średnim ważonym wypełnieniem 53,3%.

Pierwsze zamówienie transportowca nastąpiło u botów w medianie w T93,5, a u gracza w T91. Dla kolonizatora było to T65,5 wobec T45. Do T320 zamówiono 143 kolonizatory i odnotowano 113 startów Colonize. Pozostałe egzemplarze mogą czekać, być utracone albo pozostawać w produkcji.

**Zmiana do przetestowania.** Dostosować pojemność do rzeczywistego łupu z ostatnich wizyt, odliczać inne floty lecące do celu i zmniejszać zamówienia po serii niedopełnionych kursów. Dla kolonizatorów osobno mierzyć czas od ukończenia statku do startu oraz brak dostępnych celów. Główną miarą powinna być wartość dostarczona po kosztach na turę zajęcia floty.

## 3. Różnice profili

Średnia liczba zamówionych jednostek do T300 na pięć map dla każdego profilu. Kolumna transportu obejmuje trzy typy frachtowców. Małe bojowe obejmują również małe bombowce.

| Profil | Sondy | Drony | Transport | Małe bojowe | Cruiser | Battle Ship | Ciężkie liniowe | Lotniskowce |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| BALANCED | 41,2 | 201,6 | 43,4 | 50,0 | 66,0 | 154,8 | 13,0 | 5,6 |
| AGGRESSOR | 36,4 | 190,2 | 27,0 | 60,4 | 63,6 | 157,8 | 11,4 | 8,2 |
| TURTLE | 48,0 | 256,0 | 38,8 | 46,0 | 60,2 | 152,0 | 18,8 | 1,2 |
| MINER | 52,4 | 256,4 | 43,6 | 31,8 | 71,4 | 190,4 | 5,4 | 0,0 |
| AVOIDER | 40,0 | 257,0 | 42,6 | 85,2 | 95,4 | 85,4 | 8,2 | 8,4 |
| BUNKERER | 51,6 | 242,0 | 38,6 | 71,2 | 58,8 | 99,6 | 17,6 | 1,6 |

MINER przeznaczył 54,3% kosztu statków na Battle Ship, a AGGRESSOR 49,2%. To dobry powód do sprawdzenia docelowej struktury floty każdego profilu. W tej próbie profile nie rotowały między miejscami startowymi.

## 4. Metoda i zakres

Stan po etapach I–III, 31 grudnia 2026. Pięć pełnych symulacji `benchmark16x16-320`, seedy 2026052001–2026052005, po sześć botów. Wszystkie ukończyły 320 tur bez błędów wykonania. Podsumowania tur dla 001 i 003 są identyczne z przebiegami kontrolnymi bez dodatkowego rejestrowania.

Kopia skryptu symulacji rejestrowała nowe wpisy kolejki po decyzjach, zejścia partii z kolejki po rozliczeniu tury i nowe identyfikatory flot. Boty w tych przebiegach nie anulują zamówień. Pomiar startów nie obejmuje zmiany misji istniejącego identyfikatora. Czas w aktywnej flocie uwzględnia loty powrotne i orbitowanie, a mianownikiem jest suma liczebności na planetach i we flotach po decyzjach w kolejnych turach. Koszt statków to metal + 1,8 × kryształ + 2,6 × deuter. Obrona i bomby są wyłączone. Tury sygnałów mogą wielokrotnie opisywać ten sam brak.

Kurvix5 to jeden starszy log z mapy 22×22 i trudności 30. Benchmark ma mapę 16×16 i trudność 25. Dla porównania używam tylko T1–300 przed cofnięciem numeracji tur w logu. Wartość łupu pochodzi z raportów przy celu, bez potwierdzenia dostawy do domu. Próbka nie przesądza o optymalnej proporcji klas.

Lokalne dane robocze znajdują się w `tmp/fleet-audit/`. Plik `produkcja.csv` zawiera 750 wierszy w podziale na typ, profil i seed, a `profile.csv` podsumowuje 30 przebiegów poszczególnych botów.
