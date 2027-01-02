# UI 1.5 — audyt i plan zmian

**1 stycznia 2027 r. · Etap 2 · Gospodarka i kolonie gotowe do oceny**

Po wejściu do znanego widoku gracz ma od razu widzieć, na której planecie działa, co może zrobić i jak sprawdzić konsekwencje rozkazu. Pierwszą próbą jest rozbudowa kopalni w Budynkach.

### Wynik etapu 2

- Produkcja i Obrona korzystają z wyboru planety znanego z Budynków. Wpisanie liczby sztuk aktualizuje koszt partii i dostępność rozkazu. Podgląd uwzględnia m.in. wymagania, miejsce w magazynie bomb i czas samej produkcji przy obecnej mocy. Rozkazy oczekujące wcześniej w kolejce mają osobne ETA.
- W Badaniach zasoby pochodzą z planety głównego laboratorium. ETA zależy od mocy wybranych laboratoriów i postępu. Przy braku wyboru gra nie zakłada zerowych zasobów. Pomocników można zmieniać również w trakcie badania.
- Planeta pokazuje domyślnie modyfikatory różne od wyświetlanego 100%. Pełny zestaw można rozwinąć. Ostrzeżenia prowadzą do odpowiednich zakładek lub do Badań. Wspólne podglądy obejmują budowle, statki i obronę. Dla handlu i zarządzania kolejkami są osobne przyciski informacji.
- Imperium grupuje ostrzeżenia według kolonii. Pilne problemy i wolne kolejki mają różne oznaczenia. Karta prowadzi bezpośrednio do kolejek. Szczegóły, akcje i potwierdzenie porzucenia planety znajdują się w rozwijanej sekcji.
- Przy 1366 px odległość filtrów planet od góry w Imperium zmalała z 803 do 499 px, a pierwszego wiersza w Produkcji z 556 do 421 px. Sprawdzono szerokości 360–1920 px, PL i EN oraz emulację dotyku 390 × 844. Szerokie tabele kolejek na Planecie przewijają się lokalnie. Brakuje próby na fizycznym telefonie.
- Porównanie lokalne w `tmp/ui15-2/porownanie.html` zawiera 45 zrzutów pięciu widoków oraz przykłady z czterema planetami, pomocnikami i dotykiem. Po ocenie tego etapu kolejnym obszarem jest flota.

### Wynik pierwszej iteracji

- Wdrożono wspólne menu, pięć kafelków zasobów, osobne ⓘ i reorganizację Budynków z wyborem planety zależnym od szerokości panelu. Obliczenia podglądu nie zmieniają mechaniki. Czas zebrania zakłada stałe wydobycie bez dostaw i wydatków. Czas samej budowy pomija oczekiwanie za wcześniejszymi pozycjami.
- W Chrome przy szerokości 1366 px panel zasobów w Budynkach zmalał ze 180 do 123 px. Przed zmianą wiersz zachodził na panel planet o 85 px. Po zmianie oba panele rozdziela 12 px. Zachowano rezerwę po prawej. Zrzuty przedstawiają różne losowe planety przy tych samych ustawieniach startowych.
- Wydobycie kryształu na starcie po uwzględnieniu energii wynosiło 6,5. Serwer przyznaje 6 całych jednostek. Pasek pokazuje przyrost, który zmieści się w magazynie, a ⓘ również produkcję. W Imperium przyrost sumowany jest po ograniczeniu go osobno na każdej planecie.
- Sprawdzono szerokości od 360 do 1920 px, PL i EN, klawiaturę, emulowany dotyk 390 × 844, grę z czterema planetami, dwuklik, odmowę serwera, ponowienie, pełną kolejkę i anulowanie. Próba dotykowa odbyła się w Chrome na komputerze. Pozostaje weryfikacja na fizycznym telefonie w obu trybach przeglądarki.
- Lokalny zestaw porównawczy jest w `tmp/ui15/porownanie.html`. Materiały w `tmp/` nie są częścią repozytorium.

## 1. Uzgodniony zakres

