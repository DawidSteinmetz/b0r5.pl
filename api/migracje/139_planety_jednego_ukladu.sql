-- 139: kilka planet w jednym układzie ze wspólnym słońcem (api/astro.php). Same planety: SQL/*/048–053. Bezpieczna do ponowienia.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Kolejna planeta układu: uklad_planeta_id = główna planeta (wspólne słońce), orbita_wzgledna = wielokrotność jej orbity.
SET @jest := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'planety_cykle' AND COLUMN_NAME = 'uklad_planeta_id');
SET @sql := IF(@jest = 0, 'ALTER TABLE planety_cykle ADD COLUMN uklad_planeta_id INT UNSIGNED NULL, ADD COLUMN orbita_wzgledna DECIMAL(10,4) NULL', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;
