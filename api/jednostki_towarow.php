<?php
declare(strict_types=1);

// Rozliczenia transportu pozostają oparte o masę. Jeden śmigacz zajmuje
// w ładowni równowartość jednej tony, więc dotychczasowe ceny i zapasy zachowują wartość.
function towar_jednostka(string $kod): string
{
    return $kod === 'smigacze' ? 'szt' : 't';
}

function towar_ilosc_opis(string $kod, float $ilosc): string
{
    return number_format($ilosc, towar_jednostka($kod) === 'szt' ? 0 : 1, ',', ' ') . ' ' . towar_jednostka($kod);
}
