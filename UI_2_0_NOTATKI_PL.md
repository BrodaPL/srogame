# UI 2.0 — notatki na przyszłość

**Status na 31 grudnia 2026 r.** Pomysły do wykorzystania po ukończeniu i zaakceptowaniu [UI 1.5](UI_1_5_AUDYT_I_PLAN_PL.md). Obecnie rozwijamy istniejący frontend. Drugi projekt, dźwięk i nowa nawigacja czekają na etap 2.0.

## Uzgodniony kierunek

- Dwa osobne projekty aplikacji Angular w tym samym repozytorium i na tej samej gałęzi Git. Zachowujemy działające UI 1.5 i możliwość powrotu do niego.
- Projektujemy UI 2.0 od podstaw. Priorytety to klimat kosmicznej strategii oraz szybkość wydawania rozkazów, także po kilkuset turach. Nowych graczy mają wspierać lepsze samouczki.
- Łączymy futurystyczne centrum dowodzenia z klimatem klasycznych gier przeglądarkowych. Wykorzystujemy dotychczasowe ilustracje. Efekty przycisków, zdarzeń i komunikaty głosowe są częścią doświadczenia.
- Projektujemy pełną obsługę komputera, tabletu i telefonu. Wariant do sprawdzenia na komputerze to lewa nawigacja, górne informacje i prawy panel planet.

## Jak zachować działające UI 1.5

Proponowana organizacja techniczna do sprawdzenia przed rozpoczęciem UI 2.0.

1. Po odbiorze UI 1.5 zapisać identyfikator zatwierdzonej wersji i zachować sprawdzony pakiet wdrożeniowy. Zostawić obecny projekt Angular `srogame` z dotychczasowym uruchamianiem i budowaniem. Opcjonalny znacznik Git ułatwi odnalezienie wersji.
2. W tym samym obszarze roboczym dodać drugą aplikację, roboczo `srogame-modern` w `projects/`, z własnymi punktami startowymi, trasami, stylami, testami i katalogiem wynikowym. Każdy projekt musi dać się zbudować oddzielnie. Zachować jednoznaczne działanie obecnych skryptów npm po dodaniu drugiego projektu.
3. Oba interfejsy korzystają z jednego serwera, tych samych kont, uprawnień, mechanik, zapisów i kontraktów API. Przed przenoszeniem modeli sprawdzić importy serwera z `src/app/`. Współdzielić stopniowo logikę domenową i dostęp do danych. Oba projekty zachowują swobodę w projektowaniu komponentów i układu.
4. Propozycja na okres próbny — pozostawić 1.5 pod dotychczasowym adresem i wystawić 2.0 pod osobną ścieżką tego samego hosta. Sprawdzić ścieżki grafik, odświeżanie tras, obsługę API i reguły nginx zgodnie z [RaspberryPiDeployment.md](RaspberryPiDeployment.md). Przejście między aplikacjami może przeładować stronę. Przed przejściem uprzedzić o niewysłanym formularzu. Dokładne adresy i miejsce wyboru UI pozostają do ustalenia.
5. Regularnie budować i sprawdzać obie aplikacje ze wspólnym serwerem. Zmiany API muszą zachować obsługę 1.5. Oddzielić lokalne preferencje wyglądu od współdzielonej sesji i ustawień rozgrywki. Udokumentować architekturę i uruchamianie w `PROJECT_MAP.md` dopiero po zmianach.

**Próba powrotu.** W 1.5 uruchomić testową grę, zlecić budowę i zapisać stan. W 2.0 otworzyć tę samą grę, sprawdzić kolejkę i wykonać turę. Wrócić do 1.5 i sprawdzić bieżącą turę, koszty, kolejkę, floty i raporty. Powtórzyć w multiplayerze z graczami na różnych frontendach. Sprawdzić też niezależne otwarcie zapisu. Powrót do UI 1.5 musi działać bez cofania serwera, stanu galaktyki ani historii Git.

