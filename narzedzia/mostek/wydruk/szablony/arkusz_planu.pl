#!/usr/bin/env perl
# Plan konsol mostka ISD (od arkusza użytkownika „ISD Pulpity.xlsx”, 05|12|16) uzupełniony o mechanikę gry, grafikę,
# elementy i uwagi: narzedzia/mostek/pulpity_isd_plan.xlsx
#
#   perl narzedzia/mostek/wydruk/szablony/arkusz_planu.pl
#
# Kolumny A–E — od użytkownika (E: opis); żółte komórki — uzupełnienia. Drugi arkusz: ocena planu.
use strict;
use warnings;
use utf8;
use File::Basename qw(dirname);
use File::Spec;
use IO::Compress::Zip qw($ZipError);

my $tu = dirname(File::Spec->rel2abs($0));
my $cel = File::Spec->catfile($tu, '..', '..', '..', '..', 'narzedzia', 'mostek', 'pulpity_isd_plan.xlsx');

# [pulpit, miejsce, konsola, mechanika, opis użytkownika, grafika, elementy, uwagi]; undef w D = puste u użytkownika
my $OBRONA_EL = 'E1 wycinek burty z 5 działkami i ich stożkami ognia (dotyk na ekranie = centrum skupienia ognia); '
  . 'SL rozpiętość stożka; K1–K5 działko 1–5: wybór / wł.–wył.; A1–A5 stan działek (ogień, przegrzanie, zniszczone); '
  . 'osłona: ogień autonomiczny (działka same wybierają cele)';
my $OBRONA_GR = 'jeden wspólny układ dla 12 konsol obrony: dzisiejszy LP5 / PP5 (ekran, 5 klawiszy, 5 lampek, suwak, osłona) — '
  . '5 klawiszy i 5 lampek = 5 działek';
