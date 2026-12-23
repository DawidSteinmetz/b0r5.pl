<?php
// Stary adres skrzynki Henryka (https://b0r5.pl/_/api/poczta_odbierz.php), zapisany w ustawieniach poczty innych domów.
// Cała obsługa jest w silniku; nowy adres to silnik/api/poczta_odbierz.php?postac=henryk
define('KORZEN', dirname(__DIR__, 2) . '/henryk');
require dirname(__DIR__, 2) . '/silnik/api/poczta_odbierz.php';