| Obszar | Decyzja dla 1.5 |
|---|---|
| Wygląd | Zachowujemy górną nawigację, charakter widoków i ilustracje. Ujednolicamy typografię, odstępy, przyciski i kolory. Dodajemy subtelne gradienty, światło i krótkie animacje sci-fi. |
| Układ | Dopuszczamy większą reorganizację wewnątrz problematycznych ekranów, zwłaszcza Badań i Planera misji. Zachowujemy dotychczasowe drogi do funkcji i rezerwę po prawej. |
| Zasoby | Pięć niższych kafelków w obecnej kolejności. Trzy paski zapełnienia magazynów. |
| Podgląd decyzji | Efekt, braki, przewidywany czas i saldo po zakupie w podpowiedzi lub istniejącym oknie szczegółów. Obok akcji mały niezależny przycisk ⓘ z tą samą treścią, również dla telefonu. |
| Urządzenia | Pierwszeństwo mają komputer i laptop. Na telefonie sprawdzamy pionowy widok standardowy i tryb strony komputerowej. Priorytetem są podpowiedzi oraz zachowanie używalności. |
| Sposób pracy | Jeden plan dla wszystkich ekranów. Poniższe projekty szczegółowe i wartości liczbowe są rekomendacjami do sprawdzenia podczas prac. Odwracalne decyzje można ocenić razem na porównaniach przed i po. |

W 1.5 utrzymujemy jeden obecny projekt, te same trasy, uprawnienia, zapis i reguły gry. Zachowujemy istniejące samouczki. Osobny projekt Angular, nowa nawigacja, pełny interfejs mobilny, dźwięk i asystent głosowy mają [osobną notatkę dla UI 2.0](UI_2_0_NOTATKI_PL.md).

## 2. Podstawa audytu i najpilniejsze miejsca

Przegląd obejmuje 27 ekranów z [app.routes.ts](src/app/app.routes.ts), wspólną powłokę `/game`, szablony Angular, style i logikę wybranych kontrolek. Lokalny materiał porównawczy to 26 zapisanych polskich zrzutów 1440 × 1000 z 13 czerwca 2026 r. w `tmp/localization-browser-audit/pl-*.png`. Pliki tymczasowe mogą być dostępne tylko lokalnie. Bot Debug oceniono z kodu. Wynik 53 kontroli z wcześniejszego audytu językowego nie mierzy jakości układu.

Poniższe obserwacje opisują stan sprzed zmian. Pierwotny audyt z 31 grudnia opierał się głównie na zrzutach z początku gry i analizie kodu. Wyniki późniejszych prób w przeglądarce podano powyżej.

| Dowód | Wpływ na grę | Pierwsza zmiana |
|---|---|---|
| `pl-buildings`, `pl-production`, `pl-defence` — lista planet zasłania fragmenty kart i kontrolek. | Gracz może stracić dostęp do wyboru kategorii lub akcji. | Przełączać układ według dostępnej szerokości panelu. |
| `pl-researches` — poziom i czas badania układają się po jednej literze. | Trudno porównać technologie. | Połączyć nazwę, poziom i czas w jedną grupę. Przenieść wybór laboratoriów do osobnego wiersza, gdy brakuje miejsca. |
| `pl-buildings` — przy koszcie 1 920 i stanie 900 metalu widnieją zielone „Gotowe” i nieaktywne „Buduj”. | Gracz musi sam ustalić powód blokady i policzyć różnicę. | Rozróżnić spełnione wymagania od dostępności akcji. Pod ⓘ pokazać „Brakuje 1 020 metalu”. |
| `researchButtonTitle()` oraz `canStartResearch()` w Badaniach | Po wyborze laboratorium kilka różnych blokad może nadal prowadzić do wskazówki o jego wyborze. | Uzyskać treść podpowiedzi i dostępność z tego samego sprawdzenia. |
| `pl-imperium` — karta pierwszej planety zaczyna się przy dolnej krawędzi obrazu. | Nawet przy jednej planecie trzeba przewijać do szczegółów. | Obniżyć zasoby, spłaszczyć statystyki i zgrupować ostrzeżenia. |
| `pl-mission-planner` — 11 opisów zajmuje ok. 400 px przed formularzem. | Trudno zobaczyć źródło, cel i skład w jednym miejscu. | Pozostawić wszystkie nazwy dostępne od razu, opisać wybraną misję. |

**Skąd kolizje szerokości.** [styles.css](src/styles.css) rezerwuje po prawej `clamp(220px, 24vw, 520px)`, do 1100 px rezerwa znika. Galaktyka używa jej na podgląd układu. Przy 1440 px na główną część zostaje około 1070 px. Odjęcie panelu planet 320 px i odstępu daje około 735 px. Wiersz Budynków wymaga już 606 px przed przyciskiem, odstępami i marginesami, a Produkcji 656 px. Próg 1280 px dla całego okna pomija tę różnicę. W Badaniach pięć kolumn konkuruje z ilustracją 256 px, a kolumna opisu może się skurczyć do zera.

