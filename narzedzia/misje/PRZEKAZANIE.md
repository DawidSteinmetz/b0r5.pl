# Misje planetarne: przekazanie wątku (14|12|16)

Gałąź `claude/misje-planetarne`, worktree `D:\b0rs-misje`. Zawiera też całe `claude/postacie-skala` (kreator, stroje premium, garderoba).
Niewypchnięta na GitHuba i niescalona z `main`. Projekt i ustalenia autora: `PROJEKT.md` (rozdz. 11 rozstrzygnięcia, 16 szkielet), grafiki: `GRAFIKI.md`.

Plan 3D i nowego UI oraz działająca próba: `narzedzia/misje/3D_I_UI.md`.

## Są dwie wersje wyprawy, trzeba je połączyć

| | Etapy 1 i 2 | Szkielet `misje/` |
|---|---|---|
| Wejście | aplikacja „Wyprawa” (`js/aplikacje/wyprawa.js`), strona planety z `?misja=1` | `misje/index.html` |
| Planeta | prawdziwy silnik planet | próbny teren z szumu |
| Zapis | `api/wyprawy.php`, `SQL/hololink/072_wyprawy.sql` | tylko przeglądarka |
| Ma | postać, sprzęt, magazynki, złoża i kompan na serwerze | skradanie, lornetka, trzy zachowania zwierząt, łączenie kryształów, ulepszenia z łupu, dotyk |
| Sprawdzone | klient na atrapie `atrapa_proba.js`; PHP i SQL nieuruchomione | w przeglądarce, nie na telefonie |

Zalecenie: zostawić etap 2 jako podstawę, przenieść do niego to, czego mu brakuje z ulepszeń (skradanie, lot i dotyk już przeniesione) z `misje/misja.js`, potem usunąć `misje/`.

Lot w etapie 2: `js/rdzen/misje/lot.js`, przycisk „Leć w inne miejsce” na statku. Na wspólnej wyprawie: zdarzenia `lot` i `wezwij` w `api/wyprawy.php`, kolumny `stat_x`, `stat_y` (SQL 073); pierwsze lądowisko (`lad_x`, `stan.baza`) zostaje, bo od niego liczą się złoża. Decyzja autora: pełna dowolność; kto stoi przy statku (16 m), leci, a kto został, rozbija obóz (namiot, w lesie szałas) i jest „dzikusem”. PHP i SQL nieuruchomione. Obóz rysuje kod (`rysOboz`) do czasu obrazu od autora.
Nie dopisywać drugiego zapisu na serwerze do szkieletu.

## Zrobione i zamknięte

- Kreator w konsoli MG dla graczy i NPC, „Postać i awatar” oraz „Reset postaci” w Kontach, rozdawanie PD doświadczonej postaci (`../kreator/OPIS.md`).
- Szablony ładowni statku do malowania: `assets/misje/szablony/`.

## Czeka na autora

- Obrazy: ładownia statku i części, podest kreatora, zwierzęta (`GRAFIKI.md`, `../istoty`).
- Próba na serwerze: PHP kreatora (`mg_kreator_otworz`), SQL 072 i `api/wyprawy.php`.
- Cztery otwarte zasady kreatora: sprzęt startowy, talenty wspólne czy wg specjalizacji, większe zobowiązanie za PD, Bith 110 PD bez darmowej rangi.
- Wartości do oceny po zagraniu: ulepszenia (2 płyty: pancerz +1, 4 skóry: próg ran +2), siła zwierząt, zasięg skradania.

## Dalej

1. Połączyć obie wersje (wyżej). 2. Wnętrze statku i scena otwarcia po obrazach. 3. Praktyka i sztuczki (rozdz. 13). 4. Wspólna gra, panorama horyzontu, dźwięk.

## Zasady pracy

- Commit po każdej zmianie, push za zgodą. Każdą zmianę nałożyć też na `D:\b0rs.pl` (`git merge-file`, są tam cudze niezapisane zmiany: `gm/mg.js`, `js/system.js`, `sw.js`).
- Zmiana plików strony: podbić `WERSJA` w `sw.js` (teraz `hololink-432`).
- Ziarna, nazwy ani tajemnicy planety nie wpisywać do repozytorium, jest publiczne.
- Próby: serwer „kreator” (port 8796) pokazuje pliki z `D:\b0rs.pl`, nie z worktree.
- `api/schema.sql` nie zawiera jeszcze migracji 153: `zbuduj.pl` zatrzymuje się na luce przed 134 (brak 133 w gałęzi).
- Skład wyprawy wybiera MG (decyzja autora): `wyprawa_zapros`, tabela `wyprawy_zaproszeni` (SQL 074, migracja 154, też jeszcze nie w `api/schema.sql`). Zabrać można każde konto, np. kapitana Imperium: na wyprawę idzie kopia karty z całym doświadczeniem (`wyprawa_karta($k, true)`), karta w grze się nie zmienia. PHP nieuruchomione.
