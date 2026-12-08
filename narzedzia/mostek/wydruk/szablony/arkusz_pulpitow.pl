#!/usr/bin/env perl
# Arkusz do projektowania przycisków pulpitów mostka ISD: narzedzia/mostek/pulpity_isd_uklad.xlsx
#
#   perl narzedzia/mostek/wydruk/szablony/arkusz_pulpitow.pl
#
# Jeden pulpit = jeden arkusz. Siatka kwadratowych komórek w proporcji obudowy z gotowych grafik
# (js/aplikacje/mostek_isd_tla.js, generowany przez tla_z_grafik.pl):
#  - 12 podwójnych (L1–L6, P1–P6): obudowa 2840 × 1620 px grafiki 4K, 1 komórka = 40 px → 71 × 41 komórek;
#  - 12 pojedynczych (LP1–LP6, PP1–PP6) w wersji na telefon: obudowa 1960 × 3370 px, 1 komórka = 56 px (40 × 1,4 —
#    przyciski mają tyle samo komórek co na podwójnych) → 35 × 61 komórek, w środku sekcja chłodzenia (bez przycisków).
# Elementy to scalone komórki w kolorze rodzaju, z kodem; obok tabela: kod, rodzaj, rozmiar w komórkach, funkcja i
# kolumna „Twoja zmiana”. Bez Excela/LibreOffice: xlsx składany z XML (IO::Compress::Zip).
use strict;
use warnings;
use utf8;
use JSON::PP;
use File::Basename qw(dirname);
use File::Spec;
use IO::Compress::Zip qw($ZipError);
use POSIX qw(ceil);

my $tu = dirname(File::Spec->rel2abs($0));
my $korzen = File::Spec->catdir($tu, '..', '..', '..', '..');
my $zrodlo = File::Spec->catfile($korzen, 'js', 'aplikacje', 'mostek_isd_tla.js');
my $cel = File::Spec->catfile($korzen, 'narzedzia', 'mostek', 'pulpity_isd_uklad.xlsx');

open my $f, '<:raw', $zrodlo or die "$zrodlo: $!";
my $js = do { local $/; <$f> };
close $f;
$js =~ s/\A.*?export const TLA_ISD = //s or die "Brak TLA_ISD w $zrodlo\n";
$js =~ s/;\s*\z//;
my $TLA = JSON::PP->new->utf8->decode($js);

my @KOLEJNOSC = (map("L$_", 1 .. 6), map("P$_", 1 .. 6), map("LP$_", 1 .. 6), map("PP$_", 1 .. 6));

# rodzaje elementów: [nazwa, kolor tła, kolor tekstu, typowy rozmiar]
my %RODZAJ = (
  ekran       => ['ekran', '0B3D2E', 'FFFFFF', 'np. 24 × 24 (duży), 16 × 16 (boczny)'],
  suwak       => ['suwak pionowy', '1F6FB2', 'FFFFFF', '3 × 22'],
  fader       => ['fader (mały suwak)', '7AA6D6', '000000', '2 × 17'],
  klawisz     => ['klawisz z napisem', '2E8B57', 'FFFFFF', '9 × 3'],
  lampa       => ['lampka', 'F2C94C', '000000', '2 × 2'],
  przelacznik => ['przełącznik dźwigniowy', '9B59B6', 'FFFFFF', '2 × 4'],
  oslona      => ['przycisk pod osłoną (klapką)', 'E67E22', '000000', '2 × 4'],
  czerwony    => ['czerwony przycisk', 'C0392B', 'FFFFFF', '—'],
);
my @RODZAJE = qw(ekran suwak fader klawisz lampa przelacznik oslona czerwony);

# ---------------------------------------------------------------------------------------------- style
my @fonty = ('<font><sz val="10"/><name val="Arial"/></font>');
my @wypelnienia = ('<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>');
my @obramowania = ('<border><left/><right/><top/><bottom/><diagonal/></border>',
  '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right>'
  . '<top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border>',
  '<border><left style="hair"><color rgb="FF7F7B76"/></left><right style="hair"><color rgb="FF7F7B76"/></right>'
  . '<top style="hair"><color rgb="FF7F7B76"/></top><bottom style="hair"><color rgb="FF7F7B76"/></bottom><diagonal/></border>');
