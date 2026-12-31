# AI V2 w srogame — diagnoza i plan eksperymentów

Stan kodu `0a81ded`, gałąź `develop`, 30 grudnia 2026 r. Analiza dotyczy gry PvE. Zmiany eksperymentalne powstały w kopiach w `tmp/ai-audit-dec/`. Kod gry i zapisy pozostały bez zmian.

## Decyzja na następną iterację

Najpierw naprawić koszt wymagań obrony, legalność misji i odczyt łupu. Następnie sprawdzić, czy bot potrafi otworzyć **drugie opłacalne źródło surowców** i zainwestować zysk. Na razie zostawić wagi profili bez zmian. Obecne ograniczenia działają jeszcze przed oceną propozycji, a sama większa liczba celów pogorszyła wyniki.

## Co robi gracz

Kurvix5 to gra 22×22, trudność botów 30, sześć botów i jeden człowiek. Porównuję uczestników tej samej gry. Użyłem 1678 rekordów JSON z T1–300 oraz autosave'u T301. Log ma 1703 wpisy, dochodzi do T304 i wraca do T301. Odciąłem obie końcówki. Zdarzenia gracza pochodzą z `FLEET_OUTCOME_ATTACK.deltas.stolenResources`, botów z zachowanych własnych raportów `Plunder Report` do T300. Wszystkie 10 celów gracza jest neutralnych według zapisu T301.

| Uczestnik | Planety | Poziomy kopalń | Poziomy badań | Pierwszy łup | Grabieże | Różne cele | Wartość łupu |
|---|---:|---:|---:|---:|---:|---:|---:|
| Gracz | 5 | 100 | 100 | 96 | 90 | 10 | 467 818 |
| BALANCED | 4 | 49 | 87 | 142 | 27 | 1 | 52 040 |
| AGGRESSOR | 4 | 35 | 78 | 214 | 11 | 1 | 19 861 |
| TURTLE | 3 | 33 | 76 | 223 | 13 | 1 | 17 162 |
| MINER | 4 | 58 | 94 | 182 | 20 | 1 | 33 834 |
| AVOIDER | 3 | 37 | 77 | 235 | 15 | 1 | 16 810 |
| BUNKERER | 3 | 38 | 80 | 209 | 19 | 1 | 25 882 |

Wartość brutto = metal + 1,8 × kryształ + 2,6 × deuter, zaokrąglona po zsumowaniu. Łup zmierzony przy celu może zginąć w drodze powrotnej. Suma poziomów kopalń obejmuje metal, kryształ i syntezatory deuteru. To przybliżenie rozwoju. Rzeczywista produkcja zależy też od parametrów planet i energii. Zapis może nie zawierać wszystkich historycznych raportów. Wersja AI z tej gry poprzedza bieżący benchmark.

- Gracz dokonał 61 z 90 grabieży poza układami swoich planet z T301. Dały 424 979 jednostek wartości, czyli 90,8% całości. Dwa cele poza układem macierzystym dały razem 267 564. Na własny układ przypadło 29 grabieży o wartości 42 839. To wskazówka do wyboru celów według zysku.
- Gracz kolonizował w T72, 91, 162 i 251. Od T261 do T301 suma poziomów kopalń wzrosła z 80 do 100. U MINER z 47 do 58, a u BALANCED z 43 do 49. Z samych zapisów nie da się ustalić, jaka część rozbudowy pochodziła z łupu.
- W starszym Kurvix3 do T170 gracz miał 10 grabieży na 3 celach o wartości 35 100. W zapisie T171 miał 34 poziomy kopalń, boty 9–20. W ich raportach nie znalazłem grabieży. To pomocnicza obserwacja z wcześniejszej wersji.

## Co potwierdzają symulacje

30 przebiegów po 320 tur. Każdy wariant używa tych samych pięciu seedów 2026052001–2026052005 scenariusza `benchmark16x16-320` z trudnością 25 i sześcioma profilami. To 30 obserwacji botów w wariancie, ale tylko pięć map. Dla bazowego seeda 2026052001 odtworzyłem identyczny `turn-summary.jsonl` jak w artefakcie z 13 czerwca, godz. 18.05.50.

