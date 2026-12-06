#!/usr/bin/env bash
# Pomiar kosztu pojedynczych zapytań API na serwerze (bez obciążania): czas do pierwszego bajtu i etapy PHP
# z nagłówka Server-Timing (api/index.php: pomiar). Mieści się w limicie gościa (api/limity.php: 30/min).
#   bash narzedzia/obciazenie/pomiar.sh [adres] [powtórzeń]
# Wynik: mediana TTFB i mediany etapów (ms) dla każdego endpointu, a na końcu liczniki odczytów dokumentów.
adres=${1:-https://b0r5.pl}; ile=${2:-3}
URLS=(
  "api/?a=stan"
  "api/?a=holonet&publiczny=1"
  "api/?a=publiczne_towary"
  "api/?a=uklad&planeta=Hoth"
  "api/?a=mapa_dane&publiczny=1"
  "api/?a=publiczny_panel"
  "api/?a=ttd_mapa"
)
echo "statyka (punkt odniesienia): $(curl -s -o /dev/null -w '%{time_starttransfer}' "$adres/favicon.png") s"
for u in "${URLS[@]}"; do
  for ((i=0; i<ile; i++)); do
    curl -s -o /dev/null -D - -w "TTFB %{time_starttransfer} %{http_code}\n" "$adres/$u" | tr -d '\r'
    sleep 2.2   # 30 zapytań/min gościa
  done | U="$u" perl -ne '
    if (/^server-timing:\s*(.*)/i) { for (split /,\s*/, $1) { if (/^(\w+);dur=([\d.]+)/) { push @kol, $1 unless exists $e{$1}; $e{$1} .= "$2 " } $l = $1 if /desc="([^"]*)"/ } }
    if (/^TTFB ([\d.]+) (\d+)/) { push @t, $1*1000; $kod = $2 }
    END {
      my $med = sub { my @a = sort { $a <=> $b } split " ", shift; @a ? $a[int($#a/2)] : 0 };
      my @tt = sort { $a <=> $b } @t;
      printf "%-34s %s TTFB=%4.0f ms | %s%s\n", $ENV{U}, $kod, $tt[int($#tt/2)],
        join(" ", map { sprintf "%s=%.0f", $_, $med->($e{$_}) } grep { $_ ne "razem" } @kol) . (exists $e{razem} ? sprintf(" | PHP razem=%.0f", $med->($e{razem})) : " | (brak Server-Timing)"),
        $l ? "  [$l]" : "";
    }'
done
