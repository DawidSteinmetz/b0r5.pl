<?php
require_once __DIR__ . '/../../api/kreator_ubrania.php';
function sprawdz_ubrania(bool $ok): void {
    if (!$ok) throw new RuntimeException('Nieudany test rozliczenia ubrań.');
}
$w = ['gora' => 'suknia_mieszczanki_gora', 'dol' => 'suknia_mieszczanki_dol'];
$z = ubrania_rozlicz($w, null);
sprawdz_ubrania($z['koszt'] === 3000 && $z['kredyty'] === 2000);
$k = ['kredyty' => $z['kredyty'], 'ubrania' => $z['ubrania'], 'awatar' => $w];
sprawdz_ubrania(ubrania_rozlicz($w, $k)['koszt'] === 0);
try {
    ubrania_rozlicz(['gora' => 'suknia_balowa_gora', 'dol' => 'suknia_balowa_dol'], $k);
    throw new RuntimeException('Zakup ponad saldo został przyjęty.');
} catch (DomainException $e) {}
try {
    ubrania_rozlicz(['caly' => 'nieznany'], $k);
    throw new RuntimeException('Nieznane ubranie zostało przyjęte.');
} catch (DomainException $e) {}
echo "Rozliczenia serwera poprawne.\n";