**Proponowana reguła.** Najpierw dopasować wnętrze wiersza do szerokości jego kontenera. Gdy wciąż brakuje miejsca, umieścić zwinięty wybór planety nad listą z widoczną nazwą i współrzędnymi. Zachować listę boczną, gdy obie części się mieszczą. Sprawdzić również szerokości tuż powyżej 1100 px. Nie usuwać globalnego marginesu i nie maskować problemu przycięciem zawartości.

## 3. Wspólne zasady projektowe

### Wygląd i czytelność

- Zachować bazę `#0f1319`, panele `#151b23`, bursztyn `#f6b44c` dla wyboru i głównej akcji, turkus dla informacji. Kolory relacji dyplomatycznych zachować. Na karcie planety rozdzielić oznaczenie właściciela, relację i aktualny wybór przez pasek, podpis i obrys.
- Używać obecnych Space Grotesk i JetBrains Mono. Proponowany punkt startu to 14–16 px dla treści, 12–13 px dla pomocniczych etykiet, 18–22 px dla tytułów sekcji. Liczby wyrównać w kolumnach. Koszty i salda pokazywać z pełną dokładnością potrzebną do decyzji.
- Oprzeć odstępy na 4, 8, 12 i 16 px. Ograniczyć zagnieżdżanie ramek. Rozróżnić przyciski główne, pomocnicze, niebezpieczne, zablokowane oraz oczekujące na serwer. Zachować czytelne wymagania również przy zablokowanej akcji.
- Delikatny gradient na powierzchniach, wąska poświata aktywnej sekcji, krótkie przejścia 120–180 ms i jednorazowe wyróżnienie zmiany stanu. Bez zmiany rozmiaru przy najechaniu, blokowania kliknięć i ciągłego pulsowania. Przy ograniczonym ruchu zostawić statyczne wyróżnienie.
- Utrzymać widoczny fokus, opis tekstowy obok koloru i oba języki interfejsu. Usunąć opisy budowy UI typu „Zwarte wiersze…” po zachowaniu informacji potrzebnych do gry. W poprawianych fragmentach uporządkować polskie znaki i lokalizację etykiet. Zachować odrębne nazewnictwo domenowe i angielski Bot Debug.

### Pięć kafelków zasobów

Wspólny [komponent zasobów](src/app/game/ui/resources/resources.component.html) obsługuje Imperium, Planetę, Budynki i Produkcję, w tym Obronę. Proponowany cel przy 1440 px to około 110–135 px wysokości całego panelu przy typowych danych. Przy długich liczbach i powiększeniu ważniejsza jest czytelność.

| Kafelek | Widoczne od razu | Podgląd ⓘ |
|---|---|---|
| Metal, kryształ, deuter | Ikona, nazwa, stan, przyrost netto na turę, pasek i procent | Stan i pojemność, tempo oraz orientacyjny czas do limitu, gdy dane na to pozwalają |
| Energia | Podpisane zużycie i dostępna energia, znak bilansu | Istniejące objaśnienie ograniczeń i konsekwencji |
| Moce | Przemysł, stocznia, badania z oznaczeniem ograniczeń | Składowe, wkład dronów i dostępne wartości napraw |

Podpisać zakres „Całe imperium” albo nazwą planety i współrzędnymi. Zachować obecne progi magazynu do 75%, powyżej 75% do 100% oraz powyżej 100%. Przy 112% pasek kończy się na krawędzi, a wartość 112% pozostaje widoczna. Brak danych nie oznacza zera. Dokładnej pojemności nie odtwarzać z zaokrąglonego procentu. Sprawdzić rozbieżność +6 kryształu w Imperium i +6,5 na jedynej planecie widoczną na zrzutach. Zweryfikować źródło i format przed ewentualną korektą.

### Podpowiedź dostępna bez myszy

W 22 szablonach HTML występuje 71 powiązań `[appTooltip]`, w tym powtórzenia i szablony niewykorzystywane przez bieżące trasy. [Dyrektywa](src/app/shared/tooltip/tooltip.directive.ts) reaguje już na najechanie, fokus i kliknięcie. Kliknięcie może równocześnie wywołać rozkaz, a wyłączony przycisk może nie przyjąć zdarzenia. [Serwis](src/app/shared/tooltip/tooltip.service.ts) wyświetla jeden tekstowy dymek, ukrywa go m.in. przy przewijaniu i zmianie trasy. Styl dymka wyłącza interakcję wskaźnikiem.