my @W = (
  ['L1', 'ściana, lewa · 1', 'Reaktor główny', 'Reaktory', 'Główny ekran po środku, regulacja HZ max 3600Hz',
    'L1 — pasuje (ekran 60 × 60 po środku)',
    'jak dziś: E1 rdzeń 60 × 60, SL Hz do 3600, F1–F3 rozdział mocy (osłony, silniki, broń), K1 AUTO-BALANS Hz; nowe: RESET REAKTORA pod osłoną, zabezpieczony PIN-em',
    'Zgodne z opisem z 05|12. Do ustalenia: kto ustala PIN resetu i co robi reset (rozruch od zera?).'],
  ['L2', 'ściana, lewa · 2', 'Osłony', 'Osłony', 'Symetryczny, steruje dwoma generatorami',
    'L2 — pasuje', 'bez zmian: dwa ekrany generatorów 60 × 60, kopuła 7 sektorów, F1–F7 pokrycie sektorów, K1–K7 wzmocnienia', 'OK.'],
  ['L3', 'ściana, lewa · 3', 'Silniki', 'Silniki', 'Ekrany silników, 4 gałęzie przycisków do silników manewrowych',
    'L3 — 3 piony (lewy, środkowy, prawy); na 4 gałęzie manewrowych dół płyty trzeba przerobić na 4 kolumny',
    'EL / ES / EP: silnik 30 × 30 lampek (900 Hz, 1 lampka = 1 Hz); 3 × ciąg 100/75/50/0 %; 4 gałęzie manewrowych (lewe górne, lewe dolne, prawe górne, prawe dolne): moc, wzmocnij',
    'SPRZECZNOŚĆ: 05|12 manewrowe miały przejść do nawigacji, tu zostają na L3 (4 gałęzie). Które obowiązuje? Gra: 4 silniki manewrowe (profil ISD).'],
  ['L4', 'ściana, lewa · 4', 'Nawigacja', 'Nawigacja', 'Kompas, ekran główny, suwaki skrętu, autopilot',
    'L4 — pasuje (kompas, układ, cel)',
    'E2 kompas, E1 układ wokół okrętu, E3 cel i autopilot; SL / SP skręt; rząd 1: BLISKA / ŚREDNIA / DALEKA ORBITA, KRAWĘDŹ UKŁADU; rząd 2: OBRÓT 180°, OZNACZ / WYCZYŚĆ CEL, BURTA W BURTĘ, RESET; AUTOPILOT',
    'Dopisane klawisze z opisu z 05|12. Fadery manewrowych — zależnie od decyzji przy L3.'],
  ['L5', 'ściana, lewa · 5', 'Kontrola ognia', 'Kontrola ognia + Turbolasery (baterie z LP5 / PP5)',
    'Ekran lewej baterii, ekran radaru, ekran prawej baterii',
    'ZMIANA: dzisiejsza grafika L5 ma tylko 2 ekrany — potrzebny układ z 3 ekranami (np. dzisiejszy P4 / L6: 640 · 940 · 640)',
    'E2 lewa bateria: 4 wieżyczki po 900 Hz (siatka 60 × 60 = 3600 Hz), E1 radar z celami, E3 prawa bateria; SL / SP Hz baterii; klawisze: cel z radaru, ogień, wstrzymaj, synchronizacja',
    'Model z 05|12: wieżyczka 900 Hz = 8 luf × 100 Hz + 100 Hz chłodzenie, bateria = 4 wieżyczki = 3600 Hz. W danych gry każda wieżyczka ma dziś 3600 Hz — do zmiany w mechanice.'],
  ['L6', 'ściana, lewa · 6', 'Radar', undef,
    'Duży ekran radaru, z opcją oddalenia do całego kwadratu, albo nawet całej galaktyki',
    'dzisiejszy P4 Radar (3 ekrany, środkowy 940 × 940); lepsza byłaby grafika z jednym dużym ekranem — do namalowania',
    'E1 radar; klawisze skali: okolica · układ · kwadrat · galaktyka; E2 lista kontaktów, E3 wybrany kontakt; SL zasięg, SP czułość',
    'Mechanika Radar jest (dziś P4). Skala „galaktyka” = mapa galaktyki z gry. Propozycja: przejmuje też Sensory (dziś LP6, z mechaniką), które w planie wypadają.'],
  ['P1', 'ściana, prawa · 7', 'Reaktor uzbrojenia', undef,
    'Główny ekran po środku, regulacja HZ, reaktor włączany jak ISD ma zwiększyć moc turbolaserów max 900Hz',
    'grafika L1 (ta sama co reaktor główny)',
    'E1 siatka 30 × 30 (900 Hz), SL Hz do 900, przełącznik WŁ / WYŁ, klawisze: zasil baterię lewą / prawą, odłącz',
    'W profilu ISD jest „reaktor pomocniczy uzbrojenia” — pasuje. 900 Hz = jedna wieżyczka: dopala jedną wieżyczkę czy rozkłada się na baterię?'],
  ['P2', 'ściana, prawa · 8', 'Reaktor osłon', undef,
    'Główny ekran po środku, regulacja HZ, reaktor włączany jak ISD ma zwiększyć moc osłon max 1800Hz',
    'grafika L1',
    'E1 siatka 60 × 30 (1800 Hz), SL Hz do 1800, przełącznik WŁ / WYŁ, klawisze: zasil generator lewy / prawy',
    'W profilu ISD: „przedni reaktor pomocniczy” (zasila systemy) — czy to ten sam? 1800 Hz = domyślna Hz jednego generatora osłon.'],
  ['P3', 'ściana, prawa · 9', 'Reaktor awaryjny silników', undef,
    'Reaktor awaryjny środkowego silnika i silników manewrowych. Główny ekran po środku, regulacja HZ, reaktor włączany jak ISD ma zwiększyć moc środkowego silnika max 900Hz',
    'grafika L1',
    'E1 siatka 30 × 30 (900 Hz), SL Hz do 900, przełączniki: środkowy silnik / manewrowe',
    'W profilu ISD jest „zapasowy reaktor silników” — pasuje. UWAGA: dziś na P3 jest Desant (z działającą mechaniką) — w planie nie ma dla niego konsoli.'],
  ['P4', 'ściana, prawa · 10', 'Hiperprzestrzeń', undef,
    'W zasadzie to samo co komponent nawigacji w panelu "mapa galaktyki" tylko inny wygląd. Pamiętaj, że niektóre planety są w komputerze pokładowym, a inne w HOLOLINK',
    'układ z 3 ekranami (dzisiejszy P4)',
    'E1 mapa galaktyki (jak w aplikacji Mapa), E2 cele: komputer pokładowy / HOLOLINK, E3 wyliczenie skoku, ETA; SL moc hipernapędu; osłona: SKOK',
    'Mechanika: skoki z mapy galaktyki (są w grze). Planety muszą szanować widoczność (tajne / odkryte). Propozycja: tu blokada skoku z Grawitacji (dziś LP2), która w planie wypada.'],
  ['P5', 'ściana, prawa · 11', 'Kontrola jonu', undef,
    'Ekran lewej wieżyczki jonowej, ekran radaru, ekran prawej wieżyczki jonowej',
    'układ z 3 ekranami (jak L5)',
    'E2 lewa wieża jonowa, E1 radar z celami, E3 prawa wieża; SL / SP Hz wież; klawisze: cel z radaru, ogień, wstrzymaj',
    'Gra: 2 wieże jonowe przed mostkiem (nr 9, 10) — pasuje. Mechanika jonów jest dziś w Kontroli ognia (PP3) — do wydzielenia.'],
  ['P6', 'ściana, prawa · 12', 'Zarządzanie myśliwcami', undef,
    '18 kluczy po 4 jednostki. Każda osobno. Rozkazy typu: chroń statek, przechwycenie, powrót na statek, atak',
    'układ z 3 ekranami i klawiaturą 5 × 3 (jak dzisiejsze P1 / P2)',
    'E1 mapa z kluczami, E2 lista 18 kluczy, E3 wybrany klucz i jego 4 maszyny; klawisze: CHROŃ OKRĘT, PRZECHWYĆ, ATAK, POWRÓT, START, NASTĘPNY KLUCZ…',
    'Zgodne z grą: ISD ma 72 TIE = 18 kluczy po 4 (profil). Mechanika Myśliwce jest (dziś PP6).'],
);
for my $s (['L', 'LP', 'lewy dok', 'lewej', 101], ['P', 'PP', 'prawy dok', 'prawej', 131]) {
  my ($b, $p, $dok, $burta, $nr0) = @$s;
  for my $i (1 .. 6) {
    my ($od, $do) = (5 * ($i - 1) + 1, 5 * $i);
    my $gra = sprintf('%d–%d', $nr0 + $od - 1, $nr0 + $do - 1);
    push @W, ["$p$i", "$dok · $i", "Obrona $b$i", undef,
      sprintf('Ekran sterowania 5 szybkimi działkami przeciwmyśliwskimi na burcie %s%s %d-%d (przyciski w stylu: określ centrum skupienia ognia, określ rozpiętość stożka itp)',
        $burta, $i == 1 ? ' dziobowej' : '', $od, $do),
      $OBRONA_GR, $OBRONA_EL,
      "Działka $gra w danych gry (numeracja od dziobu; rysunek isd_i_punkty.svg). Mechanika: nowa — dziś obrona punktowa strzela sama (bez sterowania)."];
  }
}
my @NAGL = ('Pulpit', 'Miejsce', 'Konsola', 'Mechanika (w grze)', 'Opis', 'Grafika (układ otworów)', 'Elementy — propozycja', 'Uwagi / pytania');

