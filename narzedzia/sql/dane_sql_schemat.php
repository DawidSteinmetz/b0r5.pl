<?php
// Schemat tabel danych aplikacji z api/dane_sql_specy.php (CREATE TABLE IF NOT EXISTS) — do migracji.
//   php narzedzia/sql/dane_sql_schemat.php > plik.sql

declare(strict_types=1);

require __DIR__ . '/../../api/dane_sql_specy.php';

function schemat_tabele(array $spec, array &$w): void
{
    if (isset($spec['t'])) $w[$spec['t']] = $spec;
    foreach ($spec['dzieci'] ?? [] as $d) schemat_tabele($d, $w);
    if (isset($spec['el'])) schemat_tabele($spec['el'], $w);
}

function schemat_typ(string $typ): string
{
    return match ($typ[0]) {
        's' => 'VARCHAR(255) NULL',
        't' => 'MEDIUMTEXT NULL',
        'i' => 'BIGINT NULL',
        'f' => 'DOUBLE NULL',
        'b' => 'TINYINT(1) NULL',
    };
}

$tabele = [];
foreach (DSQL_DOKUMENTY + DSQL_DOKUMENTY_NUMEROWANE as $spec) schemat_tabele($spec, $tabele);

$sql = [];
foreach ($tabele as $t => $spec) {
    $kol = ["  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT ''",
        "  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL",
        '  `_nr` INT NOT NULL DEFAULT 0'];
    if (isset($spec['skalar'])) $kol[] = '  `wartosc` ' . schemat_typ($spec['skalar']);
    foreach ($spec['k'] ?? [] as $pole => $typ) $kol[] = "  `{$pole}` " . schemat_typ($typ);
    $kol[] = '  PRIMARY KEY (`_rodzic`, `_klucz`)';
    $kol[] = "  KEY `ix_{$t}_nr` (`_rodzic`, `_nr`)";
    $sql[] = "CREATE TABLE IF NOT EXISTS `{$t}` (\n" . implode(",\n", $kol) . "\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";
}
echo implode("\n\n", $sql), "\n";
