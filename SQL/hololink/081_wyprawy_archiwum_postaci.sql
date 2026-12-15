-- 081 · Wyprawy: archiwum postaci, także poległych (źródło: api/migracje/161_wyprawy_archiwum_postaci.sql).
-- Gdzie: tylko hololink, po 080. Najpierw wgrać pliki. Ponowne wykonanie bezpieczne.
-- Wyprawy: postacie graczy nigdy nie znikają razem z wyprawą. Skasowanie wyprawy odpina je (wyprawa_id = NULL),
-- także polegle, które zostają w archiwum ze swoim stanem. Do tej pory klucz obcy kasował je kaskadowo.
-- api/wyprawy.php odpina postacie sam; ten klucz to zabezpieczenie, gdyby wyprawę usunięto inaczej.
-- Wykonać po wgraniu plików. Ponowne wykonanie bezpieczne.

SET @kask := (SELECT COUNT(*) > 0 FROM information_schema.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'fk_wyprawy_postacie_wyprawa' AND DELETE_RULE = 'CASCADE');
SET @sql := IF(@kask, 'ALTER TABLE wyprawy_postacie DROP FOREIGN KEY fk_wyprawy_postacie_wyprawa', 'DO 0');
PREPARE zmiana FROM @sql; EXECUTE zmiana; DEALLOCATE PREPARE zmiana;

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'fk_wyprawy_postacie_wyprawa');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy_postacie ADD CONSTRAINT fk_wyprawy_postacie_wyprawa FOREIGN KEY (wyprawa_id) REFERENCES wyprawy (id) ON DELETE SET NULL', 'DO 0');
PREPARE zmiana FROM @sql; EXECUTE zmiana; DEALLOCATE PREPARE zmiana;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v161-wyprawy-archiwum-postaci', 'Wyprawy: postacie graczy zostają po skasowaniu wyprawy, także polegle')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
