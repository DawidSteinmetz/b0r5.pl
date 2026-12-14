#!/bin/sh
# Składa js/rdzen/plynne.js (jeden moduł dla gry, folder narzedzia/ nie idzie na serwer) z bryly, pozy, zestawy, manekin, glowa3d, zbroja i plynne.
# Uruchomić po każdej zmianie któregoś z nich: sh narzedzia/postacie/zbuduj_plynne.sh
cd "$(dirname "$0")" || exit 1
W=../../js/rdzen/plynne.js
{
  echo "// PLIK SKŁADANY: nie poprawiać tutaj, tylko w narzedzia/postacie/ i uruchomić narzedzia/postacie/zbuduj_plynne.sh."
  echo "// Płynna postać: ciało z części (nogi, tułów, ręce) poruszane szkieletem, w WebGL 2. Ten sam plik działa jako wątek liczący siatki."
  for m in bryly pozy zestawy manekin glowa3d zbroja plynne; do
    perl -0777 -e '
      my ($m) = @ARGV; open(my $f, "<", "$m.js") or die $!; my $k = do { local $/; <$f> }; $k =~ s/\r//g;
      my %e; $e{$1} = 1 while $k =~ /^export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/mg;
      if ($k =~ /^export\s+const\s+[^;\n]*/m) { while ($k =~ /^export\s+const\s+([A-Z_]+ = [^;\n]*?);/mg) { my $l = $1; $e{$1} = 1 while $l =~ /(?:^|, )([A-Z][A-Z_0-9]*) = /g; } }
      $k =~ s/^import\s*\{(.*?)\}\s*from\s*\x27\.\/(\w+)\.js\x27;/my ($a, $b) = ($1, $2); $a =~ s, as ,: ,g; "const {$a} = M_$b;"/gmes;
      $k =~ s/^export\s+//mg; print "const M_$m = (() => {\n$k\nreturn { ", join(", ", sort keys %e), " };\n})();\n";' $m
  done
  echo "export const { STROJE, CZYNNOSCI, wczytajCzynnosci, KROK_S, pozaW, ruch, przejscie, miejsceGlowy, czescModelu, nazwaPlecaka, ubior, ikona, scena } = M_plynne;"
  echo "export const { siatkaGlowy, katWidoku, POLE, WIDOKI } = M_glowa3d;"
  echo "if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { for (const n of e.data) { const gl = typeof n === 'object', m = gl ? siatkaGlowy(n.widoki, n.gatunek, n.punkty) : czescModelu(n); self.postMessage({ n: gl ? n.glowa : n, gl, m }, [m.V.buffer, m.I.buffer]); } };"
} > $W
ls -l $W
