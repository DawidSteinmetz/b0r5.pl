-- 094 · Economy 2.0: skład durastali z cersją (źródło: api/migracje/174_durastal_receptura.sql).
-- Gdzie: hololink i hololink_i1, po 092. Ponowne wykonanie bezpieczne.
-- Economy 2.0: skład durastali zgodny ze światem gry. Obok żelaza i węgla cersja (zersium) oraz śladowo lommit, karwanium,
-- meleenium i neutronium. Durastal ze złomu bez zmian: złom ma już te domieszki.
-- Zmienia tylko recepturę durastal_z_rudy. Po 172. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO gosp_receptury_towary (receptura, rola, towar, na_tone) VALUES
  ('durastal_z_rudy', 'we', 'ruda_zelaza', 1.6),
  ('durastal_z_rudy', 'we', 'wegiel', 0.5),
  ('durastal_z_rudy', 'we', 'zersium', 0.02),
  ('durastal_z_rudy', 'we', 'lommit', 0.02),
  ('durastal_z_rudy', 'we', 'karwanium', 0.004),
  ('durastal_z_rudy', 'we', 'meleenium', 0.002),
  ('durastal_z_rudy', 'we', 'neutronium', 0.001)
ON DUPLICATE KEY UPDATE na_tone = VALUES(na_tone);

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v174-durastal-receptura', 'Economy 2.0: durastal z rudy żelaza, węgla, cersji i domieszek')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
