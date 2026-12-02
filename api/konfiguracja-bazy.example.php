<?php
// Skopiuj ten plik jako konfiguracja-bazy.php i wpisz dane z panelu hostingu.
// 'instancje': równoległe światy (osobne bazy z tym samym schema.sql). Konta zostają w bazie głównej.
// Klucz to kod instancji (małe litery, cyfry, _). Bez 'uzytkownik'/'haslo' — te same co baza główna.
return [
    'dsn' => 'mysql:host=mysql02.b0r5.beep.pl;dbname=hololink;charset=utf8mb4',
    'uzytkownik' => 'WPISZ_UZYTKOWNIKA_BAZY',
    'haslo' => 'WPISZ_HASLO_BAZY',
    // Klucz do api/cron.php wywoływanego przez WWW (harmonogram hostingu): długi losowy ciąg. Pusty = tylko CLI.
    'cron_klucz' => '',
    'instancje' => [
        'i1' => [
            'nazwa' => 'Od Proklamacji',
            'dsn' => 'mysql:host=WPISZ_HOST;dbname=hololink_i1;charset=utf8mb4',
            'uzytkownik' => 'WPISZ_UZYTKOWNIKA_BAZY_I1',
            'haslo' => 'WPISZ_HASLO_BAZY_I1',
        ],
    ],
];
