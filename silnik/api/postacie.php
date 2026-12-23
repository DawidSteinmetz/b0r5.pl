<?php
// Strona główna całej strony (index.html obok silnika): pergaminy myśloodsiewni pokazowych i kreatora.
// Pokazowa jest postać, której postac.json ma "pokazowa": true (do tego "opis", "ikona" i "kolejnosc" pergaminu).
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$strona = dirname(__DIR__, 2);
$lista = [];
foreach (glob($strona . '/*/postac.json') ?: [] as $f) {
    $id = basename(dirname($f));
    if (!preg_match('/^[a-z0-9_-]+$/', $id) || $id === 'silnik') continue;
    $p = json_decode((string)@file_get_contents($f), true);
    if (!is_array($p) || empty($p['pokazowa'])) continue;
    $lista[] = ['id' => $id, 'nazwa' => (string)($p['postac'] ?? $p['nazwa'] ?? $id), 'tytul' => (string)($p['nazwa'] ?? $id), 'opis' => (string)($p['opis'] ?? ''),
        'ikona' => (string)($p['ikona'] ?? ''), 'kolejnosc' => (int)($p['kolejnosc'] ?? 50)];
}
$lista[] = ['id' => 'kreator', 'nazwa' => 'Załóż własną', 'opis' => '', 'kolejnosc' => 100,
    'ikona' => '<path d="M50 14c-10 12-16 28-16 46h32c0-18-6-34-16-46z"/><path d="M50 30v52M34 60c-6 8-8 16-8 24M66 60c6 8 8 16 8 24"/><path d="M20 30l6 2M80 30l-6 2M50 6v4"/>'];
usort($lista, function ($a, $b) { return [$a['kolejnosc'], $a['nazwa']] <=> [$b['kolejnosc'], $b['nazwa']]; });
echo json_encode(['pokoje' => $lista], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
