#!/usr/bin/env perl
# Reforma mostka ISD: propozycje Claude dopisane do arkusza użytkownika „ISD Pulpity.xlsx” (05|12|16).
# Kolumny A–E użytkownika zostają nietknięte; puste komórki D (mechanika) i kolumny F–I to propozycje (żółte),
# pod tabelą — propozycje dla całej reformy.
#
#   perl narzedzia/mostek/wydruk/szablony/uzupelnij_plan.pl "ISD Pulpity.xlsx" wynik.xlsx
use strict;
use warnings;
use utf8;
use IO::Uncompress::Unzip qw($UnzipError);
use IO::Compress::Zip qw($ZipError :zip_method);

my ($zrodlo, $cel) = @ARGV;
die "użycie: uzupelnij_plan.pl zrodlo.xlsx cel.xlsx\n" unless $zrodlo && $cel;

my $GRAF_REAKTOR = 'grafika reaktora L1 (jeden duży ekran po środku, suwak, przełączniki)';
my $GRAF_3E = 'grafika z 3 ekranami w rzędzie (lewy · środkowy większy · prawy) + rząd klawiszy pod spodem';

# pulpit => [mechanika (tylko gdy u użytkownika pusta), elementy, zasady, grafika, pytania]
my %P = (
  L1 => [undef,
    'E1 rdzeń 60 × 60 lampek (1 lampka = 1 Hz, razem 3600 Hz); SL Hz rdzenia 0–3600; 3 fadery rozdziału: OSŁONY · SILNIKI · TURBOLASERY; '
    . 'klawisz WYMUŚ JEDNĄ HZ (wszystkie podsystemy na Hz reaktora); 3 lampki: P1 / P2 / P3 pracują; RESET REAKTORA pod klapką, PIN',
    'Reaktor główny to szyna mocy okrętu: suma faderów nie przekracza Hz rdzenia, co zostaje — idzie do rezerwy. '
    . 'Rozbieżność Hz między reaktorem a podsystemem = straty (podsystem dostaje mniej). Reset: rdzeń gaśnie i rusza od zera (rozruch kilka sekund), '
    . 'w tym czasie zasilają tylko reaktory pomocnicze P1–P3.',
    $GRAF_REAKTOR,
    'Kto zna PIN resetu: kapitan, MG, czy porucznik L1 dostaje go od kapitana w grze? Ile trwa rozruch po resecie?'],
  L2 => [undef,
    'bez zmian: 2 ekrany generatorów (lewy, prawy), kopuła sektorów, wzmocnienia sektorów',
    'Zasilanie: fader OSŁONY z L1 + reaktor osłon P2 (gdy pracuje).',
    'obecna grafika L2', ''],
  L3 => [undef,
    '3 ekrany 30 × 30 lampek: silnik lewy · środkowy · prawy (po 900 Hz, 1 lampka = 1 Hz); pod każdym: CIĄG 0 / 50 / 75 / 100 %; '
    . '4 gałęzie manewrowych (dziób lewy, dziób prawy, rufa lewa, rufa prawa): suwak mocy, IMPULS, BLOKADA',
    'Silniki główne 3 × 900 = 2700 Hz z fadera SILNIKI (L1); środkowy i manewrowe może dopalić P3. '
    . 'Podział ról: L4 nawigacja wskazuje kierunek i skręt, L3 daje moc manewrowym — szybkość skrętu = rozkaz L4 × moc gałęzi z L3. '
    . 'Gałąź zablokowana albo bez mocy = okręt skręca wolniej w tę stronę.',
    'nowa grafika: 3 ekrany kwadratowe u góry + 4 kolumny przycisków pod spodem',
    'Czy 4 gałęzie to 4 osobne silniki manewrowe (ISD ma ich 4), czy grupy dysz?'],
  L4 => [undef,
    'E kompas, E główny (układ wokół okrętu, orbity, cel), SL / SP suwaki skrętu, AUTOPILOT; rząd 1: BLISKA / ŚREDNIA / DALEKA ORBITA, KRAWĘDŹ UKŁADU; '
    . 'rząd 2: OBRÓT 180°, OZNACZ / WYCZYŚĆ CEL, BURTA W BURTĘ, RESET',
    'Nawigator wydaje kurs, wykonanie zależy od mocy silników (L3). Autopilot prowadzi do celu z L6 albo z mapy; RESET kasuje rozkazy autopilota.',
    'obecna grafika L4', ''],
  L5 => [undef,
    'E lewa bateria: 4 wieżyczki, każda 30 × 30 lampek = 900 Hz (8 pasów luf po 100 Hz + pas chłodzenia 100 Hz); E radar z celami (z L6); E prawa bateria; '
    . 'pod bateriami: SL Hz baterii, WIEŻYCZKA 1–4, OGIEŃ, SALWA / OGIEŃ CIĄGŁY, WSTRZYMAJ; środek: CEL Z RADARU, SYNCHRONIZACJA BATERII',
    'Wieżyczka 900 Hz: 8 luf × 100 Hz + 100 Hz chłodzenie; bateria = 4 wieżyczki = 3600 Hz; 2 baterie = 7200 Hz. '
    . 'Za mało Hz na chłodzenie = lufy się grzeją i wypadają; P1 dorzuca do 900 Hz do wybranej baterii. Cele tylko oznaczone na radarze (L6).',
    $GRAF_3E,
    'Zmiana danych gry: dziś każda wieżyczka ma 3600 Hz — w reformie 900 Hz na wieżyczkę.'],
  L6 => ['Radar (kontakty, skala, cel wspólny)',
    'jeden duży ekran radaru; SKALA: OKOLICA · UKŁAD · KWADRAT · GALAKTYKA; FILTRY: okręty · myśliwce · planety · pociski; '
    . 'OZNACZ KONTAKT (= cel wspólny), NASTĘPNY KONTAKT, SL zasięg, SP czułość',
    'Radar jest jedynym źródłem celów okrętu: kontakt oznaczony tutaj widzą L4, L5, P5, P6 i obrona LP / PP. '
    . 'W skali kwadratu i galaktyki pokazuje tylko to, co okręt zna (komputer pokładowy / HOLOLINK, z widocznością planet).',
    'nowa grafika: jeden duży okrągły ekran, klawisze skali i filtrów dookoła',
    'Czy skala „galaktyka” pokazuje też inne okręty (np. z HOLOLINK), czy tylko planety i trasy?'],
  P1 => ['Reaktor pomocniczy uzbrojenia (do 900 Hz)',
    'E1 siatka 30 × 30 lampek (900 Hz); SL Hz 0–900; START / STOP reaktora; kierunek: BATERIA LEWA · PRAWA · OBIE; lampka ROZRUCH / PRACA / PRZEGRZANIE',
    'Włączany na rozkaz, gdy turbolasery mają dostać więcej mocy; rozruch trwa chwilę. Długa praca na maksimum grzeje reaktor — po przegrzaniu sam gaśnie.',
    $GRAF_REAKTOR,
    'Czy praca reaktorów pomocniczych ma być ograniczona (czas, przegrzanie), czy mogą chodzić bez końca?'],
  P2 => ['Reaktor pomocniczy osłon (do 1800 Hz)',
    'E1 siatka 60 × 30 lampek (1800 Hz); SL Hz 0–1800; START / STOP; kierunek: GENERATOR LEWY · PRAWY · OBA; lampka ROZRUCH / PRACA / PRZEGRZANIE',
    'Jak P1, dopala osłony (L2). 1800 Hz = domyślna Hz jednego generatora — może podwoić jeden generator albo dodać połowę obu.',
    $GRAF_REAKTOR, ''],
  P3 => ['Reaktor awaryjny silników (do 900 Hz)',
    'E1 siatka 30 × 30 lampek (900 Hz); SL Hz 0–900; START / STOP; kierunek: SILNIK ŚRODKOWY · MANEWROWE; lampka ROZRUCH / PRACA / PRZEGRZANIE',
    'Jak P1, dopala środkowy silnik albo manewrowe (L3); przy resecie reaktora głównego (L1) — jedyne zasilanie napędu.',
    $GRAF_REAKTOR, ''],
  P4 => ['Hipernapęd (skok z mapy galaktyki)',
    'E mapa galaktyki; E baza celów: KOMPUTER POKŁADOWY · HOLOLINK; E trasa, czas skoku, ETA; klawisze: WYBIERZ CEL, WYLICZ SKOK, '
    . 'ANULUJ, SKOK pod klapką (zgoda kapitana)',
    'Ten sam mechanizm co nawigacja w mapie galaktyki, inny wygląd. Planety z komputera pokładowego są zawsze dostępne, '
    . 'z HOLOLINK — tylko te, które okręt ma prawo widzieć (widoczność / odkrycia). Skok wymaga wyliczenia i zgody kapitana.',
    $GRAF_3E,
    'Czy skok blokuje bliskość planety / walka (studnia grawitacyjna), czy tylko zgoda kapitana?'],
  P5 => ['Wieże jonowe (2)',
    'E lewa wieża jonowa; E radar z celami (z L6); E prawa wieża; pod wieżami: SL Hz wieży, OGIEŃ, WSTRZYMAJ; środek: CEL Z RADARU, SYNCHRONIZACJA',
    'ISD ma 2 wieże jonowe przed mostkiem. Trafienie jonem nie niszczy kadłuba — zbija osłony i wyłącza systemy celu na czas zależny od Hz.',
    $GRAF_3E, ''],
  P6 => ['Myśliwce (18 kluczy × 4 TIE)',
    'E mapa z kluczami; E lista 18 kluczy (stan: w hangarze / w locie / walka / straty); E wybrany klucz i jego 4 maszyny; '
    . 'klawisze: START Z HANGARU, CHROŃ OKRĘT, PRZECHWYĆ, ATAK, POWRÓT; NASTĘPNY / POPRZEDNI KLUCZ, WSZYSTKIE KLUCZE',
    'Rozkaz dla klucza albo pojedynczej maszyny. Klucz bez rozkazu = chroń okręt. PRZECHWYĆ i ATAK biorą cel z radaru (L6). '
    . 'POWRÓT = lądowanie, naprawa i uzupełnienie w hangarze.',
    $GRAF_3E,
    'Czy straty myśliwców uzupełniają się po bitwie, czy ISD ma stały zapas maszyn?'],
);
my $OBR = ['Obrona punktowa (5 działek)',
  'E wycinek burty z 5 działkami i ich stożkami; dotyk na ekranie = CENTRUM SKUPIENIA OGNIA; SL ROZPIĘTOŚĆ STOŻKA; K1–K5 działko wł. / wył.; '
  . 'tryb: AUTO · RĘCZNY · ZAPORA; lampki 1–5: ogień / przegrzanie / zniszczone',
  'Wąski stożek = celny ogień w jeden punkt, szeroki = zasłona przed rojem. AUTO: działka same wybierają najbliższe myśliwce i pociski. '
  . 'Konsola bez porucznika = AUTO.',
  'jedna wspólna grafika pionowa (telefon) dla wszystkich 12 konsol obrony: ekran u góry, suwak, 5 klawiszy, 5 lampek',
  ''];

