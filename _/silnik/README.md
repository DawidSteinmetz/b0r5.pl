# Silnik Myśloodsiewni

Kod jest jeden dla wszystkich postaci i leży tutaj. Każda postać ma obok silnika swój folder z treścią: notatkami, ustawieniami, tabelami i stanem gry. Świat to sandbox: działa bezobsługowo, stan jest wspólny dla wszystkich gości i nie ma narzędzi mistrza gry.

Serwer musi mieć PHP 7.4+ z SQLite i mbstring. PHP musi móc pisać w `_dane/` każdej postaci, a w pokojach z mechaniką także w `_logika/stan/`.

Cała gra leży w folderze `_/` (strona: `<adres>/_/`, czyli `b0r5.pl/_/`), żeby nie ruszać tego, co jest na stronie głównej domeny. Wszystkie ścieżki poniżej są względem `_/`.

```
index.html              strona główna całej strony: pergaminy myśloodsiewni pokazowych i kreatora
kreator/                kreator nowej myśloodsiewni (strona: <adres>/_/kreator/)
silnik/                 kod wspólny (ten folder)
  assets/               rdzeń w przeglądarce (rdzen.js, styl.css)
  api/                  rdzeń na serwerze: indeks pokoi, wspólny stan, radio, odbiór poczty, kreator, pióro właściciela
  mechaniki/<nazwa>/    mechaniki pokoi: pokoj.js, pokoj.css, api/
  kreator/              kreator w przeglądarce (kreator.js, kreator.css)
  szablony/             wzory: postać, pokój, pokoje umiejętności (pokoje/) i katalog kreatora (kreator.json)
  narzedzia/            skrypty Pythona (zamknięte .htaccess)
  _dane/                tajny klucz ciasteczek i dziennik kreatora, tworzone przez serwer (zamknięte .htaccess)
henryk/                 Henryk Alamansus      (strona: <adres>/_/henryk/)
artemida/               Artemida Steinmetz    (strona: <adres>/_/artemida/)
api/                    stara skrzynka Henryka (api/poczta_odbierz.php); stare adresy jego pokoi przekierowuje .htaccess
../__/                  stary adres Artemidy: przekierowanie na _/artemida/
<postać>/               każda następna postać
```

Silnik nie wie nic o konkretnych postaciach ani pokojach. Postać to folder obok silnika z `postac.json`, a pokój to podfolder postaci z `pokoj.json`. Listy pokoi powstają ze skanowania folderów, więc wystarczy dodać albo usunąć folder.

Każde zapytanie do API niesie nazwę folderu postaci (`?postac=henryk`), a zapytanie do mechaniki także pokój (`&pokoj=piwnica`). Przeglądarka dokłada je sama.

## Strona główna, kreator i pióro właściciela

**Strona główna** (`index.html` obok silnika) pokazuje we mgle pergaminy myśloodsiewni pokazowych i pergamin kreatora. Pokazowa jest postać, której `postac.json` ma `"pokazowa": true`; pergamin bierze z niego `"postac"` (podpis), `"ikona"` i `"kolejnosc"`.

**Kreator** (`<adres>/_/kreator/`) jest otwarty dla każdego, kto zna adres. Gracz w czterech krokach wymyśla postać (imię z odmianą, „kupiłem” czy „kupiłam”, rok, miasto), wybiera pismo, umiejętności z nazwami pokoi, adres i hasło. `silnik/api/kreator.php` składa folder z szablonów, wpisuje słowa postaci (imię zamiast Henryka, formy żeńskie, a w „Kuchni” garnek i spiżarnię; od razu także w kartkach) i loguje właściciela. Ochrona: ukryte pole na boty, 3 nowe myśloodsiewnie z jednego adresu IP na dobę i 40 w ogóle (`KR_IP_DOBA`, `KR_WSZYSTKIE_DOBA`).

Katalog kreatora to `szablony/kreator.json`: umiejętności (każda daje jeden pokój z `szablony/pokoje/<pokój>/`), nazwy pokoi do wyboru (z formą „gdzie”, opisem i ewentualnymi słowami albo stylem planu ogrodu), pokój podstawowy, zestawy pisma i zastrzeżone adresy. Nowa umiejętność = nowa mechanika + pokój w `szablony/pokoje/` + wpis w katalogu.

| umiejętność | pokój (szablon) | nazwy do wyboru |
|---|---|---|
| zapiski (każdy) | `gabinet` | Gabinet, Biblioteka, Sypialnia, Strych |
| alchemia | `pracownia` | Piwnica, Pracownia, Laboratorium, Wieża, Kuchnia |
| zielarstwo | `ogrod` | Ogród, Sad (plan „sad”), Ogródek |
| gry towarzyskie | `salon` | Salon, Bawialnia, Pokój karciany |

