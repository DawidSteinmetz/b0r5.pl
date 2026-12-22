-- 103 · OPEN TTD: automatyczne zlecenia ISD i złomowanie Venatorów (źródło: api/migracje/181_kontrakty_automat.sql).
-- Gdzie: hololink i hololink_i1, po 102. Ponowne wykonanie bezpieczne.
-- OPEN TTD: Imperium samo zleca budowę ISD, gdy na rynku stoczni pojawi się nadwyżka durastali, a MG zleca złomowanie Venatorów.
--   gosp_kontrakty_auto  jeden wiersz (id = 1): zasady automatu, zmienia je MG w panelu Gospodarka → Kontrakty
--   gosp_zlomowanie      rozbiórki Venatorów; złom trafia stopniowo na rynek planety od od_s do do_s
-- Kontrakt zlecony przez automat ma gosp_kontrakty.mg_id = ''. Za każdego zleconego ISD można zezłomować jednego Venatora;
-- ile ich czeka, liczy kod (zlecone ISD minus zlecone Venatory).
-- Logika: api/kontrakty.php (ktr_krok). Po 180. Ponowne wykonanie bezpieczne i nie zmienia zasad ustawionych przez MG.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_kontrakty_auto (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  wlaczone TINYINT(1) NOT NULL DEFAULT 1,
  prog DECIMAL(4,2) NOT NULL DEFAULT 0.50 COMMENT 'nadwyżka: o ile marż zapas durastali obniżył cenę',
  rownolegle TINYINT UNSIGNED NOT NULL DEFAULT 2 COMMENT 'najwięcej otwartych kontraktów naraz, razem ze zleconymi przez MG',
  planety VARCHAR(1000) NOT NULL COMMENT 'stocznie, które budują ISD, po przecinku',
  dni DECIMAL(7,1) NOT NULL DEFAULT 60 COMMENT 'czas budowy jednego okrętu w dniach świata',
  premia DECIMAL(4,2) NOT NULL DEFAULT 0.50,
  na_koniec DECIMAL(3,2) NOT NULL DEFAULT 0.30,
  udzial_max DECIMAL(3,2) NOT NULL DEFAULT 0.50
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_kontrakty_auto (id, planety) VALUES (1, 'Kuat,Corellia,Fondor,Sluis Van,Rendili,Bilbringi');

CREATE TABLE IF NOT EXISTS gosp_zlomowanie (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  planeta VARCHAR(160) NOT NULL,
  sztuk SMALLINT UNSIGNED NOT NULL COMMENT 'ile Venatorów',
  zlom_t DECIMAL(16,1) NOT NULL COMMENT 'złom ze wszystkich razem',
  od_s BIGINT NOT NULL,
  do_s BIGINT NOT NULL,
  wydano_do_s BIGINT NOT NULL COMMENT 'do tej chwili złom trafił już na rynek',
  status ENUM('trwa','koniec','przerwane') NOT NULL DEFAULT 'trwa',
  mg_id VARCHAR(40) NOT NULL DEFAULT '',
  KEY ix_gosp_zlomowanie_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v181-kontrakty-automat', 'OPEN TTD: automatyczne zlecenia ISD i złomowanie Venatorów')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