| Wariant | Zaliczono | Błędy komend | Planety | Kopalnie | Badania | Grabieże neutralnych | Wartość brutto | Boty z ≥2 neutralnymi celami |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A. Bieżący kod | 4/5 | 227 | 108 | 1721 | 2521 | 969 | 1 291 530 | 0/30 |
| B. Brama i astrofizyka | 5/5 | 202 | 108 | 1720 | 2522 | 969 | 1 291 530 | 0/30 |
| C. Brama i pełna mapa technologii w obronie | 5/5 | 31 | 115 | 1828 | 2646 | 1021 | 1 334 360 | 0/30 |
| D. C oraz zewnętrzne cele z raportem | 5/5 | 31 | 115 | 1828 | 2646 | 1021 | 1 334 360 | 0/30 |
| E. C oraz odczyt obu formatów łupu | 5/5 | 38 | 115 | 1827 | 2640 | 986 | 1 326 672 | 0/30 |
| F. E oraz szerszy wybór neutralnych celów | 5/5 | 23 | 111 | 1775 | 2553 | 1090 | 1 200 512 | 19/30 |

Kolumny liczbowe sumują pięć przebiegów. Błędy obejmują również przewidziane odrzucenia. Dla łupu liczę unikatowe zdarzenia PLUNDER z `battle-summary.json` z nadawcą `N-*` i grupuję cele po współrzędnych osobno dla każdego obserwatora i seeda. Wszystkie te zdarzenia miały jednego obserwatora. W A wszystkich raportów PLUNDER było 1448. Po uwzględnieniu konfliktów z innymi profilami 22/30 botów miały tylko jeden cel, po ograniczeniu do neutralnych dokładnie 30/30. Liczba zdarzeń zależy od deduplikacji raportów w skrypcie.

**C względem A** obniżyło liczbę błędów o 86,3% i zwiększyło sumę poziomów kopalń o 6,2%. Kopalnie poprawiły się na każdej z pięciu map. **D i C** mają identyczne pliki podsumowań tur. **E względem C** obniżyło łup o 0,6%. Poprawność odczytu jest istotna dla decyzji, ale sama nie gwarantuje lepszej gry.

**F względem E** zwiększyło liczbę grabieży o 10,5%, a obniżyło ich wartość brutto o 9,5%. Spadek wystąpił na wszystkich pięciu mapach. Liczba zdarzeń BATTLE wzrosła ze 161 do 315. Nie wiadomo jeszcze, ile kosztowały utracone statki. F wykorzystuje wprost oznaczenie neutralności ze stanu serwera. To eksperyment diagnostyczny. Docelowy bot powinien wybierać cele na podstawie informacji dostępnych graczowi.

| Końcówka seeda | Błędy A → C | Łup E → F | Kopalnie E → F |
|---|---:|---:|---:|
| 001 | 98 → 3 | 271 427 → 256 082 | 351 → 320 |
| 002 | 42 → 12 | 279 250 → 249 270 | 375 → 337 |
| 003 | 69 → 5 | 277 108 → 242 368 | 366 → 372 |
| 004 | 13 → 7 | 243 545 → 205 706 | 362 → 362 |
| 005 | 5 → 4 | 255 343 → 247 087 | 373 → 384 |

## Mapa kodu i kolejność poprawek

Punktem wejścia jest `server/src/bots-v2/bot-brain-v2.ts`. W trybie LIVE każdy bot dostaje własny obraz świata. Kolejno działają Economic, Defensive, Warfare, Research, Strategic Development, Strategic Military, Strategic Diplomatic, Weight Manager i Critical. Supervisor wybiera działania, a Executor wywołuje wspólne komendy gry. Pamięć V2 przechodzi między turami. Strategiczne decyzje warto diagnozować w całym łańcuchu od dostępnego celu przez propozycję do wyniku misji. Dokumenty `NEW_BOT_AI_DESIGN.md` i `BOT_AI_V2_PHASE0_SPEC.md` opisują także plany i wcześniejsze etapy wdrożenia.

### 1. Naprawić wykonalność decyzji

