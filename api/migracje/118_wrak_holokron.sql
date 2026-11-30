-- Śledztwo przy wraku Jedi (narzedzia/planety/MECHANIKA.md 13): kto pierwszy znalazł holokron na końcu tropu
-- (wrak → obóz ocalałych → jaskinia). Zgłasza prototyp przez api/?a=wrak_zglos {co: 'holokron'}. Wymaga 117.

ALTER TABLE planety_wraki
  ADD COLUMN holokron_utc DATETIME NULL AFTER odnalazl_konto,
  ADD COLUMN holokron_konto VARCHAR(64) NULL AFTER holokron_utc;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v118-wrak-holokron', 'Wrak Jedi: zapis pierwszego znalazcy holokronu')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