my @xf = ('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>');
my %idx;
sub id_w { my ($lista, $xml) = @_; for my $i (0 .. $#$lista) { return $i if $lista->[$i] eq $xml } push @$lista, $xml; return $#$lista; }
sub styl {
  my (%o) = @_;
  my $klucz = join '|', map { "$_=" . ($o{$_} // '') } sort keys %o;
  return $idx{$klucz} if exists $idx{$klucz};
  my $font = id_w(\@fonty, sprintf('<font>%s<sz val="%s"/><color rgb="FF%s"/><name val="Arial"/></font>',
    $o{gruby} ? '<b/>' : '', $o{rozmiar} // 10, $o{tekst} // '000000'));
  my $fill = 0;
  if ($o{tlo}) {
    $fill = id_w(\@wypelnienia, $o{wzor}
      ? sprintf('<fill><patternFill patternType="%s"><fgColor rgb="FF%s"/><bgColor rgb="FF%s"/></patternFill></fill>', $o{wzor}, $o{wzor_kolor}, $o{tlo})
      : sprintf('<fill><patternFill patternType="solid"><fgColor rgb="FF%s"/><bgColor indexed="64"/></patternFill></fill>', $o{tlo}));
  }
  my $wyr = sprintf('<alignment horizontal="%s" vertical="%s"%s/>', $o{poziom} // 'general', $o{pion} // 'center', $o{zawijaj} ? ' wrapText="1"' : '');
  push @xf, sprintf('<xf numFmtId="0" fontId="%d" fillId="%d" borderId="%d" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">%s</xf>',
    $font, $fill, $o{ramka} // 0, $wyr);
  return $idx{$klucz} = $#xf;
}

my %S = (
  obudowa => styl(tlo => '2B2927', ramka => 0),
  plyta   => styl(tlo => '6B6762', ramka => 2),
  chlodz  => styl(tlo => '3A3835', wzor => 'lightHorizontal', wzor_kolor => '1E1C1B', tekst => 'BFBAB3', rozmiar => 9, poziom => 'center', zawijaj => 1),
  tytul   => styl(gruby => 1, rozmiar => 14),
  podtyt  => styl(rozmiar => 9, tekst => '555555'),
  naglowek => styl(gruby => 1, tlo => 'D9D9D9', ramka => 1, zawijaj => 1),
  komorka => styl(ramka => 1, zawijaj => 1, pion => 'top'),
  zmiana  => styl(ramka => 1, zawijaj => 1, pion => 'top', tlo => 'FFF2CC'),
  tekst   => styl(zawijaj => 1, pion => 'top'),
  gruby   => styl(gruby => 1),
);
my (%S_EL, %S_KOD);
for my $r (@RODZAJE) {
  my ($n, $tlo, $tek) = @{ $RODZAJ{$r} };
  $S_EL{$r} = styl(tlo => $tlo, tekst => $tek, rozmiar => 7, ramka => 1, poziom => 'center', zawijaj => 1);
  $S_KOD{$r} = styl(tlo => $tlo, tekst => $tek, ramka => 1, gruby => 1, poziom => 'center');
}

# ---------------------------------------------------------------------------------------------- arkusz
sub kol { my $n = shift; my $s = ''; while ($n > 0) { my $r = ($n - 1) % 26; $s = chr(65 + $r) . $s; $n = int(($n - 1) / 26); } return $s; }
sub esc { my $t = shift // ''; $t =~ s/&/&amp;/g; $t =~ s/</&lt;/g; $t =~ s/>/&gt;/g; $t =~ s/"/&quot;/g; $t =~ s/\n/&#10;/g; return $t; }

my $PX = 20;                        # bok komórki siatki w pikselach ekranu (Arial 10: szerokość 2,85546875 ≈ 20 px)
my $SZER_SIATKI = '2.85546875';
my $WYS_SIATKI = 15;                # pt = 20 px

my @arkusze;   # [nazwa, xml]
my @ostrzezenia;

for my $id (@KOLEJNOSC) {
  my $p = $TLA->{$id} or die "Brak $id w TLA_ISD\n";
  my $tel = $p->{typ} eq 'V';
  my $s = $tel ? 56 : 40;                                      # px grafiki na komórkę
  my $R = $p->{ramka};
  my $NK = ceil($R->{w} / $s - 0.01);
  my $NW = ceil($R->{h} / $s - 0.01);
  my $W0 = 4;                                                  # pierwszy wiersz siatki (1: tytuł, 2: opis, 3: odstęp)
  my $K0 = 1;
  my %kom;                                                     # "w,k" → [styl, tekst]
  my @scal;
  my $kom = sub { my ($x, $y) = @_; (int(($x - $R->{x}) / $s + 0.5), int(($y - $R->{y}) / $s + 0.5)); };
  my $prost = sub {   # prostokąt w px grafiki → komórki [k0, w0, k1, w1] (włącznie)
    my ($x, $y, $w, $h) = @_;
    my ($k0, $w0) = $kom->($x, $y);
    my ($k1, $w1) = $kom->($x + $w, $y + $h);
    $k1--; $w1--;
    $k1 = $k0 if $k1 < $k0; $w1 = $w0 if $w1 < $w0;
    $k0 = 0 if $k0 < 0; $w0 = 0 if $w0 < 0; $k1 = $NK - 1 if $k1 > $NK - 1; $w1 = $NW - 1 if $w1 > $NW - 1;
    return ($k0, $w0, $k1, $w1);
  };
  # obudowa
  for my $w (0 .. $NW - 1) { for my $k (0 .. $NK - 1) { $kom{"$w,$k"} = [$S{obudowa}] } }
  # płyty (jak w szablonach: górna z ekranami, dolna z przyciskami); telefon — przeniesione jak w tla_z_grafik.pl
  my @plyty;
  if ($tel) {
    my ($X0, $Y0, $SK) = ($R->{x}, $R->{y}, 1.4);
    my $GORA_H = int(1060 * $SK + 0.5); my $DOL_H = int(520 * $SK + 0.5); my $MOST_H = $R->{h} - $GORA_H - $DOL_H;
    @plyty = ([$X0 + 40 * $SK, $Y0 + 40 * $SK, 1320 * $SK, 1020 * $SK], [$X0 + 40 * $SK, $Y0 + $GORA_H + $MOST_H, 1320 * $SK, 480 * $SK]);
    my ($k0, $w0, $k1, $w1) = $prost->($X0, $Y0 + $GORA_H, $R->{w}, $MOST_H);
    for my $w ($w0 .. $w1) { for my $k ($k0 .. $k1) { $kom{"$w,$k"} = [$S{chlodz}] } }
    push @scal, [$k0, $w0, $k1, $w1];
    $kom{"$w0,$k0"} = [$S{chlodz}, "SEKCJA CHŁODZENIA\n(tylko na telefonie — bez przycisków)"];
  } else {
    @plyty = ([540, 310, 2760, 1020], [540, 1370, 2760, 480]);
  }
  for my $pl (@plyty) {
    my ($k0, $w0, $k1, $w1) = $prost->(@$pl);
    for my $w ($w0 .. $w1) { for my $k ($k0 .. $k1) { $kom{"$w,$k"} = [$S{plyta}] } }
  }
  # elementy
  my %zajete;
  my @tabela;
  for my $e (@{ $p->{elementy} }) {
    my $z = $e->{strefa};
    my @b = $z->{t} eq 'circle' ? $prost->($z->{cx} - $z->{r}, $z->{cy} - $z->{r}, 2 * $z->{r}, 2 * $z->{r}) : $prost->($z->{x}, $z->{y}, $z->{w}, $z->{h});
    my ($k0, $w0, $k1, $w1) = @b;
    for my $w ($w0 .. $w1) { for my $k ($k0 .. $k1) {
      push @ostrzezenia, "$id: $e->{kod} nachodzi na $zajete{\"$w,$k\"}" if $zajete{"$w,$k"};
      $zajete{"$w,$k"} = $e->{kod};
    } }
    my $r = $RODZAJ{$e->{r}} ? $e->{r} : 'klawisz';
    my $opis = $e->{napis} // $e->{opis} // '';
    $opis =~ s/\s+/ /g;
    my $szer = $k1 - $k0 + 1; my $wys = $w1 - $w0 + 1;
    my $napis = $e->{kod};
    if ($szer * $wys >= 12 && $szer >= 3) {                       # w większych polach także funkcja (krótko)
      my $max = $szer * $wys >= 100 ? 90 : $szer >= 7 ? 34 : 18;
      my $kr = length($opis) > $max ? substr($opis, 0, $max - 1) . '…' : $opis;
      $napis .= "\n$kr" if $kr ne '';
    }
    for my $w ($w0 .. $w1) { for my $k ($k0 .. $k1) { $kom{"$w,$k"} = [$S_EL{$r}] } }
    $kom{"$w0,$k0"} = [$S_EL{$r}, $napis];
    push @scal, [$k0, $w0, $k1, $w1] if $szer > 1 || $wys > 1;
    push @tabela, [$e->{kod}, $r, "$szer × $wys", "kol. " . kol($K0 + $k0) . ", wiersz " . ($W0 + $w0), $e->{opis} // ''];
  }

  # tabela obok siatki
  my $KT = $K0 + $NK + 2;                                           # pierwsza kolumna tabeli
  my %wiersze;   # nr wiersza → [[kolumna, styl, tekst], ...]
  my $dodaj = sub { my ($w, $k, $st, $t) = @_; push @{ $wiersze{$w} }, [$k, $st, $t]; };
  for my $w (0 .. $NW - 1) { for my $k (0 .. $NK - 1) { my $c = $kom{"$w,$k"}; $dodaj->($W0 + $w, $K0 + $k, $c->[0], $c->[1]); } }
  $dodaj->(1, 1, $S{tytul}, "$id · $p->{nazwa}");
  $dodaj->(2, 1, $S{podtyt}, $tel
    ? "Pulpit pojedynczy (dok) w wersji na telefon 9:19,5 · siatka $NK × $NW komórek · 1 komórka = 56 px grafiki 2160 × 4680 (przycisk ma tyle samo komórek co na pulpicie podwójnym)"
    : "Pulpit podwójny (ściana mostka) · siatka $NK × $NW komórek · 1 komórka = 40 px grafiki 3840 × 2160");
  my @nagl = ('Kod', 'Rodzaj', 'Rozmiar (komórki)', 'Położenie (lewy górny róg)', 'Funkcja teraz', 'Twoja zmiana (zostaje / usuń / nowa funkcja)');
  $dodaj->($W0, $KT + $_, $S{naglowek}, $nagl[$_]) for 0 .. $#nagl;
  my $w = $W0 + 1;
  for my $t (@tabela) {
    $dodaj->($w, $KT, $S_KOD{$t->[1]}, $t->[0]);
    $dodaj->($w, $KT + 1, $S{komorka}, $RODZAJ{$t->[1]}[0]);
    $dodaj->($w, $KT + 2, $S{komorka}, $t->[2]);
    $dodaj->($w, $KT + 3, $S{komorka}, $t->[3]);
    $dodaj->($w, $KT + 4, $S{komorka}, $t->[4]);
    $dodaj->($w, $KT + 5, $S{zmiana}, '');
    $w++;
  }
  for (1 .. 8) { $dodaj->($w, $KT, $S{komorka}, ''); $dodaj->($w, $KT + $_, $_ == 5 ? $S{zmiana} : $S{komorka}, '') for 1 .. 5; $w++; }   # puste wiersze na nowe elementy

  # XML
  my $x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
    . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    . '<sheetViews><sheetView workbookViewId="0" zoomScale="80" zoomScaleNormal="80"/></sheetViews>'
    . '<sheetFormatPr defaultRowHeight="15"/><cols>';
  $x .= sprintf('<col min="%d" max="%d" width="%s" customWidth="1"/>', $K0, $K0 + $NK - 1, $SZER_SIATKI);
  $x .= sprintf('<col min="%d" max="%d" width="%s" customWidth="1"/>', $K0 + $NK, $KT - 1, $SZER_SIATKI);
  my @szer_t = (7, 22, 11, 20, 60, 45);
  $x .= sprintf('<col min="%d" max="%d" width="%s" customWidth="1"/>', $KT + $_, $KT + $_, $szer_t[$_]) for 0 .. $#szer_t;
  $x .= '</cols><sheetData>';
  for my $nr (sort { $a <=> $b } keys %wiersze) {
    my $siatka = $nr >= $W0 && $nr < $W0 + $NW;
    my $wys = $nr == 1 ? ' ht="22" customHeight="1"' : $siatka ? qq( ht="$WYS_SIATKI" customHeight="1") : '';
    $x .= qq(<row r="$nr"$wys>);
    for my $c (sort { $a->[0] <=> $b->[0] } @{ $wiersze{$nr} }) {
      my $ref = kol($c->[0]) . $nr;
      $x .= defined $c->[2] && $c->[2] ne ''
        ? sprintf('<c r="%s" s="%d" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>', $ref, $c->[1], esc($c->[2]))
        : sprintf('<c r="%s" s="%d"/>', $ref, $c->[1]);
    }
    $x .= '</row>';
  }
  $x .= '</sheetData>';
  if (@scal) {
    $x .= sprintf('<mergeCells count="%d">', scalar @scal);
    $x .= sprintf('<mergeCell ref="%s%d:%s%d"/>', kol($K0 + $_->[0]), $W0 + $_->[1], kol($K0 + $_->[2]), $W0 + $_->[3]) for @scal;
    $x .= '</mergeCells>';
  }
  $x .= '<pageMargins left="0.3" right="0.3" top="0.3" bottom="0.3" header="0" footer="0"/>'
    . '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  (my $nazwa = "$id $p->{nazwa}") =~ s{[\[\]:*?/\\]}{-}g;
  $nazwa = substr($nazwa, 0, 31);
  push @arkusze, [$nazwa, $x];
}

# ---------------------------------------------------------------------------------------------- legenda
{
  my @w;
  push @w, [[1, $S{tytul}, 'Pulpity mostka ISD — układ przycisków']];
  push @w, [[1, $S{tekst}, 'Jeden pulpit = jeden arkusz. Siatka po lewej to obudowa pulpitu w dokładnej proporcji gotowej grafiki '
    . '(kwadratowe komórki). Ciemne komórki — rama obudowy, szare — płyty (górna: ekrany, dolna: przyciski), '
    . 'kreskowane — sekcja chłodzenia (tylko pulpity telefonowe, bez przycisków).']];
  push @w, [[1, $S{tekst}, 'Jak zmieniać: przesuń, usuń albo dorysuj element na siatce (scal komórki i pomaluj kolorem rodzaju z tabeli poniżej, wpisz kod), '
    . 'a w tabeli obok siatki w żółtej kolumnie „Twoja zmiana” napisz, co ma robić. Wolne wiersze tabeli są na nowe elementy.']];
  push @w, [[1, $S{tekst}, 'Pulpity podwójne (L1–L6, P1–P6): 1 komórka = 40 px grafiki 3840 × 2160, siatka 71 × 41. '
    . 'Pulpity pojedyncze (LP1–LP6, PP1–PP6) w wersji na telefon: 1 komórka = 56 px grafiki 2160 × 4680, siatka 35 × 61 — '
    . 'przycisk zajmuje tyle samo komórek co na podwójnym.']];
  push @w, [];
  push @w, [[1, $S{naglowek}, 'Kolor'], [2, $S{naglowek}, 'Rodzaj'], [3, $S{naglowek}, 'Typowy rozmiar (szer. × wys. w komórkach)']];
  for my $r (@RODZAJE) { my $d = $RODZAJ{$r}; push @w, [[1, $S_KOD{$r}, $r eq 'klawisz' ? 'K1' : uc substr($r, 0, 1)], [2, $S{komorka}, $d->[0]], [3, $S{komorka}, $d->[3]]]; }
  push @w, [[1, $S{plyta}, ''], [2, $S{komorka}, 'płyta pulpitu (tu mogą być elementy)'], [3, $S{komorka}, '']];
  push @w, [[1, $S{obudowa}, ''], [2, $S{komorka}, 'rama obudowy (bez elementów)'], [3, $S{komorka}, '']];
  push @w, [[1, $S{chlodz}, ''], [2, $S{komorka}, 'sekcja chłodzenia (telefon, bez elementów)'], [3, $S{komorka}, '']];
  push @w, [];
  push @w, [[1, $S{gruby}, 'Kody'], [2, $S{tekst}, 'E — ekran, SL / SP — suwak lewy / prawy, F — fader, K — klawisz, A — lampka, T — przełącznik, O — osłona (przycisk pod klapką)']];
  my $x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
    . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" tabSelected="1"/></sheetViews>'
    . '<cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="2" width="44" customWidth="1"/><col min="3" max="3" width="70" customWidth="1"/></cols><sheetData>';
  my @scal;
  for my $i (0 .. $#w) {
    my $nr = $i + 1;
    my $dlugi = $i >= 1 && $i <= 3;
    $x .= sprintf('<row r="%d"%s>', $nr, $dlugi ? ' ht="42" customHeight="1"' : $i == 0 ? ' ht="22" customHeight="1"' : '');
    for my $c (@{ $w[$i] }) {
      $x .= sprintf('<c r="%s%d" s="%d"%s</c>', kol($c->[0]), $nr, $c->[1], $c->[2] ne '' ? sprintf(' t="inlineStr"><is><t xml:space="preserve">%s</t></is>', esc($c->[2])) : '>');
    }
    $x .= '</row>';
    push @scal, "A$nr:C$nr" if $dlugi;
  }
  $x .= '</sheetData><mergeCells count="' . scalar(@scal) . '">' . join('', map { qq(<mergeCell ref="$_"/>) } @scal) . '</mergeCells>'
    . '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0" footer="0"/></worksheet>';
  unshift @arkusze, ['Legenda', $x];
}

# ---------------------------------------------------------------------------------------------- paczka
my $n = @arkusze;
my %pliki;
$pliki{'[Content_Types].xml'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
  . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
  . '<Default Extension="xml" ContentType="application/xml"/>'
  . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
  . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
  . join('', map { qq(<Override PartName="/xl/worksheets/sheet$_.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>) } 1 .. $n)
  . '</Types>';
$pliki{'_rels/.rels'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
  . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
$pliki{'xl/workbook.xml'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
  . '<bookViews><workbookView activeTab="0"/></bookViews><sheets>'
  . join('', map { sprintf('<sheet name="%s" sheetId="%d" r:id="rId%d"/>', esc($arkusze[$_ - 1][0]), $_, $_) } 1 .. $n)
  . '</sheets></workbook>';
$pliki{'xl/_rels/workbook.xml.rels'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
  . join('', map { qq(<Relationship Id="rId$_" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet$_.xml"/>) } 1 .. $n)
  . sprintf('<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>', $n + 1)
  . '</Relationships>';
$pliki{'xl/styles.xml'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  . sprintf('<fonts count="%d">%s</fonts>', scalar @fonty, join('', @fonty))
  . sprintf('<fills count="%d">%s</fills>', scalar @wypelnienia, join('', @wypelnienia))
  . sprintf('<borders count="%d">%s</borders>', scalar @obramowania, join('', @obramowania))
  . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  . sprintf('<cellXfs count="%d">%s</cellXfs>', scalar @xf, join('', @xf))
  . '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
$pliki{"xl/worksheets/sheet$_.xml"} = $arkusze[$_ - 1][1] for 1 .. $n;

my @kolejnosc = ('[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', map { "xl/worksheets/sheet$_.xml" } 1 .. $n);
my $z = IO::Compress::Zip->new($cel, Name => $kolejnosc[0], Minimal => 1) or die "zip: $ZipError\n";
for my $i (0 .. $#kolejnosc) {
  $z->newStream(Name => $kolejnosc[$i], Minimal => 1) if $i;
  my $b = $pliki{$kolejnosc[$i]};
  utf8::encode($b);
  $z->print($b);
}
$z->close;
print "$cel: $n arkuszy\n";
print "UWAGA: $_\n" for @ostrzezenia;