- **Defensive** — `subsystems/defensive/bot-defensive-subsystem.ts`, funkcje `createSimulationState` i `getTechnologyLevel`. W obu brakuje sześciu technologii, m.in. szpiegostwa i astrofizyki. Bunkier wymaga szpiegostwa, a ono astrofizyki. Moduł przyjmował zerowe poziomy i mógł wyceniać pierwszy poziom, gdy komenda kupowała kolejny. W A na seedzie 001 aż 90 z 98 błędów to odrzucone badania astrofizyki dla obrony. B przeniosło problem na dalsze wymaganie. C uzupełniło oba odczyty o wszystkie brakujące technologie. Docelowo użyć jednej pełnej mapy poziomów z obrazu świata. Testować koszt i numer kolejnego poziomu względem rzeczywistej komendy oraz brak zbędnych badań dla już spełnionych wymagań.
- **Strategic Diplomatic** — `createArmamentDeliveryRequestForTarget` ustawia bramę dla dostawy uzbrojenia na własną planetę. Na seedzie 003 AVOIDER otrzymał 25 kolejnych odrzuceń w T296–320 na tej samej trasie. B–F wyłączają tu bramę przed obliczeniem czasu lotu. W grze wykorzystać istniejące `isJumpGateMissionAllowed` z `server/src/game-commands/command-helpers.ts`. Test z dwiema działającymi bramami musi przejść przez wykonawcę zwykłym lotem z poprawnym ETA i paliwem. Osobno sprawdzić dozwolony transport przez bramę.

### 2. Uzgodnić pamięć bota z przebiegiem gry

- **Łup** — w `snapshot/build-bot-world-snapshot.ts` funkcje `resolveLatestPlunderObservation` oraz `resolveResourceValueFromLine` oczekują formatu `Metal 17, Crystal 17, Deuterium 16`. Wszystkie 1448 bazowych raportów PLUNDER zawierały format `17 metal, 17 crystal, 16 deuterium` z odpowiednimi liczbami. Tytuł i tura są czytelne, ilości wpadają w ścieżkę zerową. Bot błędnie aktualizuje zapasy celu i preferowaną ładowność. E obsługuje oba formaty. Docelowo zapisać liczby przy wyniku misji i używać parsera tylko dla starszych danych. Testować stary tekst, bieżący zakodowany raport wygenerowany w grze, prawdziwe zero i nieznany format. Kolejny odczyt tego samego raportu nie może drugi raz odjąć łupu.
- **Zwiad** — w `subsystems/strategic-military/bot-strategic-military-subsystem.ts` linie 200–216 zapisują `SPY_SENT` przed ograniczeniem liczby propozycji i decyzją Supervisora. Na seedzie 001 z sześciu propozycji SPY tego modułu wykonano cztery. BALANCED w T61 wysłał inną sondę do celu kolonizacyjnego, a dla niewykonanego zwiadu wojskowego następną akcją był atak rozpoznawczy w T92. TURTLE miał podobną sekwencję T197–198. Zapisywać wysyłkę dopiero po sukcesie komendy z identyfikatorem floty. Testować odrzucenie, oczekiwanie, błąd komendy, lot w toku, powrót ze słabym raportem i stratę sondy. Tylko faktyczne zdarzenia powinny zmieniać stan rozpoznania.

### 3. Uruchomić kontrolowany eksperyment z drugim celem

W `resolveNeutralFarmTargets`, `countActionableFarms` i `countOpenedActionableFarms` obowiązuje `inOwnedSystem`. D dopuściło również `hasEspionageReport`. Zwiad kolonizacyjny w `resolveIntelCandidates` pomija zajęte planety, więc nie zapewnia rozpoznania neutralnych graczy. F zdjęło filtr w trzech miejscach, pozostawiając istniejący wybór pięciu najbliższych kandydatów na planetę. Nie wdrażać F w tej postaci.

1. Po otwarciu pierwszego celu pozwolić na jeden dodatkowy zwiad, gdy nie opóźnia kolonizacji ani powrotu rentownej floty. Wybierać wyłącznie widoczne układy. Nie odczytywać ukrytych zapasów ani składu obrony.
2. Na podstawie raportów porównać powtórny nalot, otwarcie drugiego celu i odczekanie. Liczyć wartość łupu ograniczoną ładownością, odjąć paliwo i przewidywane straty, podzielić przez tury zajęcia slotu do powrotu. Dla nowego celu uwzględnić koszt pierwszego przełamania w kilku kolejnych nalotach. Obecna punktacja w `createPlunderMissionRequest` odejmuje 6 za turę lotu, sprawdza dostępność paliwa i dodaje premię za powtarzanie. Wyliczony `estimatedNextGoodAttackTurn` nie ogranicza wysyłki.
3. Testy scenariuszowe powinny wymuszać różne decyzje. Bliski pusty cel powinien poczekać, odległy bogaty i słabo broniony wygrać po rozpoznaniu, a kosztowna silna obrona zablokować wyprawę. Obcy strażnik, niepełne dane o obrońcach i wyczerpany limit flot muszą nadal blokować bezpośrednią grabież.

