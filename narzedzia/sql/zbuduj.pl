#!/usr/bin/env perl
# Odpowiednik narzedzia/sql/zbuduj.js dla maszyn bez Node (np. Git Bash na Windows: perl jest w zestawie).
# Składa api/schema.sql z migracji api/migracje/NNN_*.sql (publiczna mapa api/mapa_seed.sql zaraz po 001).
# Wynik ma być bajt w bajt taki sam jak z zbuduj.js.
#
#   perl narzedzia/sql/zbuduj.pl            buduje api/schema.sql
#   perl narzedzia/sql/zbuduj.pl --sprawdz  kod 1, jeśli api/schema.sql jest nieaktualny
use strict;
use warnings;
use File::Basename qw(dirname);
use File::Spec;
use Cwd qw(abs_path);

my $korzen = abs_path(File::Spec->catdir(dirname(abs_path($0)), '..', '..'));
my $migracje = "$korzen/api/migracje";
my $cel = "$korzen/api/schema.sql";

opendir(my $d, $migracje) or die "Brak $migracje\n";
my @pliki = sort grep { /^\d{3}_.+\.sql$/ } readdir($d);
closedir($d);
my @numery = map { 0 + substr($_, 0, 3) } @pliki;
for my $i (0 .. $#numery) {
    my $poprzedni = $i ? $numery[$i - 1] : 0;
    my $n = $numery[$i];
    die sprintf("Luka w numeracji migracji przy %s (oczekiwano %03d).\n", $pliki[$i], $poprzedni + 1)
        if $n != $poprzedni && $n != $poprzedni + 1;
}
my ($wersjaMax) = sort { $b <=> $a } @numery;

sub czytaj {
    my ($p) = @_;
    open(my $f, '<:raw', $p) or die "Nie mogę czytać $p\n";
    local $/;
    my $t = <$f>;
    close($f);
    return $t;
}

my $naglowek = join("\n",
    '-- HOLOLINK — pełny schemat bazy dla NOWEJ, PUSTEJ bazy (MySQL 8.0.16+ / MariaDB 10.6+).',
    '-- PLIK WYNIKOWY: nie edytuj. Zmiany schematu dopisuj jako nową migrację w api/migracje/',
    '-- i przebuduj: node narzedzia/sql/zbuduj.js',
    '-- Działającą bazę aktualizuj pojedynczymi migracjami, nie tym plikiem.',
    sprintf('-- Zawiera migracje 001–%03d oraz publiczną mapę (api/mapa_seed.sql) zaraz po 001.', $wersjaMax),
    '-- Prywatnych paczek danych (archiwum/sql/, poza gitem) tu nie ma — importuje się je osobno.',
    '');

my @czesci;
for my $f (@pliki) {
    push @czesci, ["migracje/$f", "$migracje/$f"];
    push @czesci, ['mapa_seed.sql', "$korzen/api/mapa_seed.sql"] if $f =~ /^001_/;
}
my $tresc = $naglowek;
my $kreska = '=' x 69;
for my $c (@czesci) {
    my $sql = czytaj($c->[1]);
    $sql =~ s/^\xEF\xBB\xBF//;
    $sql =~ s/\r\n/\n/g;
    $sql =~ s/^USE\s+\S+;\n//mg;
    $sql =~ s/\s+\z//;
    $tresc .= "\n-- $kreska\n-- $c->[0]\n-- $kreska\n\n$sql\n";
}

if (grep { $_ eq '--sprawdz' } @ARGV) {
    my $obecny = -e $cel ? czytaj($cel) : '';
    $obecny =~ s/\r\n/\n/g;
    if ($obecny ne $tresc) {
        print STDERR "api/schema.sql jest nieaktualny. Uruchom: perl narzedzia/sql/zbuduj.pl\n";
        exit 1;
    }
    printf "api/schema.sql aktualny (%d plików migracji, wersje 001–%d).\n", scalar(@pliki), $wersjaMax;
} else {
    open(my $o, '>:raw', $cel) or die "Nie mogę zapisać $cel\n";
    print $o $tresc;
    close($o);
    printf "Zapisano api/schema.sql z %d plików migracji (wersje 001–%d).\n", scalar(@pliki), $wersjaMax;
}
