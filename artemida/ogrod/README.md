# Ogród

Ta sama mechanika ogrodu co u Henryka (`pokoj.json`: `"mechanika": "ogrod"`; kod w `silnik/mechaniki/ogrod/`, opis w `henryk/ogrod/README.md`). W pokoju zostają notatki, `_logika/` (tabele i stan) i własny wygląd Artemidy (`pokoj.css`, wczytywany po wspólnym). PHP musi móc pisać w `_logika/stan/`.

Różnice u Artemidy:

- **Działka** ma 40×80 m (`tabele/ogrod.json`). Dom 10×10 m stoi na środku lewej górnej ćwiartki, a grządki mogą powstać tylko w prawej połowie (`obszar_grzadek`), więc mieści się ich 143. Od domu do grządek prowadzi ścieżka, a granicę wyznacza niski żywopłot.
- **Pieniądze i zbiory** idą przez kuchnię: zakupy płaci zeszyt domowy (`kasa`), a zbiory trafiają do spiżarni (`do_skladu`). Zioła schną w szopie. Kuchnia odbiera je sama (`alch_dostawy_obce` w `silnik/mechaniki/alchemia/api/_alchemia.php`).
- **Buraka cukrowego** nie ma w sklepie, bo kuchnia nie zna surowca `burak-cukrowy`, a zbiór by przepadł. Gatunek został w `tabele/rosliny.json`, gdyby surowiec kiedyś się pojawił.
- **Wygląd**: cały ogród jest pisany piórem po pergaminie. Kroje pisma są wspólne dla wszystkich pokoi Artemidy (`artemida/pismo.css`). Plan działki rysuje się w stylu "sad" (`ogrod.json`: `"plan": "sad"`: furtka od północy, żywopłot, drzewa, obraca się z kartką) jak odręczny szkic: każda kreska ma własne ziarno, więc żadna grządka nie jest prosta, a ta sama zawsze wygląda tak samo. Akwarelowa plama pod grządką mówi, co się na niej dzieje: brązowa to ziemia, zielona rośnie, złota jest do zbioru, szara to roślina martwa, a fioletowa trwa czar. Roślinki rosną z dojrzałością, chwasty to zawijasy, a wybrana grządka jest obwiedziona czerwoną pętlą.

Pogoda, wzrost roślin, sklep i czary działają tak jak u Henryka. Pogoda ma to samo `ziarno` co u niego (`tabele/klimat.json`), więc w obu ogrodach jest ta sama pogoda.

## Pogoda

Pogodę liczy `silnik/mechaniki/ogrod/api/_pogoda.php` z klimatu Bydgoszczy (`tabele/klimat.json`). Każdy dzień wynika z daty i z poprzednich dni, więc pogoda jest wspólna dla wszystkich gości i nic nie trzeba zapisywać. Wynikają z tego przymrozki, śnieg, temperatura ziemi, mgła, wschód i zachód słońca oraz przepowiednia barometru.

## Grządki

Nową grządkę robi się czarem (`tabele/czary.json`, efekt `nowa_grzadka`), klikając wolne miejsce na planie. Czar nie ruszy zmarzniętej ziemi. Ogród żyje w czasie rzeczywistym: pierwsze zapytanie po północy przeżywa za niego wszystkie dni, które minęły (woda, chwasty, suma ciepła, wschody, mróz). Szczegóły są w `henryk/ogrod/README.md` u Henryka.

## Skrzynka i zakupy

Nasiona i sadzonki kupuje się u trzech dostawców (`tabele/sklep.json`): u zielarza z Gdańskiej, z katalogu z Erfurtu i na targu na Starym Rynku. Każdy towar jest tylko w swojej porze roku, a popyt podnosi ceny. Ogród zapisuje zdarzenie `wydatek`, które zeszyt domowy liczy do salda i pokazuje w historii.

## Czary

Artemida zna przygotowanie grządki i jej likwidację. Deszcz nad grządkami, wyrwanie chwastów i osłona przed przymrozkiem są gotowe, ale mają `znany: false`; włącza się je zmianą na `true`.