| Rodzaj informacji | Zachowanie w 1.5 |
|---|---|
| Wydatek, anulowanie, porzucenie planety, handel, wysłanie szpiegów, Auto | Osobny przycisk ⓘ obok akcji, aktywny także przy jej blokadzie. Bez zagnieżdżania przycisków, wywołania akcji rodzica, wysyłania formularza lub zmiany zaznaczenia. |
| Koszt, wymagania i efekt tej samej inwestycji | Jeden podgląd przy wierszu, kilka krótkich linii. Zachować istniejące okno pełnych szczegółów. |
| Zasoby, moce, etykiety planety, status floty i wzory lotu | Przycisk dla grupy lub jednoznacznie oznaczona dotykalna etykieta z ⓘ. Dłuższy wykaz otworzyć w przewijalnym podglądzie. |
| Mapa i przeloty | Jedno ⓘ dla wybranego pola w podglądzie układu. Zapewnić dostęp do danych o wskazanej flocie. Unikać dodawania ikony do każdej komórki siatki. |
| Ustawienia, konfiguracja gry i lobby | Podgląd przy etykiecie dostępny bez przełączania opcji. Zgrupować powtórzenia tej samej treści przy polu i podpisie. |
| Wskazówki powtarzające widoczną czynność, np. powiększenie grafiki | Dostępna nazwa akcji i dotychczasowa obsługa. Osobne ⓘ tylko gdy podpowiedź wnosi dodatkowe informacje. |

**Zachowanie przycisku.** Mały znak, pole dotyku proponowane 36–40 px i dostępna nazwa, np. „Podgląd rozbudowy kopalni metalu”. Mysz zachowuje szybki podgląd. Pierwsze dotknięcie lub Enter/Spacja otwiera tę samą treść. Obsłużyć sekwencję fokus–klik tak, aby dymek nie zamykał się od razu. Drugie dotknięcie, klik poza lub Escape zamyka podgląd. Otwarty jest jeden podgląd. Po zmianie planety, tury lub widoku zamknąć nieaktualny podgląd. Nie mieszać ⓘ z przyciskiem samouczka „?”.

Krótki dymek powiązać z kontrolką przez dostępny opis. Długie listy i treść interaktywną pokazać w panelu z przewijaniem, zamknięciem i powrotem fokusu. Sprawdzić krawędzie ekranu, powiększenie, przewijanie wnętrza i wyświetlanie nad oknem dialogowym. Na każdym urządzeniu podgląd ma działać bez wysyłania komendy do serwera.

### Treść podglądu inwestycji

Przykład na podstawie kwot ze zrzutu Budynków, przy niezmienionym przyroście +14 metalu na turę.

> **Metal Mine · poziom 5 → 6**
>
> Koszt 1 920 metalu i 320 kryształu.
>
> Brakuje 1 020 metalu. Przy obecnym wydobyciu potrzeba około 73 tur.
>
> Pozostałe wymagania spełnione.

1. Sprawdzać tę samą planetę, docelowy poziom i liczbę sztuk co przy wydaniu komendy. W badaniach liczy się główne laboratorium. Pokazać właściwe blokady, np. brak laboratorium, zajęta kolejka, duplikat, wymagania, zasoby lub trwające wysyłanie rozkazu. Zostawić serwerowi ostateczną walidację.
2. Dla każdego niedoboru podzielić brak przez bieżący przyrost netto i zaokrąglić w górę. Dla kilku surowców wziąć najdłuższy czas. Liczyć z danych modelu przed formatowaniem. Uwzględnić ujemny bilans pozostałych zasobów i ograniczenia magazynowania. Jeśli przy bieżących warunkach nie da się zgromadzić kosztu, wyjaśnić przeszkodę. Przy braku wiarygodnych danych pominąć termin.
3. Rozróżnić czas gromadzenia surowców i czas realizacji. Szacunek zakłada stały przyrost, brak wydatków i dostaw. Przy dostępnej inwestycji pokazać saldo po opłaceniu. Przy braku zasobów pokazać niedobór zamiast fikcyjnego zakupu.
4. Pokazać mierzalne efekty następnego poziomu, np. zmianę wydobycia i energii przy tych samych ustawieniach pracy, o ile istniejące reguły pozwalają je policzyć. Rozróżnić efekt nominalny od rzeczywistego. Przy efekcie warunkowym użyć opisu z gry. Nie zmieniać stanu planety podczas obliczeń.
5. Użyć wspólnej treści dla myszy, ⓘ i szczegółów oraz tych samych obliczeń w Planecie i wyspecjalizowanych widokach. Odświeżać po zmianie ilości, laboratorium, planety i tury. Kosztowną symulację efektu wykonywać dopiero dla oglądanej pozycji.

