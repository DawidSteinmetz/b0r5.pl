<?php
declare(strict_types=1);
require_once __DIR__ . '/../../api/holonet_specjalne.php';

if (count(HN_START) < 12 || count(HN_ROK) < 12) throw new RuntimeException('Za mało artykułów specjalnych.');
foreach (HN_START as [$en, $pl, $enTekst, $plTekst]) {
    foreach ([[$en, $enTekst], [$pl, $plTekst]] as [$tytul, $tresc]) {
        $w = hn_spec_tekst($tytul, $tresc, []);
        if (implode('', array_column($w['tresc_fragmenty'], 'tekst')) !== $w['tresc'])
            throw new RuntimeException('Niepoprawne fragmenty.');
    }
}
$w = hn_spec_tekst('Report', '{p}: {v} {miara_pl}', ['{p}' => 'Kuat', '{v}' => '12', '{miara_pl}' => 't na dobę']);
if (implode('', array_column($w['tresc_fragmenty'], 'tekst')) !== 'Kuat: 12 t na dobę')
    throw new RuntimeException('Niepoprawne podstawienia.');
echo "OK: wydania specjalne.\n";
