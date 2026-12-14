# Misje planetarne: przekazanie wątku (14|12|16)

Gałąź `claude/misje-planetarne`, worktree `D:\b0rs-misje`. Zawiera też całe `claude/postacie-skala` (kreator, stroje premium, garderoba).
Niewypchnięta na GitHuba i niescalona z `main`. Projekt i ustalenia autora: `PROJEKT.md` (rozdz. 11 rozstrzygnięcia, 16 szkielet), grafiki: `GRAFIKI.md`.

## Są dwie wersje wyprawy, trzeba je połączyć

| | Etapy 1 i 2 | Szkielet `misje/` |
|---|---|---|
| Wejście | aplikacja „Wyprawa” (`js/aplikacje/wyprawa.js`), strona planety z `?misja=1` | `misje/index.html` |
| Planeta | prawdziwy silnik planet | próbny teren z szumu |
| Zapis | `api/wyprawy.php`, `SQL/hololink/072_wyprawy.sql` | tylko przeglądarka |
| Ma | postać, sprzęt, magazynki, złoża i kompan na serwerze | skradanie, lornetka, trzy zachowania zwierząt, łączenie kryształów, ulepszenia z łupu, dotyk |
| Sprawdzone | klient na atrapie `atrapa_proba.js`; PHP i SQL nieuruchomione | w przeglądarce, nie na telefonie |

Zalecenie: zostawić etap 2 jako podstawę, przenieść do niego ulepszenia i dotyk (skradanie i lot już przeniesione) z `misje/misja.js`, potem usunąć `misje/`.

Lot w etapie 2: `js/rdzen/misje/lot.js`, przycisk „Leć w inne miejsce” na statku. Tylko w demie. Na wspólną wyprawę trzeba jeszcze: zdarzenie `lot` w `api/wyprawy.php` (nowe `lad_x`, `lad_y`, z osobnym zapisem pierwszego lądowiska, bo od niego liczy się pierwsze złoże i puste pole 260 m: `stan.baza`), nowe miejsce statku w odpowiedzi dla reszty oraz decyzja autora, co z graczami, którzy zostali na ziemi.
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
- Zmiana plików strony: podbić `WERSJA` w `sw.js` (teraz `hololink-425`).
- Ziarna, nazwy ani tajemnicy planety nie wpisywać do repozytorium, jest publiczne.
- Próby: serwer „kreator” (port 8796) pokazuje pliki z `D:\b0rs.pl`, nie z worktree.