Ogród kupuje nasiona z księgi rachunkowej pracowni (`ogrod.json`: `"kasa": "pracownia"`), więc bez alchemii korzysta tylko z tego, co ma na starcie.

**Pióro właściciela** (`api/wlasciciel.php`, w przeglądarce `pioro` w rdzen.js): pod zegarem goście widzą kluczyk (logowanie), a właściciel pióro. Piórem dodaje się kartki, poprawia i wyrzuca stare (tylko przedmioty i książki), dodaje pokoje, zmienia nazwy i opisy pokoi, nazwę myśloodsiewni i hasło. Limity: 20 000 znaków na kartkę, 24 pokoje, 400 kartek. Hasło leży w `<postać>/_dane/wlasciciel.json` (PBKDF2-SHA256), a zalogowanie to podpisane ciasteczko na 60 dni; zmiana hasła wylogowuje wszystkie urządzenia.

Postać bez `wlasciciel.json` nie ma właściciela, a kluczyk się nie pokazuje (tak jest z Henrykiem i Artemidą, dopóki nie ustawisz hasła). Hasło ustawia albo resetuje (np. graczowi, który zapomniał) narzędzie:

```bash
python3 _/silnik/narzedzia/haslo.py henryk
```

Powstały `henryk/_dane/wlasciciel.json` wgrywasz na serwer do `henryk/_dane/`.

**Myśloodsiewnie graczy istnieją tylko na serwerze.** Kreator zakłada je tam, więc nie ma ich w repozytorium ani na Twoich komputerach. Przy wgrywaniu nie usuwaj na serwerze folderów, których nie znasz, i rób kopie zapasowe całego katalogu strony.

## Postać

```
<postać>/
  postac.json          nazwa, rok, strefa czasowa, radio i słowa postaci
  pismo.css            kroje pisma postaci (tekst, tytuły, ręka), wspólne dla wszystkich jej pokoi
  index.html           strona główna (kilka linijek, nie zmieniaj)
  .htaccess            zamyka README i listowanie folderów
  _dane/               stan tworzony przez serwer (zamknięty .htaccess); nie kopiować między postaciami
  radio/               pliki MP3, chyba że postać słucha cudzego radia ("radio": {"folder": "../henryk/radio"})
  <id-pokoju>/         pokój
```

Nowa postać:

```bash
python3 _/silnik/narzedzia/nowa_postac.py tadeusz "Myśloodsiewnia Tadeusza"
python3 _/silnik/narzedzia/nowa_postac.py tadeusz "Myśloodsiewnia Tadeusza" --pokoje-z henryk piwnica,ogrod
```

Z `--pokoje-z` kopiują się pokoje innej postaci z notatkami i tabelami, ale bez stanu gry i tajnych plików (`rynek.json`, `poczta.json`, `poczta_odbior.json`). Potem przepisz notatki, opisy, `postac.json` i `pismo.css` pod nową postać. Na serwer wgrywasz tylko nowy folder; silnik już tam jest.

## Pokój

```
<postać>/<id-pokoju>/
  index.html           kilka linijek, identyczne w każdym pokoju poza data-pokoj
  pokoj.json           nazwa, opis, ikona, kolejność, foldery z elementami, mechanika
  przedmioty/ ...      jeden element = jeden plik .md (pierwsza linia "# Tytuł")
  _logika/             opcjonalnie: tabele i stan mechaniki (zamknięte .htaccess)
  pokoj.js, pokoj.css  opcjonalnie: własne dodatki pokoju (pola "skrypt" i "styl")
```

Nowy pokój: `python3 _/silnik/narzedzia/nowy_pokoj.py <postać> spizarnia "Spiżarnia" "Opis." [--mechanika ogrod]`, nowy element: `python3 _/silnik/narzedzia/nowy_element.py <postać> <pokój> <folder> "Tytuł"`.

Pole `foldery` mówi, które foldery wczytać i jakiego rodzaju są ich elementy. Rdzeń zna rodzaje `przedmiot` i `ksiazka`, a mechaniki dokładają swoje (np. `sklad`, `kociolek`, `grzadki`). Nazwa pliku jest stałym identyfikatorem elementu, więc nie zmieniaj jej po uruchomieniu świata.

## Mechaniki

Pokój z mechaniką ma w `pokoj.json` pole `"mechanika"`. Rdzeń wczytuje wtedy `silnik/mechaniki/<nazwa>/pokoj.css` i `pokoj.js`, a potem własne `"styl"` i `"skrypt"` pokoju, które mogą mechanikę uzupełnić albo zmienić jej wygląd (tak ogród Artemidy ma swój `pokoj.css`). Mechanika czyta swoje tabele z `_logika/tabele/` pokoju, więc ta sama mechanika u różnych postaci ma inne surowce, ceny, rośliny i czary.