## 4. Przegląd ekranów i kryteria odbioru

P1 oznacza przeszkodę w wykonaniu lub zrozumieniu częstej akcji, P2 usprawnienie pracy w turze, P3 dopracowanie pozostałych ekranów. „Kontrola” oznacza ochronę obecnego działania. Kolumna odbioru opisuje przyszły test.

### Rozgrywka

| Trasa | Priorytet i obserwacja | Proponowana zmiana i próba odbioru |
|---|---|---|
| `/game` | P1. Górne menu zawija pomoc i koniec tury. W multiplayerze dochodzą Auto, czas i blokady. | Zachować kolejność linków. W razie potrzeby wydzielić przewidywalny drugi wiersz dla sterowania turą. Sprawdzić licznik, pocztę blokującą ruch, pozostałych graczy, powrót z Auto i tury zaplanowane. Zachować przekierowanie do Galaktyki. |
| `/game/buildings` | P1. Kolizja paneli i sprzeczne „Gotowe”. | Wiersz z mniejszą ilustracją, nazwą, poziomem, kosztami, statusem i osobnymi ⓘ oraz „Buduj”. Przy zwężeniu przenieść koszty do drugiego wiersza. Sprawdzić brak środków, duplikat, pełną kolejkę, zmianę kolejności i anulowanie. |
| `/game/production` | P1. Panel planet, mocno wyszarzone całe wiersze, koszty zależne od ilości. | Wyrównać koszt jednej sztuki i całej partii, ilość i akcję. Przyciemnić tylko niedostępną akcję. Zmiana liczby sztuk aktualizuje saldo, podgląd i blokadę. Sprawdzić obie zakładki. |
| `/game/defence` | P1. Osobne wejście otwiera tę samą Produkcję w wymuszonym trybie obrony. | Użyć tych samych poprawek. Porównać koszt, kolejkę i wymagania z zakładką obrony. Tylko jedno górne menu. |
| `/game/researches` | P1. Ściśnięte kolumny, duża ilustracja, mylący powód blokady. | Miniatura z powiększeniem, nazwa, poziom, czas, wymagania i koszt w nagłówku karty. Poniżej laboratorium, pomocnicy i start. Sprawdzić brak wyboru, zajętość, brak surowców, aktywne badanie i zmianę pomocników w toku. |
| `/game/mission-planner` | P1. Długa lista opisów, cel i pochodzenie po przeciwnych stronach szczegółów. | Płaski wybór 11 typów, jeden opis, wspólny wiersz „Skąd → Dokąd”. Poniżej skład, ładunek i właściwe opcje. Przy starcie widoczne paliwo, ETA, sloty, blokady i ostrzeżenia. Sprawdzić misję z mapy, zmianę typu, bombardowanie, bramę, start z orbity i wydzielenie części floty. |
| `/game/imperium` | P2. Jedna planeta pojawia się w wielu kartach uwagi, a liczba ostrzeżeń wpływa na kolor. | Skrócić statystyki. Rozdzielić niedobór energii od wolnej kolejki. Zgrupować komunikaty według planety z przejściem do właściwego miejsca. Zachować sortowanie i filtry. Przy 1440 × 1000 i jednej planecie widać jej nazwę oraz stan kolejek bez przewijania. |
| `/game/planet` | P2. Parametry i ostrzeżenia zajmują dużo wysokości. Piętnaście miejsc z podpowiedziami. | Wyróżnić nazwę, współrzędne, wartości odbiegające od normy i alarmy. Pozostałe parametry rozwinąć na żądanie. Zachować strzałki, zakładki, moc, handel, naprawy i kolejki. Porównać koszt i blokady z Budynkami i Produkcją. |
| `/game/galactic` | P2. Mapa 12 × 12 w lewym rogu, podgląd układu korzysta z prawej rezerwy. | Wycentrować małą siatkę w dostępnym obszarze, utrzymać wspólny układ współrzędnych mapy i tras. Sprawdzić skrajne pola dużej mapy, oba paski przewijania, notatki, szpiegowanie, zaznaczenie i trasy po zmianie rozmiaru. |
| `/game/operations` | P2. Zrzut pokazuje brak flot. Wypełniony widok korzysta z grup i wspólnej karty operacji. | Wyeksponować misję, stan, kierunek, ETA i postęp. Skład oraz ładunek do rozwinięcia. Rozróżnić brak flot i brak wyników filtra. Sprawdzić powrót, oczekiwanie, orbitę, zdalne pochodzenie i zaopatrzenie. |
| `/game/reports` | P2. Pojedynczy wpis rozciąga się na wysokość listy. Szablon ulubionych zwraca „?” w obu stanach w dwóch miejscach. | Wiersze o wysokości wynikającej z treści, rozpoznawalna pusta i pełna gwiazdka z etykietą, krótsze filtry z licznikami. Przetestować listę i szczegóły, zaznaczenie widocznych, raport bitwy, szpiegowski i podgląd lokalizacji. |
| `/game/mail` | P2. Pusty folder pokazuje równocześnie prośbę o wybór wiadomości. | Jeden zrozumiały stan pusty. W pełnym folderze wyeksponować blokujące decyzje i ich skutki. Sprawdzić tworzenie wiadomości, przyjęcie lub odrzucenie prośby oraz odblokowanie tury. |
| `/game/diplomacy` | P2. Duży nagłówek i zachęta do wybrania kontaktu przy zerowej liczbie kontaktów. | Skrócić nagłówek, połączyć puste stany. Widoczna obecna relacja, kierunek propozycji i jej status. Sprawdzić kontakt bez danych planetarnych, ofertę przychodzącą, wychodzącą i zmianę relacji. |
| `/game/bot-debug` | Kontrola. Narzędzie administracyjne, tylko EN. | Sprawdzić dostęp zgodnie z uprawnieniami, selektor profilu i długie ślady decyzji po zmianach wspólnych stylów. |
| `/game/star-system` | Kontrola. Pusta historyczna powłoka. | Zachować zgodność trasy. Właściwa interakcja z układem pozostaje w Galaktyce. |

