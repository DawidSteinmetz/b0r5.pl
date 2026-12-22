<?php
// Odkryte układy gwiazd szumu jako układy w bazie (narzedzia/planety/MECHANIKA.md 23, migracja 123). Tylko gra właściwa.
//
// Skatalogowana gwiazda z dzikimi planetami dostaje wiersze w mapa_planety w kategorii „odkryta” (tryb „wiedza”,
// api/widocznosc.php). Na mapie widzą ją więc tylko MG i konta z wpisem w planety_wiedza. Konto, którego jednostka tam
// była, dodaje układ do swojej mapy samo. Gwiazda bez planet zostaje w gwiazdy_katalog (w mapa_planety każdy wiersz to planeta).
// Okno okrętu bierze gwiazdy w zasięgu czujników z gwiazdy_katalog (api/sceny.php), więc nie widać, które mają planety.
//
//   POST api/?a=uklad_dodaj {gwiazda}   → {dodano}: układ o tym oznaczeniu na mapie konta

declare(strict_types=1);

const UKLAD_KATEGORIA = 'odkryta';
const UKLAD_ID_OD = 1000000000;       // id planet z gwiazd szumu: stałe, wyliczone z miejsca gwiazdy w katalogu
const UKLAD_TOLERANCJA_PC = 0.08;     // mapa_planety zaokrągla współrzędne do 0,1 pc

function uklady_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $q = polaczenie_bazy()->prepare('SELECT 1 FROM planety_kategorie WHERE kod=?');
            $q->execute([UKLAD_KATEGORIA]);
            $jest = (bool) $q->fetchColumn() && odkrycia_dostepne() && widocznosc_kategorie_dostepne();
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function uklad_z_szumu(int $planetaId): bool
{
    return $planetaId >= UKLAD_ID_OD;
}

function uklad_planeta_id(int $tx, int $ty, int $nr, int $planeta): int
{
    return UKLAD_ID_OD + (($ty * GT_TX + $tx) * 10000 + $nr) * 2 + $planeta;
}