my @OCENA = (
  ['Zgodne z grą', '24 konsole = 24 porucznicy, każdy przy jednej konsoli.'],
  ['Zgodne z grą', '60 działek obrony punktowej = 12 konsol × 5 (30 na burtę) — dokładnie tyle jest w danych (nr 101–160).'],
  ['Zgodne z grą', '72 TIE = 18 kluczy po 4 (profil ISD: mysliwce 72, maszyn_w_kluczu 4).'],
  ['Zgodne z grą', '2 wieże jonowe (nr 9 i 10) — P5.'],
  ['Zgodne z grą', 'Reaktory P1 / P2 / P3 odpowiadają jednostkom z profilu ISD: reaktor pomocniczy uzbrojenia, przedni reaktor pomocniczy, zapasowy reaktor silników.'],
  ['Sprzeczność', 'L3: manewrowe zostają na L3 (4 gałęzie), a w opisie z 05|12 miały przejść do nawigacji (L4).'],
  ['Sprzeczność', 'L5: grafika ma 2 ekrany, opis chce 3 — trzeba wziąć układ z 3 ekranami.'],
  ['Do policzenia', 'Moc: rdzeń 3600 + uzbrojenia 900 + osłon 1800 + awaryjny silników 900 = 7200 Hz. Pobór przy pełnej walce: osłony 2 × 1800 (do 2 × 3600), silniki 3 × 900 = 2700, baterie 2 × 3600 = 7200 → wszystkiego naraz nie da się zasilić. Jeśli to zamierzone (wybór, co zasilić) — OK.'],
  ['Do policzenia', 'Turbolasery: model 900 Hz na wieżyczkę (bateria 3600) — w danych gry każda wieżyczka ma dziś 3600 Hz.'],
  ['Wypada z mostka', 'Desant (dziś P3) — DZIAŁA w grze (Sentinele, oddziały, rozkazy). Propozycja: pierwszy oficer (w desancie już występuje pierwszy oficer).'],
  ['Wypada z mostka', 'Sensory (dziś LP6, z mechaniką) — propozycja: L6 Radar.'],
  ['Wypada z mostka', 'Grawitacja i blokada skoku (dziś LP2, z mechaniką) — propozycja: P4 Hiperprzestrzeń.'],
  ['Wypada z mostka', 'Flota, Dowodzenie (obsada mostka, dziennik) — propozycja: panel kapitana.'],
  ['Wypada z mostka', 'Promienie ściągające, Łączność, Kontrola uszkodzeń, Kontrola lotów, Wywiad i nasłuch, Bezpieczeństwo pokładu — bez mechaniki w grze; propozycja: kapitan / pierwszy oficer albo rezygnacja.'],
  ['Grafiki', 'P1, P2, P3 mogą użyć grafiki L1 (reaktor); L5, P4, P5, P6 — układu z 3 ekranami; 12 konsol obrony — jednego wspólnego układu (dziś LP5 / PP5). Grafik nie trzeba malować od nowa poza L6 (jeden duży ekran) i L3 (4 gałęzie manewrowych).'],
);

