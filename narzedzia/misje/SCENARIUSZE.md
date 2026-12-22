# Misje solo: format scenariusza

Historia dla jednego gracza na scenie wypraw. Silnik: `js/rdzen/misje/scenariusz.js`, okna: `css/scenariusz.css`, zaczepy w `js/rdzen/misje/misja.js`,
serwer: `api/scenariusz.php`, lista misji: `js/aplikacje/misje_solo.js` (aplikacja „Misje solo”).

**Treści nie ma w repozytorium.** Leży w tabeli `scenariusze` i przychodzi z `SQL/hololink/*.prywatne.sql`. Na localhost silnik czyta
`assets/misje/scenariusze/<kod>.prywatne.json` (poza Gitem, nie wgrywać na serwer). Adres próby:
`narzedzia/planety/prototyp/index.html?misja=1&scenariusz=<kod>`, opcjonalnie `&pora=<kod pory>`.
Kto może zagrać, dostaje całą treść do przeglądarki, więc da się ją podejrzeć w narzędziach przeglądarki.

## Całość

| pole | znaczenie |
|---|---|
| `kod`, `tytul`, `wstep`, `wersja` | zmiana `wersja` unieważnia przerwane gry (zapis jest w localStorage) |
| `ziarno` | od którego numeru szukać planety |
| `tempo`, `slonce` | ile razy szybciej płynie doba; o ile godzin wcześniej wstaje słońce |
| `pory[]` | pory startu: `kod, nazwa, godz, opis` |
| `czas` | minuty `min`, `max`; `krysztal_s`: o ile sekund każdy kryształ przyspiesza koniec; `upadek_s`: ile kosztuje utrata przytomności; `rozejscie`: po ilu minutach osoby przechodzą z miejsc startowych na plan dnia (domyślnie 12) |
| `oboz_r` | promień polany, na którą nie wchodzą drapieżniki |
| `miejsca{}` | `oboz` to miejsce startu, reszta: kąt i odległość od niego |
| `start`, `ladownik`, `upadek`, `koniec`, `poKrysztale[]` | przebudzenie, statek w tle, plansze, komunikaty po kolejnych kryształach |
| `dowody{}` | `nazwa, opis` |
| `pytania[]` | `kod, pytanie, tropy[], wymaga, wybor[{t, ok}], odp, skutki, gdy` |

## Osoby

`kod, imie, opis` (podpis przed poznaniem), `kim, wyglad, zauf, start, plan[8], powitanie, witaj, kwestie[], dowody{}, nic, spi, losy`.

- `plan`: osiem odcinków po trzy godziny od 5:00. Odcinek: `m` miejsce, `dx, dy` metry od niego, `p` poza, `o` co robi, `mowi` odpowiedź na „Co teraz robisz?”, `widok` dowód za samo zobaczenie. `p: "namiot"` znaczy: śpi.
- `przes`: przesunięcie planu w minutach gry, żeby nie wszyscy ruszali naraz.
- Pozy to czynności z `js/rdzen/plynne.js` i skróty z `POZY` w silniku. Nieznana poza oznacza, że osoba stoi.
- `kwestie[]`: `id, pyt, odp, gdy, skutki, test{um, tr}, zle, wazne, raz: 0` (można powtarzać), `czyn: 1` (czynność zamiast słów), `koniec`.
- `dowody{}`: reakcja na pokazany dowód. Działa zawsze, bez rzutu.
- `powitanie`, `witaj`, `losy`: tekst albo lista, w której wpis `{gdy, t}` wygrywa, gdy warunek jest spełniony.

## Warunki `gdy` i `skutki`

- `gdy`: `zauf, zaufK{}, ma, ma1, bez, flagi, flaga1, nie, pora, po, przed, zd, blok, krysztal`
- `skutki`: `daj, flaga, odkryj, poznaj, zauf, zaufK{}, zabierz: "krysztal", lecz, idz, zostan`

## Rzeczy i zdarzenia

- `rzeczy[]`: `kod, m, dx, dy, r, rys, kol, n` (napis pod E), `opisT, kwestie`. Rysunki: namiot, ognisko, skrzynie, drewno, stol, palisada, wrak, kamienie, maszt, sluza, skaly.
- `zdarzenia[]`: `kod, min` albo `od_konca` (minuty), `trwa, m, wpis, daleko, mowa[[kto, tekst, sekunda]], miejsca{}, skutki, po, gdy`.

Teksty do gracza piszemy bez form zależnych od płci postaci.

## Dostęp premium

W misję gra MG i ten, komu MG dał przydział (aplikacja „Misje solo”, tabela `scenariusze_gracze`). Gracz bez przydziału nie widzi nawet tytułu.

## Postacie AI (`czat`)

Misja z polem `czat` nie ma gotowych kwestii: postacie rozmawiają ze sobą przez AI, a gracz pisze, co chce. Serwer: `api/scenariusz_czat.php`,
tempo i okno: `js/rdzen/misje/czat.js`, prompt: szablon `scenariusz_kwestia` (MG może go zmienić w panelu AI).

- Jedno wywołanie AI to jedna kwestia jednej postaci. Postać dostaje tylko swoją kartę, swoją pamięć i kwestie, które słyszała. Kto mówi i po co, wybiera kod.
- `czat`: `swiat` (miejsce, wspólne dla wszystkich), `gracz` (kim gracz jest dla postaci), `zapas[{k, t}]` (zdania na wypadek braku AI).
- `osoby[].rdzen`: początek imienia wspólny dla odmian („hali” pasuje do Halia, Halii, Halio). `osoby[].karta`: `kim, historia, charakter, mowa, cel, sekret, zdradzi, wiedza, inni{kod}, iskry[]` (powody do zaczęcia tematu).
- `karta`, `czat.swiat` i `czat.gracz` nie są wysyłane do przeglądarki.
- Limity: 240 kwestii na grę, 300 na konto i dobę (stałe w `api/scenariusz_czat.php`), do tego wspólny limit dzienny z `konfiguracja-ai.php`.