// Tworzy planety gwiazdy $g (z gt_gwiazda) w mapa_planety. Ponowne wywołanie zmienia tylko jedno: $odkryty = true
// odkrywa układ questa (prawdziwa nazwa i kategoria „odkryta”). $odkryty = false tworzy układ questa, którego nikt
// jeszcze nie zna: z losową nazwą, bo prawdziwą można wyliczyć z ziarna (api/planety_questy.php).
function uklad_utworz(array $g, bool $odkryty = true): void
{
    if (!uklady_dostepne() || !$g['planety']) return;
    $db = polaczenie_bazy();
    $jest = $db->prepare('SELECT kategoria FROM mapa_planety WHERE id=?');
    $nazwaZajeta = $db->prepare('SELECT 1 FROM mapa_planety WHERE nazwa=? AND id<>?');
    $region = null;
    for ($n = 0; $n < $g['planety']; $n++) {
        $id = uklad_planeta_id($g['tx'], $g['ty'], $g['i'], $n);
        $p = planeta_parametry(gt_ziarno_planety($g, $n));
        $nazwa = $p['nazwa'];
        $nazwaZajeta->execute([$nazwa, $id]);
        if ($nazwaZajeta->fetchColumn()) $nazwa .= ' · ' . $g['oznaczenie'];      // nazwa na mapie musi być jedyna
        $jest->execute([$id]);
        $kategoria = $jest->fetchColumn();
        if ($kategoria !== false) {
            if ($odkryty && $kategoria === PLANETA_NIEODKRYTA) {
                widocznosc_zmieniona(); // api/widocznosc.php: pamięć ukrytych planet od nowa
                $db->prepare('UPDATE mapa_planety SET nazwa=?, kategoria=? WHERE id=? AND kategoria=?')
                    ->execute([$nazwa, UKLAD_KATEGORIA, $id, PLANETA_NIEODKRYTA]);
                ksiezyce_jako_ciala($id);                    // odkryty układ questa: księżyce z prawdziwą nazwą planety
            } elseif ($kategoria !== PLANETA_NIEODKRYTA && uklad_ksiezyce_brakuja($id)) {
                ksiezyce_jako_ciala($id);                    // układ sprzed migracji 132: księżyce jako cele lotu i orbity
            }
            continue;
        }
        if ($region === null) {                          // region jak najbliższa planeta z map galaktyki
            $q = $db->prepare('SELECT region FROM mapa_planety WHERE id < ? ORDER BY POW(x-?,2)+POW(y-?,2) LIMIT 1');
            $q->execute([UKLAD_ID_OD, $g['x'], $g['y']]);
            $region = (int) ($q->fetchColumn() ?: 0);
        }
        // Druga planeta krąży dalej od gwiazdy; rok z prawa Keplera (masa gwiazdy z jej mocy).
        $moc = max(0.0001, (float) astro_gwiazda($g['klasa'], 0, $nazwa)['moc']);
        $orbita = round(sqrt($moc) * (1 + 0.4 * $n), 4);
        $rok = round(max(2.0, 365.25 * $orbita ** 1.5 / sqrt($moc ** 0.29)), 2);
        $zagniezdzona = $db->inTransaction();
        if (!$zagniezdzona) $db->beginTransaction();
        try {
            widocznosc_zmieniona(); // nowy układ (także nieodkryty): pamięć ukrytych planet od nowa
            $db->prepare('INSERT IGNORE INTO mapa_planety (id, nazwa, region, x, y, grawitacja, slonca, ksiezyce, doba, rok, srednica, kategoria)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([$id, $odkryty ? $nazwa : 'Nieodkryta ' . bin2hex(random_bytes(6)), $region, round((float) $g['x'], 1), round((float) $g['y'], 1),
                round($p['srednica'] / 12742, 3), $g['towarzysz'] ? 2 : 1, $p['ksiezyce'], $p['doba'], $rok, $p['srednica'], $odkryty ? UKLAD_KATEGORIA : PLANETA_NIEODKRYTA]);
            $jest->execute([$id]);
            if ($jest->fetchColumn()) {
                $db->prepare('INSERT IGNORE INTO planety_cykle (planeta_id, doba_h, rok_dni, promien_orbity_au, srednica_km, gwiazda_typ) VALUES (?, ?, ?, ?, ?, ?)')
                    ->execute([$id, $p['doba'], $rok, $orbita, $p['srednica'], $g['klasa']]);
                // Z okna każda wygląda jak wodna planeta (ląd to zawsze najwyżej ok. 1/3): terenu nie zdradza przed skanem.
                if (tabela_sql_dostepna('planety_gry')) {
                    $db->prepare("INSERT IGNORE INTO planety_gry (planeta_id, typ_planety) VALUES (?, 'oceaniczna')")->execute([$id]);
                }
                ksiezyce_jako_ciala($id);                    // księżyce jako cele lotu i orbity (migracja 132)
            }
            if (!$zagniezdzona) $db->commit();
        } catch (Throwable $e) {
            if (!$zagniezdzona && $db->inTransaction()) $db->rollBack();
            throw $e;
        }
    }
}