| Mechanika | Pokoje | Opis |
|---|---|---|
| `alchemia` | piwnica (Henryk), kuchnia (Artemida) | Skład, stół z czarami, waga, kociołek, przepisy, rynek; `henryk/piwnica/README.md` |
| `ogrod` | ogród (obie postaci) | pogoda, grządki, skrzynka z nasionami; `henryk/ogrod/README.md` |
| `notes` | salon (Henryk) | notes do tysiąca i kości; `henryk/salon/README.md` |
| `sekretarzyk` | buduar (Artemida) | listy do innych myśloodsiewni z pieczęcią |

Mechanika w przeglądarce woła swoje API przez `Mysl.api('plik.php')`. Własne PHP pokoju (w `<pokoj>/api/`) jest nadal możliwe: definiuje `KORZEN` (folder postaci) i dołącza `silnik/api/_baza.php`.

Cechy jednej postaci włącza się danymi, a nie kopiowaniem kodu: na przykład `"rozdzielacz": true` w `alchemia.json` Henryka albo `"plan": "sad"` w `ogrod.json` Artemidy.

## Słowa postaci

Mechaniki mówią słowami Henryka. Postać podmienia je u siebie w `"slowa"`: w `postac.json` (cała postać) albo w `pokoj.json` (tylko ten pokój, ważniejsze). Klucz to całe słowo albo fraza w dokładnie tej formie i z tą wielkością liter, w jakiej występuje w tekście. Słownik działa na komunikaty serwera i teksty okienek mechanik, a nie na notatki `.md`, które każda postać pisze sama.

Słowa, których używają mechaniki:

- alchemia: `kociołek`, `Kociołek`, `kociołka`, `kociołku`, `kociołkiem`, `Składu`, `Składzie`, `przelicza Skład`, `płaciłem`, `kupiłem`, `sprzedałem`, `Henrykowi`;
- ogród: `Henryk`, `Henryka`, `Składu`, `na strychu` (gdzie schną zioła).

Przykład (Artemida): `"slowa": {"kociołka": "garnka", "Składzie": "spiżarni", "kupiłem": "kupiłam", "Henrykowi": "Artemidzie"}`, a w jej ogrodzie `"slowa": {"na strychu": "w szopie"}`.

## Przedmioty przenośne

Przedmiot, który można przenieść, istnieje jako osobny plik w każdym pokoju, w którym może leżeć. W jednym ma istnienie `on`, w pozostałych `off`. Każdy pokój deklaruje to u siebie w `pokoj.json`:

```json
"przenosne": { "kwiat-siarczany": { "plik": "skladniki/001-kwiat-siarczany", "istnienie": "on" } }
```

Pliki o tej samej nazwie grupy tworzą jeden przedmiot, a przycisk „Przenieś” pojawia się sam. Nowy przedmiot dodaje `python3 _/silnik/narzedzia/przenosny.py <postać> ...`.

## Poczta między postaciami

Pokój odbierający listy trzyma ustawienia w `_logika/poczta_odbior.json` (u Henryka: `gabinet/`). Listy przychodzą na `silnik/api/poczta_odbierz.php?postac=<folder>`, podpisane HMAC-SHA256 wspólnym kluczem, i pojawiają się w pokoju jako zwykłe pliki `.md`. Stary adres Henryka `_/api/poczta_odbierz.php` działa dalej, bo zapisała go poczta Artemidy. Nadawca w `poczta.json` może podać adres silnika i postać: `"url": "https://b0r5.pl/_/silnik", "postac": "henryk"`.

## Uruchomienie i wdrożenie

Lokalnie w folderze repozytorium: `php -S localhost:8000`, potem `http://localhost:8000/_/` (strona główna gry) albo `http://localhost:8000/_/henryk/`. Serwer wbudowany nie czyta `.htaccess`, więc tylko na produkcji foldery `_dane/`, `_logika/` i `narzedzia/` są zamknięte. Po wgraniu sprawdź, że `<adres>/_/henryk/_dane/.htaccess`, `<adres>/_/silnik/_dane/.htaccess` i `<adres>/_/silnik/README.md` zwracają 403. PHP musi móc tworzyć foldery w katalogu strony (kreator) i pisać w `silnik/_dane/`. Na nginx trzeba te reguły przenieść do jego konfiguracji.

Muzyka: pliki `.mp3` z `radio/` tworzą wspólną playlistę same. Pliki `.wav` są pomijane.
