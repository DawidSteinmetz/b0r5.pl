-- Dane 12 układów wycofano z rejestru publicznego. Numer migracji zostaje.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja,opis)
VALUES ('v63-rozrzut-ukladow-severiana','Dane wycofane z rejestru publicznego')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