### Menu, konto, uruchamianie gry i encyklopedia

| Trasa | Priorytet i obserwacja | Proponowana zmiana i próba odbioru |
|---|---|---|
| `/` | P3. Przy aktywnej grze dół menu wychodzi poza pierwszy ekran. | Zmniejszyć pionowe przerwy. Rozróżnić wznowienie, zamknięcie i przejście do lobby. Sprawdzić gościa, grę aktywną i nieaktywną. |
| `/login` | P3. Logowanie i rejestracja tworzą długi formularz. | Wyraźne sekcje i skróty do rejestracji oraz ponownej wysyłki. Zachować autouzupełnianie, błędy przy polach i weryfikację. |
| `/settings` | P3. Dane konta zajmują większość pierwszego ekranu. | Zestawić etykiety z wartościami, wyeksponować język, samouczki i ustawienia multiplayera. Wyjaśnić zablokowaną akcję pod ⓘ. |
| `/setup` | P3. Długi zestaw pól i zależności konfiguracji. | Pogrupować galaktykę, graczy, boty i start. Przy błędzie pokazać właściwą grupę. Podgląd ustawień nie zmienia wartości. |
| `/load` | P2. Na zrzucie „Usuń” jest mocniej wyróżnione od zablokowanego „Wczytaj”. | Oddzielić usuwanie od wznowienia, wyróżnić galaktykę, turę i czytelną datę. Zachować ostrzeżenie o zastąpieniu gry i wymagane potwierdzenia. Testować na zapisach testowych. |
| `/multiplayer` | P2. Rozbudowany wstęp przed listą, zrzut podczas ładowania. | Skrócić wstęp. Zachować cztery grupy, wyróżnić wybraną grę, rolę, gotowość, zablokowane ustawienia i harmonogram. Sprawdzić hosta, członka, dołączenie w toku i wznowienie. |
| `/help` | P3. Krótki opis i powrót. | Ujednolicić nazwę gry i dodać czytelne przejście do istniejącej encyklopedii. |
| `/encyclopedia` | P3. Prosty wybór pięciu działów. | Zachować kolejność i spójny powrót z każdej podstrony. |
| `/encyclopedia/ships` | P3. Długie karty ze statystykami i uzbrojeniem. | Wyrównać pola porównywanych jednostek, oddzielić uzbrojenie od parametrów lotu. Sprawdzić długie nazwy i powiększenie grafiki. |
| `/encyclopedia/defences` | P3. Różne proporcje ilustracji przesuwają parametry kart. | Wspólna wysokość pola obrazu z zachowaniem proporcji. Porównać typy celów i koszty obrony. |
| `/encyclopedia/buildings` | P3. Grafika i nagłówek odsuwają wymagania. | Skrócić nagłówek, ujednolicić poziom, wymagania, koszt i powiększenie. |
| `/encyclopedia/technologies` | P3. Wartości bazowe mogą być mylone z warunkami badania w bieżącej grze. | Podpisać wartości bazowe zgodnie z modelem i odróżnić je od poziomu docelowego w Badaniach. Sprawdzić ułamki. |
| `/encyclopedia/mechanics` | P3. Filtry, obszerne wpisy i wzory. | Zachować liczniki i stan filtrów. Długie wzory przewijać w obrębie wpisu. Pełne tłumaczenie podręcznika pozostaje osobnym zadaniem. |