# ---------------------------------------------------------------------------------------------- xlsx
sub esc { my $t = shift // ''; $t =~ s/&/&amp;/g; $t =~ s/</&lt;/g; $t =~ s/>/&gt;/g; $t =~ s/"/&quot;/g; $t =~ s/\n/&#10;/g; return $t; }
sub kol { my $n = shift; my $s = ''; while ($n > 0) { my $r = ($n - 1) % 26; $s = chr(65 + $r) . $s; $n = int(($n - 1) / 26); } return $s; }
# style: 0 zwykły, 1 nagłówek, 2 komórka (zawijanie, ramka), 3 uzupełnienie (żółte), 4 tytuł, 5 kategoria oceny
my $style = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  . '<fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font></fonts>'
  . '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  . '<fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor indexed="64"/></patternFill></fill>'
  . '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill></fills>'
  . '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
  . '<border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border></borders>'
  . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">'
  . '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  . '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
  . '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
  . '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
  . '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  . '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
  . '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

sub arkusz {
  my ($szer, $wiersze, $zamroz) = @_;   # wiersze: [[styl, tekst], ...]
  my $x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
    . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">'
    . ($zamroz ? '<pane ySplit="1" xSplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>' : '')
    . '</sheetView></sheetViews><cols>';
  $x .= sprintf('<col min="%d" max="%d" width="%s" customWidth="1"/>', $_ + 1, $_ + 1, $szer->[$_]) for 0 .. $#$szer;
  $x .= '</cols><sheetData>';
  for my $i (0 .. $#$wiersze) {
    my $nr = $i + 1;
    $x .= qq(<row r="$nr">);
    my $k = 0;
    for my $c (@{ $wiersze->[$i] }) {
      $k++;
      next unless $c;
      $x .= sprintf('<c r="%s%d" s="%d"%s', kol($k), $nr, $c->[0],
        defined $c->[1] && $c->[1] ne '' ? sprintf(' t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>', esc($c->[1])) : '/>');
    }
    $x .= '</row>';
  }
  $x .= '</sheetData><pageMargins left="0.3" right="0.3" top="0.3" bottom="0.3" header="0" footer="0"/>'
    . '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  return $x;
}

my @p = ([map { [1, $_] } @NAGL]);
for my $w (@W) {
  my @r = map { [2, $_] } @$w[0 .. 4];
  $r[3] = [3, (defined $w->[3] ? $w->[3] : mechanika($w))];   # mechanika: uzupełniona (od użytkownika L1–L4 — niżej)
  push @r, map { [3, $_] } @$w[5 .. 7];
  push @p, \@r;
}
sub mechanika {
  my $w = shift;
  my %m = (L6 => 'Radar (jest — dziś P4)', P1 => 'Reaktory: nowa jednostka — reaktor pomocniczy uzbrojenia (jest w profilu ISD)',
    P2 => 'Reaktory: nowa jednostka — przedni reaktor pomocniczy? (jest w profilu ISD)', P3 => 'Reaktory: nowa jednostka — zapasowy reaktor silników (jest w profilu ISD)',
    P4 => 'Hipernapęd: skoki z mapy galaktyki (są w grze; dziś LP3 bez mechaniki)', P5 => 'Kontrola ognia: wieże jonowe (dziś PP3)', P6 => 'Myśliwce (jest — dziś PP6)');
  return $m{$w->[0]} // 'Obrona punktowa: nowa mechanika (sterowanie grupą 5 działek)';
}
# pierwsze wiersze L1–L5: mechanika od użytkownika, bez żółtego
$p[$_][3] = [2, $W[$_ - 1][3]] for 1 .. 4;
$p[5][3] = [3, $W[4][3]];

my @o = ([[4, 'Ocena planu konsol ISD (arkusz „ISD Pulpity.xlsx”, 05|12|16)']], [], [[1, 'Rodzaj'], [1, 'Uwaga']]);
push @o, [[5, $_->[0]], [2, $_->[1]]] for @OCENA;
push @o, [], [[0, 'Żółte komórki w arkuszu „Pulpity” to uzupełnienia; kolumny A–E (bez żółtych) — od użytkownika, E1 poprawione na „Opis”.']];

my @arkusze = (['Pulpity', arkusz([7, 17, 24, 30, 48, 36, 60, 60], \@p, 1)], ['Ocena', arkusz([18, 140], \@o, 0)]);
my $n = @arkusze;
my %pliki;
$pliki{'[Content_Types].xml'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
  . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
  . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
  . join('', map { qq(<Override PartName="/xl/worksheets/sheet$_.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>) } 1 .. $n) . '</Types>';
$pliki{'_rels/.rels'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
$pliki{'xl/workbook.xml'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'
  . join('', map { sprintf('<sheet name="%s" sheetId="%d" r:id="rId%d"/>', esc($arkusze[$_ - 1][0]), $_, $_) } 1 .. $n) . '</sheets></workbook>';
$pliki{'xl/_rels/workbook.xml.rels'} = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
  . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
  . join('', map { qq(<Relationship Id="rId$_" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet$_.xml"/>) } 1 .. $n)
  . sprintf('<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>', $n + 1) . '</Relationships>';
$pliki{'xl/styles.xml'} = $style;
$pliki{"xl/worksheets/sheet$_.xml"} = $arkusze[$_ - 1][1] for 1 .. $n;
my @kol = ('[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', map { "xl/worksheets/sheet$_.xml" } 1 .. $n);
my $z = IO::Compress::Zip->new($cel, Name => $kol[0], Minimal => 1) or die "zip: $ZipError\n";
for my $i (0 .. $#kol) { $z->newStream(Name => $kol[$i], Minimal => 1) if $i; my $b = $pliki{$kol[$i]}; utf8::encode($b); $z->print($b); }
$z->close;
print "$cel\n";
