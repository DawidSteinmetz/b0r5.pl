-- 008 · Coruscant w gospodarce (migracja api/migracje/102_gospodarka_coruscant.sql) — 29|11|16.
-- Gdzie: hololink ORAZ hololink_i1.
-- Coruscant: największa gospodarka galaktyki (wątek „OPEN TTD”) — 29|11|16.
-- Ekumenopolis: stolica, finanse, administracja, przemysł wysokich technologii, droidy, medycyna, dobra luksusowe.
-- Prawie nic nie wydobywa i nie uprawia — żywność, paliwo, durastal i metale sprowadza w ogromnych ilościach
-- (na mapie towarów: wielkie czerwone niedobory). Legalne PKB ok. 260 mld kr na dobę — kilka razy więcej niż
-- następne planety (Tibro, Hijo ~55 mld). Wydajności i zużycie są modelowe (szczegolowosc = szacunek, bez obiektów).
-- Ceny jak w migracjach 054–059: indeks z bilansu (nadwyżka taniej, niedobór drożej) i odległości do producenta.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Nowe towary wysokiej wartości (kategorie medycyna i technika — kolory na mapie są już przewidziane).
INSERT INTO gosp_towary (kod,nazwa,kategoria,ladownosc_t,klasa_transportu,zrodlo,cena_bazowa_kr_t) VALUES
('droidy','droidy i roboty usługowe','technika',3000,'frachtowiec kontenerowy','wygenerowane',26000),
('medykamenty','medykamenty i sprzęt medyczny','medycyna',2000,'frachtowiec chłodniczy','wygenerowane',45000),
('dobra_konsumpcyjne','dobra konsumpcyjne','przemysl',8000,'frachtowiec kontenerowy','wygenerowane',4000)
ON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa),kategoria=VALUES(kategoria),ladownosc_t=VALUES(ladownosc_t),
  klasa_transportu=VALUES(klasa_transportu),cena_bazowa_kr_t=VALUES(cena_bazowa_kr_t);

INSERT INTO gosp_produkcja (planeta,towar,wydajnosc_t_doba,zrodlo) VALUES
('Coruscant','elektronika',6000000,'wygenerowane'),
('Coruscant','droidy',2500000,'wygenerowane'),
('Coruscant','medykamenty',900000,'wygenerowane'),
('Coruscant','luksus',1800000,'wygenerowane'),
('Coruscant','dobra_konsumpcyjne',8000000,'wygenerowane'),
('Coruscant','komponenty_stoczniowe',1200000,'wygenerowane')
ON DUPLICATE KEY UPDATE wydajnosc_t_doba=VALUES(wydajnosc_t_doba),zrodlo=VALUES(zrodlo);

-- Rynek Coruscant: produkcja i zużycie (t/d). Indeks ceny: (1 − 0,30 × bilans/obrót) × (1 + 0,00008 × odległość
-- do najbliższego producenta, gdy samej produkcji brak), w granicach 0,5–2,5.
INSERT INTO gosp_rynek (planeta,towar,obieg,produkcja_t_doba,zuzycie_t_doba,cena_indeks,cena_kr_t,szczegolowosc,zrodlo,uwagi)
SELECT 'Coruscant',x.towar,'oficjalny_hurt',x.prod,x.kons,
 ROUND(LEAST(2.5,GREATEST(0.5,(1-0.30*(x.prod-x.kons)/NULLIF(x.prod+x.kons,0))*(1+0.00008*x.odl))),3),
 ROUND(x.cena*LEAST(2.5,GREATEST(0.5,(1-0.30*(x.prod-x.kons)/NULLIF(x.prod+x.kons,0))*(1+0.00008*x.odl))),2),
 'szacunek','wygenerowane',x.uwagi
FROM (
 SELECT a.towar,a.prod,a.kons,a.uwagi,t.cena_bazowa_kr_t AS cena,
  CASE WHEN a.prod>0 THEN 0 ELSE COALESCE((SELECT MIN(SQRT(POW(mp.x-pp.x,2)+POW(mp.y-pp.y,2)))
   FROM gosp_produkcja gp JOIN mapa_planety pp ON pp.nazwa=gp.planeta JOIN mapa_planety mp ON mp.nazwa='Coruscant'
   WHERE gp.towar=a.towar AND gp.wydajnosc_t_doba>0),3000) END AS odl
 FROM (
  SELECT 'elektronika' AS towar, 6000000 AS prod, 2200000 AS kons, 'eksport: Coruscant Engineering i dzielnice przemysłowe' AS uwagi
  UNION ALL SELECT 'droidy', 2500000, 700000, 'eksport: fabryki droidów niższych poziomów'
  UNION ALL SELECT 'medykamenty', 900000, 400000, 'eksport: koncerny farmaceutyczne i kliniki stołeczne'
  UNION ALL SELECT 'luksus', 1800000, 1100000, 'eksport i konsumpcja elit stolicy'
  UNION ALL SELECT 'dobra_konsumpcyjne', 8000000, 6500000, 'produkcja masowa dla bilionów mieszkańców'
  UNION ALL SELECT 'komponenty_stoczniowe', 1200000, 600000, 'orbitalne stocznie remontowe'
  UNION ALL SELECT 'zywnosc', 0, 150000000, 'import: ekumenopolis bez rolnictwa'
  UNION ALL SELECT 'paliwo', 0, 9000000, 'import: energetyka i ruch orbitalny'
  UNION ALL SELECT 'tibanna', 0, 500000, 'import: energetyka i uzbrojenie'
  UNION ALL SELECT 'durastal', 0, 4000000, 'import: przebudowa poziomów miasta'
  UNION ALL SELECT 'metale_rzadkie', 0, 350000, 'import: przemysł elektroniczny'
  UNION ALL SELECT 'czesci_maszyn', 0, 900000, 'import: utrzymanie infrastruktury'
  UNION ALL SELECT 'nawozy', 0, 200000, 'import: farmy hydroponiczne na dachach'
 ) a JOIN gosp_towary t ON t.kod=a.towar
) x
ON DUPLICATE KEY UPDATE produkcja_t_doba=VALUES(produkcja_t_doba),zuzycie_t_doba=VALUES(zuzycie_t_doba),cena_indeks=VALUES(cena_indeks),
  cena_kr_t=VALUES(cena_kr_t),szczegolowosc=VALUES(szczegolowosc),zrodlo=VALUES(zrodlo),uwagi=VALUES(uwagi);

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v102-gospodarka-coruscant', 'Coruscant: największa gospodarka galaktyki (high-tech, droidy, medycyna, luksus; ogromny import żywności)')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