### Elementy działające w wielu widokach

- **Miniatura planety** w `src/app/game/ui/mini-planet-preview/`. W wyborze planety wystarczy kompaktowa karta z nazwą, współrzędnymi i stanem. Szczegóły z etykiet dostępne pod ⓘ. W Galaktyce, Raportach i Dyplomacji zachować niepełne dane, relacje oraz istniejące akcje. Otwarcie podglądu nie wybiera celu misji.
- **Kolejki** w Planecie, Budynkach, Produkcji i Badaniach. Wspólne oznaczenia pozycji aktywnej, oczekującej, liczby tur i zajętości. Pasek postępu tylko przy znanej wartości. Przed anulowaniem pod ⓘ pokazać konsekwencje zgodne z aktualnym stanem zlecenia. Nie utrudniać przeciągania.
- **Okna** obiektów, handlu, badań, ilustracji, wiadomości, szpiegowania planety i układu, notatek, zaopatrzenia i potwierdzeń. Spójne nagłówki, przewijany środek, osiągalne przyciski i powrót fokusu. Escape zamyka najpierw podgląd, potem okno. Sprawdzić stan wysyłania i błąd serwera.
- **Nakładki** końca tury i samouczków. Blokada interakcji ma obejmować też nowe ⓘ. Zachować powiązania `data-tutorial-id` zgodnie z [InGameTutorials.md](InGameTutorials.md). Jeżeli cel jest zwinięty, krok musi go odsłonić. Dostosować istniejące kroki po zmianie położenia kontroli.

## 5. Kolejność realizacji

Każda partia powinna dać się ocenić na działającym ekranie i wycofać niezależnie od późniejszych etapów. Nie trzeba uzgadniać osobno każdego promienia ramki, koloru i odstępu.

| Etap | Zakres | Warunek zakończenia |
|---|---|---|
| 0. Punkt odniesienia | Odtworzyć P1 na bieżącym buildzie. Zapisać porównywalne ujęcia i przebieg typowej tury na małej i rozwiniętej grze. | Znane są aktualne usterki, rozmiary i liczba czynności. Nieaktualne obserwacje ze zrzutów wykreślone. |
| 1. Budynki jako próba | Wspólne style i fokus, menu, kafelki, wybór planety, podgląd ⓘ oraz jeden pełny przepływ od braków do zlecenia. | Na tej samej planecie porównać widoki przed i po. Na telefonie sprawdzić podgląd przy aktywnym i nieaktywnym „Buduj”. |
| 2. Gospodarka | Przenieść sprawdzone elementy do Produkcji, Obrony, Badań, Planety i Imperium. Uporządkować kolejki. | Wyniki dla tej samej inwestycji zgadzają się między ekranami. Można obsłużyć kilka kolonii bez pomylenia planet. |
| 3. Flota | Planer misji, Galaktyka, Operacje, okna szpiegowania i obsługi flot. | Przejść od zaznaczenia do rozkazu i śledzenia lotu. Sprawdzić misje proste i specjalne oraz błędną konfigurację. |
| 4. Komunikacja | Raporty, Poczta, Dyplomacja, wiadomości i blokady końca tury. | Obsłużyć prośbę, znaleźć wynik zdarzenia i zakończyć turę zgodnie z regułami trybu gry. |
| 5. Pozostałe ekrany | Menu, konto, konfiguracja, lobby, zapisy, pomoc i encyklopedia. Kontrola widoków technicznych. | Wejść do nowej gry, wznowić testową sesję i znaleźć regułę w encyklopedii. |
| 6. Odbiór 1.5 | Pełna kontrola, porównanie z etapem 0 i poprawki. | Po akceptacji zachować działający frontend, identyfikator wersji i pakiet do wdrożenia. Dopiero wtedy rozpocząć osobny projekt 2.0 na tej samej gałęzi. |

### Minimalna próba etapu 1

