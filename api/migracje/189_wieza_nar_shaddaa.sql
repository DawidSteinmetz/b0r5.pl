-- 189 · Nar Shaddaa: Wieża Centralna (najwyższy budynek w środku miasta) z dwoma salonami na szczycie.
-- Nazwy salonów wskazują widok z okna: SCENA_WIDOKI_MIEJSC w api/sceny.php. Ponowne wykonanie bezpieczne.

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

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v189-wieza-nar-shaddaa', 'Lokacje: Wieża Centralna Nar Shaddaa, okna na zachód i wschód')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