my @OGOLNE = (
  ['Zasada', 'Każda konsola ma jednego porucznika i jedno zadanie. Wspólny język pulpitów: ekran(y) u góry, suwaki Hz, rząd klawiszy rozkazów, '
    . 'rzeczy nieodwracalne (reset, skok) pod klapką.'],
  ['Moc', 'Szyna Hz: L1 rozdziela 3600 Hz rdzenia, P1–P3 dopalają (900 + 1800 + 900) = razem 7200 Hz. Pełne zapotrzebowanie w walce jest większe '
    . '(2 baterie 7200, 2 generatory osłon 3600, silniki 2700) — wybór, co zasilić, jest główną decyzją mostka.'],
  ['Cele', 'Jeden cel wspólny: oznacza go L6 Radar, widzą go L4, L5, P5, P6 i 12 konsol obrony. Bez oznaczenia broń ciężka nie strzela.'],
  ['Wolne konsole', 'Gdy poruczników jest mniej niż 24, nieobsadzona konsola działa sama w trybie AUTO, słabiej (np. połowa skuteczności) — '
    . 'opłaca się mieć pełną obsadę.'],
  ['Kapitan', 'Zgody kapitana wymagają: reset reaktora (PIN), skok w hiperprzestrzeń. Kapitan i pierwszy oficer widzą podgląd wszystkich konsol.'],
  ['Alarm', 'Wspólne lampki alarmu na każdej konsoli (żółty / czerwony), włącza kapitan.'],
  ['Grafiki', 'Wystarczy 5 wzorów: reaktor (L1, P1–P3), 3 ekrany (L5, P4, P5, P6), radar (L6), silniki (L3), obrona (12 pionowych) + obecne L2 i L4.'],
  ['Kolejność', '1) reaktory i szyna mocy (L1, P1–P3), 2) radar i cel wspólny (L6), 3) broń (L5, P5) i obrona (LP / PP), '
    . '4) silniki i nawigacja (L3, L4), 5) myśliwce (P6), 6) hiperprzestrzeń (P4).'],
  ['Stare konsole', 'Konsole spoza tej listy znikają z mostka ISD (nie przenosimy ich).'],
);

