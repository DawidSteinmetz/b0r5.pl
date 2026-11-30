<?php
// Nieodkryte planety questów (narzedzia/planety/MECHANIKA.md 25, migracja 125). Tylko gra właściwa.
//
// Quest z nową, nieodkrytą planetą od razu zapisuje cały jej układ w mapa_planety: miejsce, gwiazdę, orbitę i podstawowe
// dane. W questy_planety jest powiązanie questa z planetą i jej ziarno. Obraz liczy z ziarna dopiero przeglądarka.
// Do odkrycia układ ma kategorię „nieodkryta” (tryb „mg”) i losową nazwę, a ruch flot i okno go pomijają. Gwiazda
// zachowuje się więc jak każda inna nieskatalogowana. Skatalogowanie jej skokiem floty odkrywa układ (uklad_utworz).

declare(strict_types=1);

function questy_planety_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT ziarno FROM questy_planety LIMIT 0');
            $q = polaczenie_bazy()->prepare('SELECT 1 FROM planety_kategorie WHERE kod=?');
            $q->execute([PLANETA_NIEODKRYTA]);
            $jest = (bool) $q->fetchColumn() && uklady_dostepne();
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function quest_ma_planete(string $quest): bool
{
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM questy_planety WHERE quest=? LIMIT 1');
    $q->execute([$quest]);
    return (bool) $q->fetchColumn();
}

// Zapisuje planetę $nr gwiazdy $g (z gt_gwiazda) jako planetę questa, razem z całym układem. Ponowne wywołanie niczego
// nie zmienia. Gwiazda już skatalogowana ma układ odkryty. Nowy quest woła to w tej samej transakcji co swój zapis.
function quest_planeta_utworz(string $quest, array $g, int $nr): void
{
    if (!questy_planety_dostepne() || quest_ma_planete($quest)) return;
    if ($nr < 0 || $nr >= $g['planety']) throw new InvalidArgumentException('Ta gwiazda nie ma planety o tym numerze.');
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT 1 FROM gwiazdy_katalog WHERE wersja=? AND tx=? AND ty=? AND nr=?');
    $q->execute([GT_WERSJA, $g['tx'], $g['ty'], $g['i']]);
    uklad_utworz($g, (bool) $q->fetchColumn());
    $db->prepare('INSERT IGNORE INTO questy_planety (quest, planeta_id, ziarno, utworzono_utc) VALUES (?, ?, ?, UTC_TIMESTAMP())')
        ->execute([$quest, uklad_planeta_id($g['tx'], $g['ty'], $g['i'], $nr), gt_ziarno_planety($g, $nr)]);
}

// Czy planeta należy do układu questa, którego nikt jeszcze nie odkrył.
function uklad_nieodkryty(int $planetaId): bool
{
    if (!uklad_z_szumu($planetaId) || !widocznosc_kategorie_dostepne()) return false;
    $q = polaczenie_bazy()->prepare('SELECT kategoria FROM mapa_planety WHERE id=?');
    $q->execute([$planetaId]);
    return $q->fetchColumn() === PLANETA_NIEODKRYTA;
}

// Quest wraku Jedi zaczyna się od modułu nasłuchu: wtedy wrak i jego planeta muszą już być w bazie. Błąd trafia do dziennika.
function quest_wrak_zapewnij(): void
{
    try { if (questy_planety_dostepne() && !quest_ma_planete('jedi_zephyria')) wrak_jedi(); }
    catch (Throwable $e) { dziennik_bledow('planeta questa: ' . $e->getMessage()); }
}
