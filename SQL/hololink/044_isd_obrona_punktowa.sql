-- 044 · Obrona punktowa ISD na burcie (dane jak w api/migracje/075_mostek_dane_walka.sql, powtarzalnej) — 05|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna z instancją). Kolejność dowolna, bezpieczna do ponowienia.
-- 60 działek obrony punktowej ISD I (nr 101–160) przesuniętych na obrys burty zmierzony na rysunku z radaru
-- (assets/sylwetki/isd_i.png): dotąd prosta od dziobu do (±0,29; 0,41) rozjeżdżała się z burtą ku rufie.
-- Źródło: narzedzia/mostek/dane/uzbrojenie.py (_PD_ISD_L, _PD_ISD_P); rysunek: narzedzia/mostek/wydruk/isd_i_punkty.svg.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE profile_klas_uzbrojenie SET x = -0.0057, y = -0.4847, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 101;
UPDATE profile_klas_uzbrojenie SET x = -0.0143, y = -0.4542, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 102;
UPDATE profile_klas_uzbrojenie SET x = -0.0239, y = -0.4226, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 103;
UPDATE profile_klas_uzbrojenie SET x = -0.0363, y = -0.3921, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 104;
UPDATE profile_klas_uzbrojenie SET x = -0.0411, y = -0.3615, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 105;
UPDATE profile_klas_uzbrojenie SET x = -0.0506, y = -0.3309, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 106;
UPDATE profile_klas_uzbrojenie SET x = -0.0602, y = -0.2994, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 107;
UPDATE profile_klas_uzbrojenie SET x = -0.0697, y = -0.2689, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 108;
UPDATE profile_klas_uzbrojenie SET x = -0.0764, y = -0.2383, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 109;
UPDATE profile_klas_uzbrojenie SET x = -0.0802, y = -0.2068, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 110;
UPDATE profile_klas_uzbrojenie SET x = -0.0917, y = -0.1762, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 111;
UPDATE profile_klas_uzbrojenie SET x = -0.0993, y = -0.1457, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 112;
UPDATE profile_klas_uzbrojenie SET x = -0.1079, y = -0.1151, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 113;
UPDATE profile_klas_uzbrojenie SET x = -0.1184, y = -0.0836, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 114;
UPDATE profile_klas_uzbrojenie SET x = -0.1356, y = -0.053, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 115;
UPDATE profile_klas_uzbrojenie SET x = -0.1433, y = -0.0224, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 116;
UPDATE profile_klas_uzbrojenie SET x = -0.15, y = 0.0081, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 117;
UPDATE profile_klas_uzbrojenie SET x = -0.1605, y = 0.0396, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 118;
UPDATE profile_klas_uzbrojenie SET x = -0.1643, y = 0.0702, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 119;
UPDATE profile_klas_uzbrojenie SET x = -0.1815, y = 0.1008, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 120;
UPDATE profile_klas_uzbrojenie SET x = -0.1882, y = 0.1313, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 121;
UPDATE profile_klas_uzbrojenie SET x = -0.1977, y = 0.1628, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 122;
UPDATE profile_klas_uzbrojenie SET x = -0.2073, y = 0.1934, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 123;
UPDATE profile_klas_uzbrojenie SET x = -0.213, y = 0.224, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 124;
UPDATE profile_klas_uzbrojenie SET x = -0.2225, y = 0.2555, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 125;
UPDATE profile_klas_uzbrojenie SET x = -0.2292, y = 0.2861, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 126;
UPDATE profile_klas_uzbrojenie SET x = -0.2397, y = 0.3166, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 127;
UPDATE profile_klas_uzbrojenie SET x = -0.2512, y = 0.3472, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 128;
UPDATE profile_klas_uzbrojenie SET x = -0.2627, y = 0.3787, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 129;
UPDATE profile_klas_uzbrojenie SET x = -0.2674, y = 0.4093, luk_srodek_deg = -73.3 WHERE profil_kod = 'ISD_I' AND nr = 130;
UPDATE profile_klas_uzbrojenie SET x = 0.0057, y = -0.4847, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 131;
UPDATE profile_klas_uzbrojenie SET x = 0.0143, y = -0.4542, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 132;
UPDATE profile_klas_uzbrojenie SET x = 0.0239, y = -0.4236, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 133;
UPDATE profile_klas_uzbrojenie SET x = 0.0363, y = -0.3921, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 134;
UPDATE profile_klas_uzbrojenie SET x = 0.042, y = -0.3615, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 135;
UPDATE profile_klas_uzbrojenie SET x = 0.0516, y = -0.3309, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 136;
UPDATE profile_klas_uzbrojenie SET x = 0.0592, y = -0.3004, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 137;
UPDATE profile_klas_uzbrojenie SET x = 0.0697, y = -0.2698, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 138;
UPDATE profile_klas_uzbrojenie SET x = 0.0764, y = -0.2393, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 139;
UPDATE profile_klas_uzbrojenie SET x = 0.0812, y = -0.2077, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 140;
UPDATE profile_klas_uzbrojenie SET x = 0.0888, y = -0.1772, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 141;
UPDATE profile_klas_uzbrojenie SET x = 0.0993, y = -0.1466, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 142;
UPDATE profile_klas_uzbrojenie SET x = 0.107, y = -0.116, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 143;
UPDATE profile_klas_uzbrojenie SET x = 0.1146, y = -0.0855, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 144;
UPDATE profile_klas_uzbrojenie SET x = 0.1347, y = -0.0549, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 145;
UPDATE profile_klas_uzbrojenie SET x = 0.1433, y = -0.0234, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 146;
UPDATE profile_klas_uzbrojenie SET x = 0.15, y = 0.0072, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 147;
UPDATE profile_klas_uzbrojenie SET x = 0.1605, y = 0.0377, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 148;
UPDATE profile_klas_uzbrojenie SET x = 0.1652, y = 0.0683, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 149;
UPDATE profile_klas_uzbrojenie SET x = 0.1805, y = 0.0989, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 150;
UPDATE profile_klas_uzbrojenie SET x = 0.1882, y = 0.1294, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 151;
UPDATE profile_klas_uzbrojenie SET x = 0.1977, y = 0.1609, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 152;
UPDATE profile_klas_uzbrojenie SET x = 0.2063, y = 0.1915, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 153;
UPDATE profile_klas_uzbrojenie SET x = 0.2139, y = 0.2221, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 154;
UPDATE profile_klas_uzbrojenie SET x = 0.2225, y = 0.2526, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 155;
UPDATE profile_klas_uzbrojenie SET x = 0.2292, y = 0.2832, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 156;
UPDATE profile_klas_uzbrojenie SET x = 0.2388, y = 0.3138, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 157;
UPDATE profile_klas_uzbrojenie SET x = 0.2493, y = 0.3453, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 158;
UPDATE profile_klas_uzbrojenie SET x = 0.2627, y = 0.3758, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 159;
UPDATE profile_klas_uzbrojenie SET x = 0.2674, y = 0.4064, luk_srodek_deg = 73.6 WHERE profil_kod = 'ISD_I' AND nr = 160;
