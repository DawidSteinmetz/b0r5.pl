#!/usr/bin/env perl
# Rysunek ISD z radaru (assets/sylwetki/isd_i.png) z naniesionymi punktami charakterystycznymi — stanowiska uzbrojenia
# i urządzeń z gry (api/migracje/075_mostek_dane_walka.sql, profil ISD_I; źródło: narzedzia/mostek/dane/uzbrojenie.py).
#
#   perl narzedzia/mostek/wydruk/isd_punkty.pl     →  narzedzia/mostek/wydruk/isd_i_punkty.svg
#
# Współrzędne punktów: długość okrętu = 1, dziób w (0, −0,5), x > 0 — prawa burta; na rysunku 584 × 1047
# piksel = (292 + x · 1047, 523,5 + y · 1047). Obraz osadzony w SVG (base64), plik działa sam.
use strict;
use warnings;
use utf8;
use File::Basename qw(dirname);
use File::Spec;
use MIME::Base64 qw(encode_base64);

my $tu = dirname(File::Spec->rel2abs($0));
my $korzen = File::Spec->catdir($tu, '..', '..', '..');
my $sql = File::Spec->catfile($korzen, 'api', 'migracje', '075_mostek_dane_walka.sql');
my $png = File::Spec->catfile($korzen, 'assets', 'sylwetki', 'isd_i.png');
my $cel = File::Spec->catfile($tu, 'isd_i_punkty.svg');

my ($W, $H) = (584, 1047);
open my $f, '<:raw', $sql or die "$sql: $!";
my @p;
while (<$f>) {
  next unless /\(\s*'ISD_I',\s*(\d+),\s*'(\w+)',\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)/;
  push @p, { nr => $1, rodzaj => $2, x => $W / 2 + $3 * $H, y => $H / 2 + $4 * $H, luk => $5, pol => $6 };
}
close $f;
die "Brak punktów ISD_I w $sql\n" unless @p;
open my $g, '<:raw', $png or die "$png: $!";
my $obraz = encode_base64(do { local $/; <$g> }, '');
close $g;

# kolory jak na rysunku od użytkownika
my %R = (
  turbolaser => ['turbolaser (wieża, łuk ±100° wokół trawersu)', '#e0201b', 9],
  jon        => ['bateria jonowa (wieża, pełny obrót)', '#5fc8f0', 8],
  oslona     => ['generator osłon (kopuła)', '#1c2f8f', 9],
  sensory    => ['radar i sensory', '#8b1a2b', 8],
  silnik     => ['silnik główny', '#f2c418', 10],
  pd         => ['działko obrony punktowej (60, po 30 na burtę)', '#e0201b', 3],
);
my @kol = qw(turbolaser jon oslona sensory silnik pd);
my %ile; $ile{$_->{rodzaj}}++ for @p;

my $LEG = 420;
my $svg = sprintf('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="%d" height="%d" viewBox="0 0 %d %d" font-family="Arial, sans-serif">',
  $W + $LEG, $H, $W + $LEG, $H);
$svg .= sprintf('<rect width="%d" height="%d" fill="#ffffff"/>', $W + $LEG, $H);
$svg .= sprintf('<image x="0" y="0" width="%d" height="%d" xlink:href="data:image/png;base64,%s"/>', $W, $H, $obraz);
# obrona punktowa: linia wzdłuż krawędzi + kropki
for my $r (qw(pd silnik sensory oslona jon turbolaser)) {
  for my $q (grep { $_->{rodzaj} eq $r } @p) {
    my ($n, $k, $rr) = @{ $R{$r} };
    $svg .= sprintf('<circle cx="%.1f" cy="%.1f" r="%d" fill="%s" stroke="#000" stroke-width="%s"/>', $q->{x}, $q->{y}, $rr, $k, $r eq 'pd' ? '0.6' : '1.5');
    next if $r eq 'pd';
    # numer obok punktu: na zewnątrz od osi okrętu
    my $dx = $q->{x} < $W / 2 - 1 ? -1 : $q->{x} > $W / 2 + 1 ? 1 : 0;
    my ($tx, $ty, $kotw) = $dx ? ($q->{x} + $dx * ($rr + 4), $q->{y} + 4, $dx < 0 ? 'end' : 'start') : ($q->{x}, $q->{y} - $rr - 4, 'middle');
    $tx = $q->{x} + 12 if !$dx && $r eq 'sensory' && $q->{y} > $H / 2;   # sensory przy wieży — numer w bok (nad nim kopuły)
    $kotw = 'start' if !$dx && $r eq 'sensory' && $q->{y} > $H / 2;
    $ty = $q->{y} + 4 if !$dx && $r eq 'sensory' && $q->{y} > $H / 2;
    if ($r eq "silnik" && !$dx) { ($tx, $ty, $kotw) = ($q->{x} + $rr + 4, $q->{y} - 4, "start"); }
    $svg .= sprintf('<text x="%.1f" y="%.1f" font-size="13" font-weight="bold" text-anchor="%s" fill="#000" stroke="#fff" stroke-width="3" paint-order="stroke">%d</text>',
      $tx, $ty, $kotw, $q->{nr});
  }
}
# legenda
my $x0 = $W + 20;
my $y = 40;
$svg .= sprintf('<text x="%d" y="%d" font-size="20" font-weight="bold">ISD I — punkty charakterystyczne</text>', $x0, $y);
$y += 22;
$svg .= sprintf('<text x="%d" y="%d" font-size="11" fill="#555">rysunek z radaru 584 × 1047, dziób w górę</text>', $x0, $y);
$y += 34;
for my $r (@kol) {
  my ($n, $k, $rr) = @{ $R{$r} };
  $svg .= sprintf('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="#000" stroke-width="1.5"/>', $x0 + 10, $y - 4, $rr < 5 ? 4 : $rr, $k);
  $svg .= sprintf('<text x="%d" y="%d" font-size="13">%s · %d</text>', $x0 + 28, $y, $n, $ile{$r} // 0);
  $y += 28;
}
$y += 16;
$svg .= sprintf('<text x="%d" y="%d" font-size="14" font-weight="bold">Numery stanowisk</text>', $x0, $y);
$y += 22;
my %naz = (turbolaser => 'turbolaser', jon => 'jon', oslona => 'osłona', sensory => 'sensory', silnik => 'silnik');
for my $q (sort { $a->{nr} <=> $b->{nr} } grep { $_->{rodzaj} ne 'pd' } @p) {
  my $burta = $q->{x} < $W / 2 - 1 ? 'lewa burta' : $q->{x} > $W / 2 + 1 ? 'prawa burta' : 'oś';
  $svg .= sprintf('<text x="%d" y="%d" font-size="12">%2d · %s · %s</text>', $x0, $y, $q->{nr}, $naz{$q->{rodzaj}}, $burta);
  $y += 18;
}
$y += 10;
$svg .= sprintf('<text x="%d" y="%d" font-size="12">101–130 · obrona punktowa, lewa krawędź (od dziobu)</text>', $x0, $y); $y += 18;
$svg .= sprintf('<text x="%d" y="%d" font-size="12">131–160 · obrona punktowa, prawa krawędź (od dziobu)</text>', $x0, $y);
$svg .= '</svg>';

open my $o, '>:raw:encoding(UTF-8)', $cel or die "$cel: $!";
print $o $svg;
close $o;
printf "%s: %d punktów\n", $cel, scalar @p;
