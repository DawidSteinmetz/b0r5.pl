#!/usr/bin/env bash
# Rampa obciążenia (test 6|12|16): rampa.sh <nazwa> <plik_url> <czas_etapu_s> <klienci...>
# Plik z adresami: jeden adres względny w linii (np. api/?a=stan). Uwaga: od poziomów łącza (api/limity.php) gość
# ma 30 zapytań/min — rampa z jednego adresu mierzy wtedy głównie odmowy 429; do pomiaru kosztu służy pomiar.sh.
# Każdy klient w pętli pobiera kolejne adresy z listy. Przerwanie, gdy błędy >5% albo p95 > 10 s.
nazwa=$1; lista=$2; czas=$3; shift 3
wyn=$(dirname "$0")/wyniki_$nazwa; mkdir -p "$wyn"
mapfile -t URLS < "$lista"
klient() { # $1=id $2=plik $3=koniec
  local i=$1
  while [ "$(date +%s)" -lt "$3" ]; do
    u=${URLS[$((i % ${#URLS[@]}))]}; i=$((i+1))
    curl -s -o /dev/null --max-time 30 -H "User-Agent: b0r5-test-obciazenia" \
      -w "%{http_code} %{time_total} $u\n" "https://b0r5.pl/$u" >> "$2.$1"
  done
}
for n in "$@"; do
  plik="$wyn/n$n.log"; : > "$plik"; koniec=$(( $(date +%s) + czas ))
  for ((k=0; k<n; k++)); do klient $k "$plik" $koniec & done; wait
  cat "$plik".* | tr -d "" > "$plik"; rm -f "$plik".*
  linia=$(perl -ane '$n++; $e++ if $F[0] !~ /^[23]/; push @t,$F[1];
    END { @t=sort{$a<=>$b}@t; $p=sub{$t[int($_[0]*$#t)]};
      printf "%d zapytań %.1f/s błędy %.1f%% p50=%.2fs p95=%.2fs max=%.2fs\n",
        $n, $n/'"$czas"', 100*$e/$n, $p->(.5), $p->(.95), $t[-1] }' "$plik")
  echo "[$nazwa] klienci=$n: $linia"
  bl=$(echo "$linia" | perl -ne 'print /błędy ([\d.]+)%/ ? $1 : 100')
  p95=$(echo "$linia" | perl -ne 'print /p95=([\d.]+)s/ ? $1 : 99')
  if perl -e "exit !($bl > 5 || $p95 > 10)"; then echo "[$nazwa] PRÓG przekroczony — stop"; break; fi
  sleep 10
done