1. Na planecie A wybrać ulepszenie, na które brakuje metalu. Otworzyć podgląd myszą, klawiaturą i dotykiem. Treść zgadza się z kosztami. Brak zmian w kolejce, saldzie i wybranej planecie.
2. Przełączyć się na planetę B z wystarczającymi zasobami. Sprawdzić nazwę, koszt, efekt i saldo po zakupie. Samo otwarcie lub zamknięcie podglądu nie wysyła żądania budowy.
3. Uruchomić budowę. Jedna akcja daje jedno zlecenie. Porównać stan z wyliczeniem, sprawdzić podpowiedź dla duplikatu oraz pełnej kolejki. Ponownie otworzyć A i potwierdzić brak zmian na niej.
4. Powtórzyć przy zablokowanym rozkazie, długiej nazwie i zmianie tury w czasie otwartego podglądu. Przy odmowie serwera pokazać przyczynę i aktualny stan, bez fałszywego sukcesu.

### Poprawki po testach etapu 2

| Obszar | Co sprawdzić przed etapem 3 |
|---|---|
| Budowa i badania | Niedostępne pozycje są szare. W Produkcji zielony komunikat prosi o ilość, gdy spełniono wymagania. Filtry roli i klasy oraz sortowanie ułatwiają porównywanie statków. |
| Kolonia | Po zmianie ekranu i odświeżeniu strony Budynki, Produkcja, Obrona i Planeta zachowują wybór. W Budynkach można obniżyć pobór mocy. Skrót do portu handlowego otwiera oferty wybranej planety. |
| REPAIR DRONE | Suwak dzieli moc produkcyjną między Przemysł i Stocznię osobno na każdej planecie. Gdy pracuje tylko jedna kolejka, otrzymuje całość. Starsze zapisy zachowują pierwszeństwo Przemysłu. |
| Raporty | Gwiazdka oznacza ulubione. Nowe raporty bitew podają straty graczy w kolejnych rundach. Z miniatury planety można otworzyć ostatnią dostępną bitwę, nawet gdy nowszy raport dotyczy szpiegostwa. |
| Galaktyka | W zakładce „Znane planety” można filtrować kolonie i rozpoznane planety, sortować m.in. według trudności kolonizacji, rozmiaru, przemysłu i wydobycia oraz przejść do wybranego obiektu na mapie. |
| Prezentacja danych | W Operacjach cel jest pierwszy. Liczby mają najwyżej dwa miejsca po przecinku. Obliczenia i sortowanie korzystają z pełnych wartości. |

## 6. Plan weryfikacji

| Zakres | Próby do wykonania podczas implementacji |
|---|---|
| Układ | 1366 × 768, 1440 × 1000 i 1920 × 1080. Dodatkowo po obu stronach progów 900, 1100 i 1280 px oraz przy powiększeniu 125%. Bez nachodzenia paneli, łamania tekstu litera po literze i poziomego przewijania całej strony. Przewijanie mapy, tabel i wzorów lokalnie. |
| Dotyk | Telefon w pionie, np. 390 × 844, i rzeczywisty tryb strony komputerowej. Obok rozkazu sprawdzić ⓘ, przewijanie, zamknięcie, ponowne otwarcie i brak przypadkowej akcji. Emulację opisać osobno od próby na urządzeniu. |
| Dane | Jedna planeta i rozwinięte imperium, długie nazwy, duże liczby, brak danych, magazyn 75/100/112%, zerowa energia, ujemny przyrost deuteru, uszkodzenia i kilka kończących się kolejek. |
| Dostępność i języki | PL i EN, klawiatura, fokus, Escape, ograniczony ruch, rozpoznawalność stanów bez koloru. Sprawdzić kotwice 11 istniejących samouczków. Bot Debug pozostaje po angielsku. |
| Reguły i serwer | Gry pojedyncze i wieloosobowe, host i członek, ręczne i zaplanowane tury. Sprawdzić podwójne kliknięcie, opóźnienie, blokadę, błąd i powrót do gry. Podgląd nie wykonuje rozkazów. |
| Testy | Testy jednostkowe obliczeń i blokad, komponentowe otwierania ⓘ i obsługi formularzy. Uruchomić `npm.cmd run build` i właściwe testy. Według [McpTesting.md](McpTesting.md) na izolowanych danych wykonać `npm.cmd run test:localization-browser` oraz `npm.cmd run test:scheduled-turns-browser`. Dołączyć porównania wizualne, bo samo wykrywanie błędów tłumaczeń nie ujawni kolizji. |

**Decyzje do oceny razem.** Po etapie 1 pokazać jeden zestaw porównawczy Budynków z podglądem, a po etapach 2–3 porównać zarządzanie koloniami i wysłanie floty. Do dyskusji wrócić wcześniej tylko przy konflikcie z przyzwyczajeniami gracza, zasadami gry lub zakresem 1.5. Na etapie planowania nie ma otwartych pytań blokujących.
