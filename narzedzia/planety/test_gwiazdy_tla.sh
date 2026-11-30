#!/bin/sh
# Zgodność generatora gwiazd tła: js/rdzen/gwiazdy_tla.js (mapa) i api/gwiazdy_tla.php (serwer) muszą dawać
# te same gwiazdy. Porównuje gwiazdy w promieniu R pc od punktu (domyślnie Zephyria, 40 pc).
# Użycie: sh narzedzia/planety/test_gwiazdy_tla.sh [x y R]
cd "$(dirname "$0")/../.." || exit 1
X=${1:-8340.1} Y=${2:--2755.6} R=${3:-40}
JS=$(node --input-type=module -e "
import * as g from './js/rdzen/gwiazdy_tla.js';
const { X0, Y0, KAFEL } = g.SIATKA, x = $X, y = $Y, R = $R, w = [];
for (let tx = Math.floor((x - R - X0) / KAFEL); tx <= Math.floor((x + R - X0) / KAFEL); tx++)
  for (let ty = Math.floor((Y0 - y - R) / KAFEL); ty <= Math.floor((Y0 - y + R) / KAFEL); ty++)
    for (let i = 0; i < g.liczbaWKaflu(tx, ty); i++) { if (!g.istnieje(tx, ty, i)) continue; const s = g.gwiazda(tx, ty, i);
      if (Math.hypot(s.x - x, s.y - y) <= R) w.push([g.oznaczenie(s), s.x.toFixed(6), s.y.toFixed(6), s.typ, s.towarzysz ? s.towarzysz.typ : ''].join(' | ')); }
console.log(w.sort().join('\n'));")
PHP=$(php -r "
require 'api/gwiazdy_tla.php';
\$w = [];
foreach (gt_przy($X, $Y, $R) as \$s) \$w[] = implode(' | ', [\$s['oznaczenie'], number_format(\$s['x'], 6, '.', ''), number_format(\$s['y'], 6, '.', ''), \$s['typ'], \$s['towarzysz'] ?? '']);
sort(\$w); echo implode(\"\n\", \$w), \"\n\";")
if [ "$JS" = "$PHP" ]; then echo "OK: $(echo "$JS" | wc -l) gwiazd zgodnych w promieniu $R pc od ($X, $Y)"; else
  echo "RÓŻNICA JS / PHP:"; T=$(mktemp -d); echo "$JS" > "$T/js"; echo "$PHP" > "$T/php"; diff "$T/js" "$T/php" | head -20; rm -r "$T"; exit 1
fi