# ---------------------------------------------------------------------------------------------- odczyt
my (@nazwy, %tresc);
my $u = IO::Uncompress::Unzip->new($zrodlo) or die "unzip: $UnzipError\n";
for (my $st = 1; $st > 0; $st = $u->nextStream) {
  my $n = $u->getHeaderInfo->{Name};
  my $b = '';
  while ((my $s = $u->read(my $kaw)) > 0) { $b .= $kaw; }
  push @nazwy, $n;
  $tresc{$n} = $b;
}
$u->close;

sub esc { my $t = shift // ''; $t =~ s/&/&amp;/g; $t =~ s/</&lt;/g; $t =~ s/>/&gt;/g; $t =~ s/"/&quot;/g; return $t; }
sub kom { my ($r, $s, $t) = @_; my $b = sprintf('<c r="%s" s="%d" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>', $r, $s, esc($t)); utf8::encode($b); return $b; }

# style: dopisz żółte wypełnienie i 3 formaty (5 propozycja, 6 nagłówek propozycji, 7 tytuł sekcji)
my $sty = $tresc{'xl/styles.xml'};
my ($nf) = $sty =~ /<fills count="(\d+)"/;
my ($nx) = $sty =~ /<cellXfs count="(\d+)"/;
die "styles.xml: nieznany układ\n" unless defined $nf && defined $nx && $nx == 5;
$sty =~ s/<fills count="\d+">(.*?)<\/fills>/'<fills count="' . ($nf + 1) . "\">$1" . '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"\/><bgColor rgb="FFFFF2CC"\/><\/patternFill><\/fill><\/fills>'/se;
my $zf = $nf;
$sty =~ s/<cellXfs count="\d+">(.*?)<\/cellXfs>/'<cellXfs count="' . ($nx + 3) . "\">$1"
  . qq(<xf borderId="0" fillId="$zf" fontId="3" numFmtId="0" xfId="0" applyAlignment="1" applyFont="1" applyFill="1"><alignment horizontal="left" vertical="top" wrapText="1"\/><\/xf>)
  . qq(<xf borderId="0" fillId="$zf" fontId="1" numFmtId="0" xfId="0" applyAlignment="1" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center" wrapText="1"\/><\/xf>)
  . qq(<xf borderId="0" fillId="0" fontId="1" numFmtId="0" xfId="0" applyAlignment="1" applyFont="1"><alignment horizontal="left" vertical="center" wrapText="0"\/><\/xf>)
  . '<\/cellXfs>'/se;
$tresc{'xl/styles.xml'} = $sty;
my ($S_PROP, $S_NAGL, $S_TYT) = (5, 6, 7);

# arkusz
my $ark = $tresc{'xl/worksheets/sheet1.xml'};
my %pulpit;   # wiersz => pulpit (z kolumny A, przez sharedStrings)
my @ss;
while ($tresc{'xl/sharedStrings.xml'} =~ /<si>(.*?)<\/si>/gs) { my $s = $1; $s =~ s/<[^>]+>//g; push @ss, $s; }
while ($ark =~ /<c r="A(\d+)"[^>]*t="s"><v>(\d+)<\/v><\/c>/g) { $pulpit{$1} = $ss[$2]; }

$ark =~ s{<row r="1">(.*?)</row>}{
  '<row r="1">' . $1 . join('', map { kom($_->[0] . '1', $S_NAGL, $_->[1]) }
    (['F', 'Propozycja: elementy pulpitu'], ['G', 'Propozycja: zasady działania'], ['H', 'Propozycja: grafika'], ['I', 'Pytania'])) . '</row>'
}se;
for my $w (2 .. 25) {
  my $p = $pulpit{$w} or die "brak pulpitu w wierszu $w\n";
  my $d = $p =~ /^(LP|PP)/ ? $OBR : $P{$p} or die "brak propozycji dla $p\n";
  if (defined $d->[0]) {
    $ark =~ s{<c r="D$w" s="\d+"/>}{kom("D$w", $S_PROP, $d->[0])}e or die "D$w nie jest pusta\n";
  }
  my $dop = join('', map { $d->[$_ + 1] ne '' ? kom(('F', 'G', 'H', 'I')[$_] . $w, $S_PROP, $d->[$_ + 1]) : '' } 0 .. 3);
  $ark =~ s{(<row r="$w"[^>]*>.*?)</row>}{$1$dop</row>}s or die "brak wiersza $w\n";
}
my $nr = 27;
my $pod = '<row r="27">' . kom('A27', $S_TYT, 'Propozycje dla całej reformy (Claude, 05|12|16)') . '</row>';
for my $o (@OGOLNE) {
  $nr++;
  $pod .= qq(<row r="$nr">) . kom("C$nr", $S_PROP, $o->[0]) . kom("E$nr", $S_PROP, $o->[1]) . '</row>';
}
$ark =~ s{</sheetData>}{$pod</sheetData>} or die "brak sheetData\n";
$ark =~ s{</cols>}{<col customWidth="1" min="6" max="7" width="60"/><col customWidth="1" min="8" max="8" width="34"/><col customWidth="1" min="9" max="9" width="40"/></cols>}
  or die "brak cols\n";
$tresc{'xl/worksheets/sheet1.xml'} = $ark;

# ---------------------------------------------------------------------------------------------- zapis
my $z = IO::Compress::Zip->new($cel, Name => $nazwy[0], Method => ZIP_CM_DEFLATE, Minimal => 1) or die "zip: $ZipError\n";
for my $i (0 .. $#nazwy) {
  $z->newStream(Name => $nazwy[$i], Method => ZIP_CM_DEFLATE, Minimal => 1) if $i;
  $z->print($tresc{$nazwy[$i]});
}
$z->close;
print "$cel\n";
