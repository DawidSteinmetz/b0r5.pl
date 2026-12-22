-- OPEN TTD: kontrakty zlecone z typem Imperial II dostają typ Imperial I. W tym czasie ISD II nie był jeszcze zaprojektowany.
-- Zmienia tylko nazwę typu: etapy, dostawy, wypłaty i postęp zostają. Wykonać raz, po 180 i po wgraniu api/kontrakty.php.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE gosp_kontrakty SET typ = 'Gwiezdny Niszczyciel typu Imperial I' WHERE typ = 'Gwiezdny Niszczyciel typu Imperial II';
