-- 067 · Rozmieszczenie uzbrojenia ISD z rysunku (dane jak w api/migracje/075_mostek_dane_walka.sql, powtarzalnej) — 12|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna z instancją). Kolejność dowolna, bezpieczna do ponowienia.
-- 60 działek obrony punktowej (nr 101–160): 32 na grzbiecie, 12 od spodu, po 8 w rowie każdej burty; baterie jonowe (9, 10)
-- na nadbudówce. Zastępuje 044 i łuki turbolaserów z 047 (±115° wokół 55° od dziobu).
-- Źródło: narzedzia/mostek/dane/uzbrojenie.py.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE profile_klas_uzbrojenie SET x = -0.1458, y = 0.3154, luk_srodek_deg = -55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 1;
UPDATE profile_klas_uzbrojenie SET x = -0.1458, y = 0.2773, luk_srodek_deg = -55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 2;
UPDATE profile_klas_uzbrojenie SET x = -0.1458, y = 0.2389, luk_srodek_deg = -55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 3;
UPDATE profile_klas_uzbrojenie SET x = -0.1458, y = 0.2011, luk_srodek_deg = -55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 4;
UPDATE profile_klas_uzbrojenie SET x = 0.1458, y = 0.3154, luk_srodek_deg = 55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 5;
UPDATE profile_klas_uzbrojenie SET x = 0.1458, y = 0.2773, luk_srodek_deg = 55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 6;
UPDATE profile_klas_uzbrojenie SET x = 0.1458, y = 0.2389, luk_srodek_deg = 55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 7;
UPDATE profile_klas_uzbrojenie SET x = 0.1458, y = 0.2011, luk_srodek_deg = 55.0, luk_pol_deg = 115.0 WHERE profil_kod = 'ISD_I' AND nr = 8;
UPDATE profile_klas_uzbrojenie SET x = -0.0386, y = 0.1369, luk_srodek_deg = 0.0, luk_pol_deg = 180.0 WHERE profil_kod = 'ISD_I' AND nr = 9;
UPDATE profile_klas_uzbrojenie SET x = 0.0386, y = 0.1369, luk_srodek_deg = 0.0, luk_pol_deg = 180.0 WHERE profil_kod = 'ISD_I' AND nr = 10;
UPDATE profile_klas_uzbrojenie SET x = -0.0059, y = -0.4928, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 101;
UPDATE profile_klas_uzbrojenie SET x = -0.0287, y = -0.4348, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 102;
UPDATE profile_klas_uzbrojenie SET x = -0.0393, y = -0.3954, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 103;
UPDATE profile_klas_uzbrojenie SET x = -0.0683, y = -0.2966, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 104;
UPDATE profile_klas_uzbrojenie SET x = -0.0626, y = -0.2643, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 105;
UPDATE profile_klas_uzbrojenie SET x = -0.001, y = -0.2549, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 106;
UPDATE profile_klas_uzbrojenie SET x = -0.0224, y = -0.1677, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 107;
UPDATE profile_klas_uzbrojenie SET x = -0.0926, y = -0.1562, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 108;
UPDATE profile_klas_uzbrojenie SET x = -0.0972, y = -0.1415, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 109;
UPDATE profile_klas_uzbrojenie SET x = -0.1015, y = -0.1082, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 110;
UPDATE profile_klas_uzbrojenie SET x = -0.0754, y = -0.0783, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 111;
UPDATE profile_klas_uzbrojenie SET x = -0.0856, y = -0.0118, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 112;
UPDATE profile_klas_uzbrojenie SET x = -0.0527, y = 0.0357, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 113;
UPDATE profile_klas_uzbrojenie SET x = -0.1518, y = 0.0551, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 114;
UPDATE profile_klas_uzbrojenie SET x = -0.0837, y = 0.0935, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 115;
UPDATE profile_klas_uzbrojenie SET x = -0.001, y = 0.1292, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 116;
UPDATE profile_klas_uzbrojenie SET x = -0.0841, y = 0.1329, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 117;
UPDATE profile_klas_uzbrojenie SET x = -0.1987, y = 0.1405, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 118;
UPDATE profile_klas_uzbrojenie SET x = -0.2038, y = 0.1597, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 119;
UPDATE profile_klas_uzbrojenie SET x = -0.0601, y = 0.17, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 120;
UPDATE profile_klas_uzbrojenie SET x = -0.1003, y = 0.1732, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 121;
UPDATE profile_klas_uzbrojenie SET x = -0.1004, y = 0.217, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 122;
UPDATE profile_klas_uzbrojenie SET x = -0.2266, y = 0.2351, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 123;
UPDATE profile_klas_uzbrojenie SET x = -0.1015, y = 0.2623, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 124;
UPDATE profile_klas_uzbrojenie SET x = -0.1822, y = 0.2709, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 125;
UPDATE profile_klas_uzbrojenie SET x = -0.0827, y = 0.2964, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 126;
UPDATE profile_klas_uzbrojenie SET x = -0.2562, y = 0.35, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 127;
UPDATE profile_klas_uzbrojenie SET x = -0.1167, y = 0.3871, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 128;
UPDATE profile_klas_uzbrojenie SET x = -0.1171, y = 0.3893, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 129;
UPDATE profile_klas_uzbrojenie SET x = -0.0136, y = 0.3987, luk_srodek_deg = -73.3, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 130;
UPDATE profile_klas_uzbrojenie SET x = 0.0059, y = -0.4928, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 131;
UPDATE profile_klas_uzbrojenie SET x = 0.0287, y = -0.4348, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 132;
UPDATE profile_klas_uzbrojenie SET x = 0.0393, y = -0.3954, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 133;
UPDATE profile_klas_uzbrojenie SET x = 0.0683, y = -0.2966, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 134;
UPDATE profile_klas_uzbrojenie SET x = 0.0626, y = -0.2643, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 135;
UPDATE profile_klas_uzbrojenie SET x = 0.0224, y = -0.1677, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 136;
UPDATE profile_klas_uzbrojenie SET x = 0.0926, y = -0.1562, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 137;
UPDATE profile_klas_uzbrojenie SET x = 0.0972, y = -0.1415, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 138;
UPDATE profile_klas_uzbrojenie SET x = 0.1015, y = -0.1082, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 139;
UPDATE profile_klas_uzbrojenie SET x = 0.0754, y = -0.0783, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 140;
UPDATE profile_klas_uzbrojenie SET x = 0.0856, y = -0.0118, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 141;
UPDATE profile_klas_uzbrojenie SET x = 0.001, y = 0.0182, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 142;
UPDATE profile_klas_uzbrojenie SET x = 0.0527, y = 0.0357, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 143;
UPDATE profile_klas_uzbrojenie SET x = 0.1518, y = 0.0551, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 144;
UPDATE profile_klas_uzbrojenie SET x = 0.0837, y = 0.0935, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 145;
UPDATE profile_klas_uzbrojenie SET x = 0.0841, y = 0.1329, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 146;
UPDATE profile_klas_uzbrojenie SET x = 0.1987, y = 0.1405, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 147;
UPDATE profile_klas_uzbrojenie SET x = 0.2038, y = 0.1597, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 148;
UPDATE profile_klas_uzbrojenie SET x = 0.0601, y = 0.17, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 149;
UPDATE profile_klas_uzbrojenie SET x = 0.1003, y = 0.1732, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 150;
UPDATE profile_klas_uzbrojenie SET x = 0.001, y = 0.212, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 151;
UPDATE profile_klas_uzbrojenie SET x = 0.1004, y = 0.217, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 152;
UPDATE profile_klas_uzbrojenie SET x = 0.2266, y = 0.2351, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 153;
UPDATE profile_klas_uzbrojenie SET x = 0.1015, y = 0.2623, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 154;
UPDATE profile_klas_uzbrojenie SET x = 0.1822, y = 0.2709, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 155;
UPDATE profile_klas_uzbrojenie SET x = 0.0827, y = 0.2964, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 156;
UPDATE profile_klas_uzbrojenie SET x = 0.2562, y = 0.35, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 157;
UPDATE profile_klas_uzbrojenie SET x = 0.1167, y = 0.3871, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 158;
UPDATE profile_klas_uzbrojenie SET x = 0.1171, y = 0.3893, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 159;
UPDATE profile_klas_uzbrojenie SET x = 0.0136, y = 0.3987, luk_srodek_deg = 73.6, luk_pol_deg = 90.0 WHERE profil_kod = 'ISD_I' AND nr = 160;
