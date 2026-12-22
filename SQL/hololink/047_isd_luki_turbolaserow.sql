-- 047 · Łuki turbolaserów ISD do przodu (dane jak w api/migracje/075_mostek_dane_walka.sql, powtarzalnej) — 06|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna z instancją). Kolejność dowolna, bezpieczna do ponowienia.
-- 8 wież turbolaserów ISD I (nr 1–8): łuk ostrzału ±115° wokół 55° od dziobu (dotąd ±100° wokół trawersu — do przodu
-- tylko wąski klin ±10°). Teraz obie baterie biją cel przed dziobem w ±60°, burta jak dotąd, rufa za nadbudówką wolna.
-- Źródło: narzedzia/mostek/dane/uzbrojenie.py.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE profile_klas_uzbrojenie SET luk_srodek_deg = -55, luk_pol_deg = 115 WHERE profil_kod = 'ISD_I' AND rodzaj = 'turbolaser' AND x < 0;
UPDATE profile_klas_uzbrojenie SET luk_srodek_deg = 55, luk_pol_deg = 115 WHERE profil_kod = 'ISD_I' AND rodzaj = 'turbolaser' AND x > 0;
