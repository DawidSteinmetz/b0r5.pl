<?php
// Cennik i rozliczenie ubrań. Źródłem salda i zakupów jest zapisana karta.
function ubrania_cennik(): array
{
    static $c = null;
    if ($c === null) {
        $d = json_decode(file_get_contents(__DIR__ . '/../js/rdzen/cennik_ubran.json'), true, 512, JSON_THROW_ON_ERROR);
        $c = ['start' => (int) $d['start'], 'ceny' => []];
        foreach ($d['grupy'] as $g) foreach ($g['ids'] as $id) $c['ceny'][$id] = (int) $g['cena'];
    }
    return $c;
}
function ubrania_czesci(array $w): array
{
    $rdzen = fn($s) => preg_replace('/_(gora|dol)$/', '', (string) $s);
    if (!empty($w['caly'])) return [['caly', $rdzen($w['caly']), 100]];
    return [['gora', $rdzen($w['gora'] ?? ''), 60], ['dol', $rdzen($w['dol'] ?? ''), 40]];
}
function ubrania_portfel(?array $k): array
{
    $c = ubrania_cennik();
    $ma = $k['ubrania'] ?? null;
    // Starsza karta zachowuje dotychczas założone ubrania.
    if (!is_array($ma)) {
        $ma = [];
        if (!empty($k['awatar'])) foreach (ubrania_czesci($k['awatar']) as [$czesc, $id]) {
            if (isset($c['ceny'][$id])) $ma[] = "$czesc:$id";
        }
    }
    return ['kredyty' => max(0, (int) ($k['kredyty'] ?? $c['start'])), 'posiadane' => array_values(array_filter($ma, 'is_string'))];
}
function ubrania_rozlicz(array $w, ?array $k): array
{
    $c = ubrania_cennik(); $p = ubrania_portfel($k); $koszt = 0;
    foreach (ubrania_czesci($w) as [$czesc, $id, $udzial]) {
        if (!isset($c['ceny'][$id])) throw new DomainException('Tego ubrania nie ma w cenniku.');
        $klucz = "$czesc:$id";
        if (!in_array($klucz, $p['posiadane'], true)) {
            $koszt += (int) round($c['ceny'][$id] * $udzial / 100);
            $p['posiadane'][] = $klucz;
        }
    }
    if ($koszt > $p['kredyty']) throw new DomainException('Za mało kredytów na wybrane ubranie.');
    $p['kredyty'] -= $koszt;
    return ['kredyty' => $p['kredyty'], 'ubrania' => $p['posiadane'], 'koszt' => $koszt];
}
