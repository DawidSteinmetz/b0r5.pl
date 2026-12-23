-- 114 · Nar Shaddaa: Wieża Centralna i dwa salony z oknami na zachód i wschód (źródło: api/migracje/189_wieza_nar_shaddaa.sql).
-- Gdzie: hololink i hololink_i1. Razem z api/sceny.php i js/rdzen. Na końcu kontrola: ma pokazać 3 wiersze. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @pl := (SELECT id FROM mapa_planety WHERE nazwa = 'Nar Shaddaa' LIMIT 1);
SET @miasto := (SELECT id FROM lokalizacje WHERE planeta_id = @pl AND nazwa = 'Nar Shaddaa — aglomeracja miejska' LIMIT 1);

INSERT INTO lokalizacje (typ, rodzaj, rodzic_id, uklad_id, planeta_id, nazwa, x_km, y_km, publiczna, status, opis)
SELECT 'budynek', 'inne', @miasto, NULL, @pl, 'Wieża Centralna Nar Shaddaa', 0.6, 0.4, 1, 'aktywna',
  '[LORE: AUTORSKI] Najwyższy budynek księżyca, w samym środku miasta. Z najwyższych pięter widać dachy wszystkich innych wież.'
FROM DUAL WHERE @pl IS NOT NULL
ON DUPLICATE KEY UPDATE id = id;

SET @wieza := (SELECT id FROM lokalizacje WHERE planeta_id = @pl AND nazwa = 'Wieża Centralna Nar Shaddaa' LIMIT 1);

INSERT INTO lokalizacje (typ, rodzaj, rodzic_id, uklad_id, planeta_id, nazwa, x_km, y_km, publiczna, status, opis)
SELECT 'lokacja', 'inne', @wieza, NULL, @pl, s.nazwa, 0.6, 0.4, 1, 'aktywna', s.opis
FROM (
  SELECT 'Wieża Centralna — Salon Zachodni' AS nazwa, '[LORE: AUTORSKI] Salon na najwyższym piętrze wieży, z wielkim oknem na zachód. O zmierzchu słońce chowa się tu za dachami miasta.' AS opis
  UNION ALL
  SELECT 'Wieża Centralna — Salon Wschodni', '[LORE: AUTORSKI] Salon na najwyższym piętrze wieży, z wielkim oknem na wschód. O świcie słońce wschodzi tu nad dachami miasta.'
) s WHERE @wieza IS NOT NULL
ON DUPLICATE KEY UPDATE id = lokalizacje.id;

SELECT id, nazwa, rodzic_id, x_km, y_km FROM lokalizacje WHERE planeta_id = @pl AND nazwa LIKE 'Wieża Centralna%';
