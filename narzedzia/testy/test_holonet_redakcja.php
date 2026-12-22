<?php
declare(strict_types=1);
require_once __DIR__ . '/../../api/holonet_redakcja.php';

if (count(HN_SZABLONY) !== 12) throw new RuntimeException('Oczekiwano 12 kategorii.');
foreach (array_keys(HN_SZABLONY) as $kategoria) {
    $tekst = hn_tekst($kategoria, ['n' => 'Towar', 'p' => 'Kuat', 'v' => 12, 'old' => 10, 'pct' => 20]);
    foreach (['basic', 'hune'] as $jezyk) {
        foreach (['tytul', 'tresc'] as $pole) {
            $wartosc = $tekst[$jezyk][$pole] ?? '';
            if ($wartosc === '' || preg_match('/\{[a-z]+\}/', $wartosc))
                throw new RuntimeException("Niepełny szablon: {$kategoria}/{$jezyk}/{$pole}");
        }
    }
}
echo "12 kategorii, oba języki: OK\n";