// Czy planeta ma księżyce, z których żaden nie jest jeszcze ciałem mapy (wiersz planety_cykle z planetą macierzystą).
function uklad_ksiezyce_brakuja(int $id): bool
{
    if (!tabela_sql_dostepna('planety_cykle')) return false;
    $q = polaczenie_bazy()->prepare('SELECT p.ksiezyce > 0 AND NOT EXISTS (SELECT 1 FROM planety_cykle c WHERE c.macierz_planeta_id = p.id)
        FROM mapa_planety p WHERE p.id = ?');
    $q->execute([$id]);
    return (bool) $q->fetchColumn();
}

// Jak uklad_utworz, ale błąd trafia tylko do dziennika (wołane przy ruchu floty i karcie gwiazdy).
function uklad_utworz_cicho(array $g): void
{
    try { uklad_utworz($g); }
    catch (Throwable $e) { dziennik_bledow('układ w bazie: ' . $e->getMessage()); }
}

// Czy jednostka, do której konto ma dostęp, skatalogowała tę gwiazdę albo była przy niej (dziennik czujników).
function uklad_odwiedzony(string $login, array $k): bool
{
    $login = mb_strtolower(trim($login));
    if ($login === '') return false;
    $db = polaczenie_bazy();
    if ($k['odkryl_obiekt_id'] !== null) {
        $q = $db->prepare('SELECT 1 FROM mapa_obiekty_dostep WHERE obiekt_id=? AND LOWER(konto_login)=? LIMIT 1');
        $q->execute([(int) $k['odkryl_obiekt_id'], $login]);
        if ($q->fetchColumn()) return true;
    }
    if (!function_exists('nasluch_dostepny') || !nasluch_dostepny()) return false;
    $t = UKLAD_TOLERANCJA_PC;
    $q = $db->prepare("SELECT 1 FROM czujniki_odkrycia c JOIN mapa_obiekty_dostep d ON d.obiekt_id=c.obiekt_id
        WHERE LOWER(d.konto_login)=? AND c.rodzaj IN ('gwiazda','planeta') AND c.x BETWEEN ? AND ? AND c.y BETWEEN ? AND ? LIMIT 1");
    $q->execute([$login, (float) $k['x'] - $t, (float) $k['x'] + $t, (float) $k['y'] - $t, (float) $k['y'] + $t]);
    return (bool) $q->fetchColumn();
}

// Stan układu na mapie konta: {jest, mozna}; null, gdy gwiazda nie ma planet albo brak migracji 123.
function uklad_stan_mapy(array $u, array $k): ?array
{
    if (!uklady_dostepne() || !(int) $k['planety']) return null;
    $jest = true;
    for ($n = 0; $n < (int) $k['planety']; $n++) {
        if (!planeta_widoczna_dla(uklad_planeta_id((int) $k['tx'], (int) $k['ty'], (int) $k['nr'], $n), $u)) $jest = false;
    }
    return ['jest' => $jest, 'mozna' => !$jest && !widocznosc_jest_mg($u) && uklad_odwiedzony((string) $u['login'], $k)];
}

function obsluz_uklady(string $akcja, bool $post): void
{
    if ($akcja !== 'uklad_dodaj') return;
    if (!$post) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if (!katalog_dostepny() || !uklady_dostepne()) blad('Zaimportuj SQL/hololink/031_odkryte_uklady.sql.', 503);
    $q = polaczenie_bazy()->prepare('SELECT tx, ty, nr, x, y, planety, odkryl_obiekt_id FROM gwiazdy_katalog WHERE wersja=? AND oznaczenie=? LIMIT 1');
    $q->execute([GT_WERSJA, pole('gwiazda', 40)]);
    $k = $q->fetch(PDO::FETCH_ASSOC);
    // Ten sam komunikat dla gwiazdy nieznanej i nieodwiedzonej: nie zdradza, co jest w katalogu.
    if (!$k || (!widocznosc_jest_mg($u) && !uklad_odwiedzony((string) $u['login'], $k))) blad('Twoja jednostka nie skatalogowała tej gwiazdy.', 403);
    if (!(int) $k['planety']) blad('Ta gwiazda nie ma planet, których pozycję można zapisać na mapie.');
    $g = gt_gwiazda((int) $k['tx'], (int) $k['ty'], (int) $k['nr']);
    uklad_utworz($g);
    $dodano = 0;
    for ($n = 0; $n < $g['planety']; $n++) {
        if (wiedza_nadaj((string) $u['login'], uklad_planeta_id($g['tx'], $g['ty'], $g['i'], $n), 'odkrycie')) $dodano++;
    }
    odpowiedz(['dodano' => $dodano]);
}