## Jak ocenić następną wersję

1. **Ustabilizować testy.** Dwa uruchomienia Vitest na bieżącym kodzie dały 234/238 i 233/238. Dwa testy `bot-execution-adapters.spec.ts` oczekują z=3 zamiast 2. Dwa testy LIVE w `bot-v2-shadow-runner.spec.ts` używają tablic od indeksu 1. Najpierw odtworzyć rzeczywisty kontrakt `order - 1` w danych testowych i sprawdzić, czy komenda trafiła na właściwą planetę. Dodatkowo raz zawiódł test `breakNeedFarmCount` w `bot-weight-manager-subsystem.spec.ts:318`. Ustalić losowość danych i powtórzyć test z kontrolowanym raportem. Przyczyna tej zmienności pozostaje otwarta.
2. **Mierzyć wynik misji.** Łączyć po identyfikatorze floty wysyłkę, bitwę, łup i faktyczny powrót. Główna miara to wartość dostarczonych zasobów po odjęciu paliwa i strat na turę zajęcia slotu. Obok niej raportować całkowity zysk, datę pierwszego i drugiego rentownego celu, produkcję netto oraz kolonizacje w T80, T170 i T320. Porównywać wydatki gracza z wykonanymi kosztami `executionOutcomes.spent`, po przypisaniu ich do tych samych kategorii. Starszy raport porównawczy dla kompaktowych danych botów używał liczby akcji.
3. **Sprawdzić koncentrację surowców osobno.** W A seed 002 pokazał 8 sygnałów, 2 wykonane transporty, 2 wygasłe rezerwacje i 0 wybranych celów. Runner oczekuje `resourceConcentrationTargetActive`, którego Strategic Development nie wystawia w podsumowaniu. Licznik rozpoczętych inwestycji opiera się na akceptacji. Dodać scenariusz z niedoborem na planecie docelowej i dwiema planetami z nadwyżką. Potwierdzić dostawę, rezerwację, wykonanie właściwej inwestycji oraz brak podwójnego wydania. Wariant kontrolny powinien zwolnić rezerwację po anulowaniu.
4. **Próg proponowany do decyzji o wdrożeniu.** Porównać nową politykę z E na co najmniej 20 nowych, sparowanych seedach z rotacją profili między pozycjami. Raportować medianę różnic i dolny kwartyl. Oczekiwać dodatniej mediany zmiany zysku netto na slot i zysku całkowitego, bez spadku mediany produkcji w T320 i bez nieoczekiwanych błędów. Oddzielnie uruchomić scenariusz bez neutralnych i kontrolowaną wojnę. W bazowych pięciu grach nie było ani jednego raportu BOMBARDMENT. Na tej próbie trudno ocenić późną fazę wojny.

## Odtwarzanie lokalne

Z katalogu projektu w PowerShell można uruchomić bazę i testy. Skrypt agregujący korzysta z lokalnych artefaktów audytu.

```powershell
& .\server\node_modules\.bin\tsx.cmd scripts/run-bot-v2-simulation.ts --scenario=benchmark16x16-320 --seed=2026052001 --log-mode=full
& .\node_modules\.bin\vitest.cmd run server/src/bots-v2
node tmp/ai-audit-dec/aggregate.cjs
```

W `tmp/ai-audit-dec/` wyniki A leżą w katalogach nazwanych seedami. Pary katalogów z kopią kodu i wynikami to B `experiment → ab`, C `complete → c`, D `known → d`, E `parsed → results-parsed`, F `expanded → results-expanded`. W każdym wariancie można uruchomić kopię `scripts/run-bot-v2-simulation.ts` z odpowiedniej ścieżki. Dane rzeczywiste pochodzą z `server/server/data/player-action-logs/` i `server/data/saves/`. Pliki tymczasowe i prywatne logi pozostają lokalne.