## Koncepcje do prototypowania

| Obszar | Kierunek | Co sprawdzić w rozgrywce |
|---|---|---|
| Nawigacja | Zwijane grupy Imperium, Flota i Komunikacja. Na górze tura, stan multiplayera, zasoby i akcja końca tury. | Gracz rozpoznaje zakres zasobów i powód oczekiwania na turę. |
| Kolonie | Lista planet z kolejkami, energią, uszkodzeniami i wykrytymi zagrożeniami. | Zmiana kolonii jednym kliknięciem zachowuje ekran oraz zakładkę i bezpiecznie aktualizuje rozkaz. |
| Imperium | Wyniki poprzedniej tury, lista pilnych decyzji i oś przyszłych zdarzeń. Karty lub tabela porównawcza planet. | Z alertu da się przejść do właściwego miejsca bez szukania współrzędnych. |
| Galaktyka | Skalowanie i przesuwanie mapy, kierunki lotów, warstwy relacji, notatek, szczątków i rozpoznania. | Widoczne wyłącznie informacje dostępne graczowi, z wiekiem danych wywiadowczych. |
| Planer | Pochodzenie, cel, skład i ładunek z podsumowaniem kosztu, czasu i możliwości startu. | Typowy transport i złożona misja z orbity obsługiwane równie pewnie. |
| Telefon i tablet | Dolna nawigacja na telefonie, wysuwane planety i szczegóły, dotykowa mapa, formularz misji podzielony na sekcje. | Pełny dostęp do rozkazów i informacji bez myszy. Klawiatura ekranowa nie zasłania kosztu ani akcji. |
| Oprawa | Granat, cyjan i bursztyn, subtelne gwiazdy, obrót planet, przeloty, skanowanie, podsumowania bitew. | Animacje można ograniczyć lub pominąć. Kolejny rozkaz jest dostępny od razu. |

## Dźwięki i komunikaty pokładowe

Rozdzielić głośność główną, kliknięcia, efekty zdarzeń, głos i opcjonalne tło. Rozważyć osobny język głosu, np. angielski przy polskim UI. Pozwolić wyciszać kategorie, odsłuchać przykład i wyłączyć całe audio. Każde ważne zdarzenie musi być też widoczne na ekranie. Odtwarzanie uruchamiać po interakcji gracza.

| Kolejność | Przykład zdarzenia | Przykładowa kwestia |
|---|---|---|
| 1 | Wykryty atak lub oblężenie | “Enemy fleet approaching!” |
| 2 | Prośba sojusznika, w zależności od rodzaju | “Our ally needs resources.” / “An ally requests jump gate access.” |
| 3 | Zakończenie badań | “Research complete.” |
| 4 | Budowa, transport, powrót flot | “Construction complete.” / “Fleets have returned.” |

- Zdarzenia identyfikować przez ich rodzaj oraz identyfikator w danej grze i dla konkretnego gracza. Unikać rozpoznawania przetłumaczonego tekstu raportów.
- Przy kilku komunikatach z jednej tury najpierw podać zagrożenie. Grupować podobne zdarzenia, np. dwa wykryte ataki w jeden alarm. Dwanaście budów powinno dać najwyżej jeden zbiorczy sygnał. Nie nakładać wypowiedzi.
- Sprawdzić ponowne połączenie, wczytanie zapisu, kilka kart, ręczne i zaplanowane tury. Nie odczytywać ponownie historii po odświeżeniu. Nie zdradzać ukrytych ruchów flot.

## Kryterium porównania z 1.5

Na tych samych stanach testowych zmierzyć czas, liczbę przejść i pomyłki podczas obsługi kilku planet, reakcji na zagrożenie, uruchomienia badania i wysłania transportu. Sprawdzić też pełną turę na telefonie i grę z wyciszonym dźwiękiem. Wyniki porównać przed zmianą domyślnego frontendu. Zachować dostępną wersję 1.5.
