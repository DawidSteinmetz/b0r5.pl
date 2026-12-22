-- 104 · OPEN TTD: zlecone ISD II stają się ISD I (źródło: api/migracje/182_kontrakty_isd1.sql).
-- Gdzie: hololink i hololink_i1, po 102.
-- OPEN TTD: kontrakty zlecone z typem Imperial II dostają typ Imperial I. W tym czasie ISD II nie był jeszcze zaprojektowany.
-- Zmienia tylko nazwę typu: etapy, dostawy, wypłaty i postęp zostają. Wykonać raz, po 180 i po wgraniu api/kontrakty.php.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE gosp_kontrakty SET typ = 'Gwiezdny Niszczyciel typu Imperial I' WHERE typ = 'Gwiezdny Niszczyciel typu Imperial II';
