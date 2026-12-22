<?php
declare(strict_types=1);
require_once __DIR__ . '/../../api/holonet_redakcja.php';

foreach (array_keys(HN_SZABLONY) as $kat) {
    if (count(HN_WARIANTY[$kat] ?? []) !== 12) throw new RuntimeException("Liczba wariantów: $kat");
    $tresci = [];
    for ($i = 0; $i < 12; ++$i) {
        $d = ['p' => 'Tatooine', 'n' => 'Ruda żelaza', 'towar' => 'ruda_zelaza',
            'v' => '12', 'old' => '10', 'pct' => '20', '_wariant' => $i];
        $wynik = hn_tekst($kat, $d, $i);
        foreach (['basic', 'hune'] as $jezyk) {
            $w = $wynik[$jezyk];
            if (preg_match('/\{[a-z]+\}/', $w['tytul'] . $w['tresc'])) throw new RuntimeException("Nieuzupełniony wzór: $kat/$i");
            if (implode('', array_column($w['tresc_fragmenty'], 'tekst')) !== $w['tresc'])
                throw new RuntimeException("Fragmenty: $kat/$i/$jezyk");
        }
        $tresci[$wynik['hune']['tresc']] = true;
    }
    if (count($tresci) !== 12) throw new RuntimeException("Powtórzenia: $kat");
}
echo "OK: 12 kategorii po 12 wariantów, obie wersje językowe.\n";
