#!/usr/bin/env perl
# Pulpity mostka ISD z gotowych grafik (do_grafiki/gotowe_fotorealistyczne): buduje js/aplikacje/mostek_isd_tla.js.
#
#   perl narzedzia/mostek/wydruk/szablony/tla_z_grafik.pl
#
# Grafiki powstały z tych samych układów co gra (uklady_4k.json — L1–L4; uklady_4k_prowizorka.json — reszta),
# więc strefy elementów (otwory grafiki) to współrzędne z układów:
#  - 12 podwójnych (ściana: L1–L6, P1–P6): grafika 3840 × 2160, współrzędne układu wprost;
#  - 12 pojedynczych (doki: LP1–LP6, PP1–PP6) w wersji na telefon 9:19,5 (do_grafiki/renderuj_telefony.ps1):
#    grafika 2160 × 4680, z pulpitu 4K przeniesiona tak samo jak w renderuj_telefony.ps1 — górna płyta (y 270–1330)
#    i dolna (y 1370–1890) ×1,4 od x 1220, między nimi sekcja chłodzenia.
# `ramka` — obudowa pulpitu w pikselach grafiki: domyślny widok w grze to największe powiększenie, przy którym cała
# obudowa mieści się na ekranie, wyśrodkowana (js/aplikacje/mostek_isd.js). Plik graficzny może mieć dowolną
# rozdzielczość o tych proporcjach (gra rysuje go w rozmiarze W × H).
use strict;
use warnings;
use JSON::PP;
use File::Basename qw(dirname);
use File::Spec;
use Digest::MD5;

my $tu = dirname(File::Spec->rel2abs($0));
my $korzen = File::Spec->catdir($tu, '..', '..', '..', '..');
sub wczytaj_json { my ($p) = @_; open my $f, '<:raw', $p or die "$p: $!"; local $/; return decode_json(<$f>); }
my %uklady = (%{ wczytaj_json("$tu/uklady_4k.json") }, %{ wczytaj_json("$tu/uklady_4k_prowizorka.json") });

my @PODWOJNE = qw(L1 L2 L3 L4 L5 L6 P1 P2 P3 P4 P5 P6);
my @POJEDYNCZE = qw(LP1 LP2 LP3 LP4 LP5 LP6 PP1 PP2 PP3 PP4 PP5 PP6);

# Telefon 9:19,5 (renderuj_telefony.ps1: W 2160, wysokość 4680, srcX 1220, panelW 1960, skala 1,4).
my ($TW, $TH, $SRC_X, $PANEL_W, $SK) = (2160, 4680, 1220, 1960, 1.4);
my $GORA_H = int(1060 * $SK + 0.5);
my $DOL_H = int(520 * $SK + 0.5);
my $MOST_H = int($TH * 0.72 + 0.5) - $GORA_H - $DOL_H;
my $X0 = ($TW - $PANEL_W) / 2;
my $Y0 = int(($TH - ($GORA_H + $MOST_H + $DOL_H)) / 2);
my $tx = sub { $X0 + ($_[0] - $SRC_X) * $SK };
my $ty = sub { my $y = shift; $y < 1350 ? $Y0 + ($y - 270) * $SK : $Y0 + $GORA_H + $MOST_H + ($y - 1370) * $SK };
my $r1 = sub { 0 + sprintf('%.1f', $_[0]) };

sub strefa_telefonu {
    my ($s) = @_;
    if ($s->{t} eq 'circle') { return { t => 'circle', cx => $r1->($tx->($s->{cx})), cy => $r1->($ty->($s->{cy})), r => $r1->($s->{r} * $SK) }; }
    return { t => 'rect', x => $r1->($tx->($s->{x})), y => $r1->($ty->($s->{y})), w => $r1->($s->{w} * $SK), h => $r1->($s->{h} * $SK),
        rx => $r1->(($s->{rx} // 0) * $SK) };
}

# Adres grafiki z wersją (8 znaków MD5 pliku): grafika zmieniona pod tą samą nazwą (np. zamiana numerów pulpitów) nie może
# zostać w pamięci przeglądarki pod nowymi przyciskami.
sub tlo_z_wersja {
    my ($id) = @_;
    my $sciezka = 'assets/wnetrza/isd-pulpit-' . lc($id) . '.webp';
    open my $f, '<:raw', File::Spec->catfile($korzen, split m{/}, $sciezka) or die "$sciezka: $!";
    my $v = substr(Digest::MD5->new->addfile($f)->hexdigest, 0, 8);
    return "$sciezka?v=$v";
}

my %wynik;
for my $id (@PODWOJNE, @POJEDYNCZE) {
    my $u = $uklady{$id} or die "Brak układu $id\n";
    my $tel = grep { $_ eq $id } @POJEDYNCZE;
    my @el = map { +{ kod => $_->{kod}, r => $_->{r}, strefa => $tel ? strefa_telefonu($_->{strefa}) : $_->{strefa}, opis => $_->{opis} } } @{ $u->{elementy} };
    my $ramka = $tel ? { x => $X0, y => $Y0, w => $PANEL_W, h => $GORA_H + $MOST_H + $DOL_H } : { x => 500, y => 270, w => 2840, h => 1620 };
    $wynik{$id} = { nazwa => $u->{nazwa}, typ => $tel ? 'V' : 'H', tlo => tlo_z_wersja($id),
        W => $tel ? $TW : 3840, H => $tel ? $TH : 2160, ramka => $ramka, strefa => $tel ? $ramka : $u->{strefa}, elementy => \@el };
}

my $json = JSON::PP->new->utf8->canonical->indent->indent_length(1);
my $cel = File::Spec->catfile($korzen, 'js', 'aplikacje', 'mostek_isd_tla.js');
open my $o, '>:raw', $cel or die "$cel: $!";
print $o "// PLIK GENEROWANY: perl narzedzia/mostek/wydruk/szablony/tla_z_grafik.pl — nie edytuj.\n";
print $o "// Pulpity ISD z gotowych grafik: tło (obraz z przezroczystymi otworami), obudowa (`ramka` — domyślny widok:\n";
print $o "// cała obudowa na ekranie, wyśrodkowana) i strefy elementów w pikselach grafiki (W × H).\n";
print $o "// Ściana: 12 podwójnych 3840 × 2160; doki: 12 pojedynczych w wersji na telefon 2160 × 4680 (9:19,5).\n";
print $o 'export const TLA_ISD = ' . $json->encode(\%wynik) =~ s/\n\z//r . ";\n";
close $o;
printf "%s: %d pulpitów (telefon: obudowa x %d y %d %d×%d)\n", $cel, scalar keys %wynik, $X0, $Y0, $PANEL_W, $GORA_H + $MOST_H + $DOL_H;
