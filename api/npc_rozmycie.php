<?php
// Rozmywanie pamięci NPC z czasem (narzedzia/npc/PROJEKT.md, sekcja 2a; SQL 085). Krok crona 'npc' (api/cron.php).
// Pełny zapis rozmowy (npc_rozmowy_zapis.zapis) zostaje na zawsze; zmienia się tylko kolumna pamiec, czyli to, co NPC
// z tej rozmowy pamięta. Wiek liczony w czasie gry (czas_teraz, w instancji jej zegar):
//   0 tego samego dnia — dialog prawie dosłownie
//   1 po dniu          — streszczenie 2–4 zdania (model AI, bez AI serwer)
//   2 po tygodniu      — jedno zdanie z najważniejszym (model AI, bez AI serwer)
//   3 po miesiącu      — ogólnik bez konkretów (serwer)
//   4 po roku          — tylko to, że rozmowa była (serwer)
// Każdy przebieg rozmywa najwyżej NPC_ROZMYCIE_NA_RAZ wpisów, każdy o jeden poziom naraz w górę (pomijane poziomy
// przechodzi w kolejnych przebiegach), więc zaległości nie zjadają dziennego limitu AI.

declare(strict_types=1);

const NPC_ROZMYCIE_PROGI = [1 => 86400, 2 => 7 * 86400, 3 => 30 * 86400, 4 => 365 * 86400];
const NPC_ROZMYCIE_NA_RAZ = 12;
const NPC_ROZMYCIE_JAK = [
    1 => ['ile' => 'doby', 'jak' => 'Streszczenie w 2–4 zdaniach: o co pytał droid, co mu powiedział{eś|aś} (imiona i miejsca zostają), jak się rozstaliście. Bez dosłownych cytatów.'],
    2 => ['ile' => 'tygodnia', 'jak' => 'Jedno zdanie: najważniejsze, o co chodziło w rozmowie. Szczegóły (dokładne miejsca, liczby) się zacierają.'],
];

function npc_rozmycie_poziom(int $wiek): int
{
    $p = 0;
    foreach (NPC_ROZMYCIE_PROGI as $poz => $s) if ($wiek >= $s) $p = $poz;
    return $p;
}

// Wersja serwera (bez AI): coraz krótsza.
function npc_rozmycie_serwer(string $pamiec, int $poziom, string $kto): string
{
    $zdania = preg_split('/(?<=[.!?…])\s+|\n+/u', trim($pamiec), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    $zdania = array_values(array_filter(array_map(fn($z) => trim(preg_replace('/^(Droid|Ty):\s*/u', '', $z)), $zdania), fn($z) => $z !== ''));
    return match ($poziom) {
        1 => 'Pamiętasz z rozmowy: ' . implode(' ', array_slice($zdania, 0, 4)),
        2 => 'Pamiętasz mniej więcej: ' . ($zdania[0] ?? 'rozmowę z droidem.'),
        3 => 'Rozmawiał{eś|aś} kiedyś z droidem śledczym; pytał o kogoś ze sprawy, szczegółów już nie pamiętasz.',
        default => 'Kiedyś zaczepił cię droid śledczy. Nie pamiętasz, o co chodziło.',
    };
}

function npc_rozmyj(PDO $db, int $ile = NPC_ROZMYCIE_NA_RAZ): int
{
    try { $db->query('SELECT 1 FROM npc_rozmowy_zapis LIMIT 0'); } catch (Throwable $e) { return 0; }   // bez SQL 085
    $teraz = czas_teraz();
    // Kandydaci: wpis młodszy poziomem, niż wynika z wieku (najstarsze progi najpierw).
    $q = $db->prepare('SELECT id, gra, osoba, osoba_opis, kiedy_gry, pamiec, rozmycie FROM npc_rozmowy_zapis
        WHERE rozmycie < 4 AND kiedy_gry <= ? ORDER BY rozmycie, kiedy_gry LIMIT 200');
    $q->execute([$teraz - NPC_ROZMYCIE_PROGI[1]]);
    $zrobione = 0;
    $zapisz = $db->prepare('UPDATE npc_rozmowy_zapis SET pamiec = ?, rozmycie = ?, rozmyto_utc = UTC_TIMESTAMP() WHERE id = ? AND rozmycie = ?');
    foreach ($q->fetchAll() as $w) {
        if ($zrobione >= $ile) break;
        $cel = npc_rozmycie_poziom($teraz - (int) $w['kiedy_gry']);
        if ($cel <= (int) $w['rozmycie']) continue;
        $nowy = (int) $w['rozmycie'] + 1;
        $kto = trim(explode('·', (string) $w['osoba_opis'])[0]);
        $plec = 'm';
        if ($w['gra'] === 'sledztwa' && (int) $w['osoba'] > 0) {
            $p = $db->prepare('SELECT plec FROM sledztwo_postacie WHERE id = ?');
            $p->execute([(int) $w['osoba']]);
            $plec = $p->fetchColumn() === 'k' ? 'k' : 'm';
        }
        $tekst = npc_rozmycie_serwer((string) $w['pamiec'], $nowy, $kto);
        if (isset(NPC_ROZMYCIE_JAK[$nowy]) && function_exists('ai_wywolaj')) {
            try {
                $o = ai_wywolaj('npc_rozmycie', ['npc' => ['imie' => $kto ?: 'rozmówca'],
                    'rozmycie' => ['ile' => NPC_ROZMYCIE_JAK[$nowy]['ile'], 'jak' => preg_replace_callback('/\{([^{}|]*)\|([^{}|]*)\}/u', fn($m) => $plec === 'k' ? $m[2] : $m[1], NPC_ROZMYCIE_JAK[$nowy]['jak'])],
                    'pamiec' => ['dotad' => trim((string) $w['pamiec']) ?: '(pusto)']]);
                if (trim((string) ($o['pamiec'] ?? '')) !== '') $tekst = trim((string) $o['pamiec']);
            } catch (Throwable $e) { /* wersja serwera */ }
        }
        $tekst = preg_replace_callback('/\{([^{}|]*)\|([^{}|]*)\}/u', fn($m) => $plec === 'k' ? $m[2] : $m[1], $tekst);
        $zapisz->execute([mb_substr($tekst, 0, 1500), $nowy, (int) $w['id'], (int) $w['rozmycie']]);
        $zrobione++;
    }
    return $zrobione;
}
