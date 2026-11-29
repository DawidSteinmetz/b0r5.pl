-- 012 · Światy z unikalnymi surowcami i fundament transportu artefaktów (migracja 106).
-- Gdzie: hololink i hololink_i1 (ten sam plik w obu folderach). Po nim: 013 (paczka prywatna).

-- Gospodarka: światy z unikalnymi surowcami i fundament transportu artefaktów — 29|11|16.
--
-- 1. Unikaty galaktyki (kanon Star Wars): bakta z Thyferry, kolto z Manaan, medyczny ryll z Ryloth, koaksjum
--    i licencjonowany glitterstim z Kessel, drewno wroshyr z Kashyyyk, plazma z Naboo, wino z Alderaanu, klejnoty
--    corusca z Yavina, wyciągi z flory Felucii, nasiona z Ithoru, kryształy Christophsis, rhydonium z Abafar,
--    silniki jonowe Sienar z Lianny, minerały hiperpaliwowe z Mimbanu. Do tego kilka światów z towarami
--    powszechnymi (Chandrila, Dantooine, Agamar — żywność; Malastare — paliwo; Ord Ibanna — tibanna).
--    Kierunek dostaw: z Rubieży do Jądra (Coruscant, Kuat, Corellia, Carida, Anaxes, Fondor, Lothal, Denon,
--    Esseles, Zeltros, Chandrila). Wszystko to legalny obrót z rejestru B0R5 — szarej strefy (spice, koaksjum
--    poza licencją) tu nie ma. Wydajności modelowe (szczegolowosc = szacunek), ceny wzorem migracji 102.
-- 2. gosp_towary: cechy przewozu unikatów — unikat, ladunek_max_t (najwyżej tyle na jeden statek: szybkie, mniejsze
--    jednostki), kapitan_min_ranga (minimalna ranga Pilotażu albo Astronawigacji kapitana, EotE 0–5),
--    warunki_transportu. Mechanikę tras (api/ttd.php) trzeba jeszcze do nich podpiąć.
-- 3. Artefakty: konkretne przedmioty o własnym ID, dowożone konkretnemu NPC-owi. Zlecenia na artefakty to rzadkość
--    i premium; zwykle aktywuje je kartridż (migracja 098) — gracz wgrywa go do datapadu i dostaje współrzędne
--    (kartridze_planety) i treść zlecenia. Same artefakty, zlecenia i kartridże są tajne: wpisy tylko w prywatnych
--    paczkach SQL (repo jest publiczne), tu wyłącznie struktura.
-- Ukryte przed graczami pary wymiany (z A na B towar X, z B na A towar Y) — tylko w paczce prywatnej.
--
-- Ponowne wykonanie jest bezpieczne (kolumny przez information_schema, wiersze ON DUPLICATE KEY UPDATE).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------- 2. Cechy przewozu towarów ----------
SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'gosp_towary' AND column_name = 'unikat');
SET @sql := IF(@jest = 0, 'ALTER TABLE gosp_towary
  ADD COLUMN unikat TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''1 = surowiec unikalny, z jednego świata'',
  ADD COLUMN ladunek_max_t INT UNSIGNED NULL COMMENT ''najwyżej tyle ton na jeden statek (NULL = bez limitu)'',
  ADD COLUMN kapitan_min_ranga TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT ''minimalna ranga Pilotażu albo Astronawigacji kapitana (EotE)'',
  ADD COLUMN warunki_transportu VARCHAR(200) NOT NULL DEFAULT '''' COMMENT ''chłodzenie, stabilizacja, ochrona, dyskrecja''', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ---------- 1. Towary ----------
INSERT INTO gosp_towary (kod,nazwa,kategoria,ladownosc_t,klasa_transportu,zrodlo,cena_bazowa_kr_t,unikat,ladunek_max_t,kapitan_min_ranga,warunki_transportu) VALUES
('bakta','bakta','medycyna',400,'szybki frachtowiec chłodniczy','kanon: Thyferra (Xucphra, Zaltin)',180000,1,400,2,'chłodzenie, sterylne zbiorniki'),
('kolto','kolto','medycyna',600,'frachtowiec chłodniczy','kanon: Manaan',60000,1,600,1,'chłodzenie'),
('ryll_medyczny','ryll medyczny (licencja imperialna)','medycyna',100,'kurier opancerzony','kanon: Ryloth',240000,1,100,3,'ochrona, plomby celne'),
('glitterstim','glitterstim (licencjonowany)','medycyna',40,'kurier opancerzony','kanon: Kessel',900000,1,40,4,'ciemność, ochrona, plomby celne'),
('koaksjum','koaksjum (surowe hiperpaliwo)','paliwo',20,'kurier ze stabilizacją ładunku','kanon: Kessel',2500000,1,20,4,'stabilizacja, chłodzenie — niestabilne'),
('drewno_wroshyr','drewno wroshyr','luksus',8000,'frachtowiec drzewny','kanon: Kashyyyk',6000,1,8000,1,'osłona przed wilgocią'),
('plazma_naboo','plazma energetyczna Naboo','paliwo',2000,'tankowiec plazmowy','kanon: Naboo',9000,1,2000,1,'pojemniki magnetyczne'),
('wino_alderaanskie','wino alderaańskie','luksus',300,'jacht kurierski','kanon: Alderaan',35000,1,300,1,'stała temperatura, bez wstrząsów'),
('klejnoty_corusca','klejnoty corusca','luksus',1,'kurier opancerzony','kanon: Yavin (gazowy olbrzym)',60000000,1,1,4,'ochrona, dyskrecja'),
('wyciag_felucjanski','wyciągi z flory Felucii','medycyna',300,'szybki frachtowiec chłodniczy','kanon: Felucia',70000,1,300,2,'chłodzenie, kwarantanna'),
('nasiona_ithor','nasiona i sadzonki z Ithoru','zywnosc',800,'frachtowiec chłodniczy','kanon: Ithor',25000,1,800,1,'wilgotność, kwarantanna'),
('krysztaly_christophsis','kryształy Christophsis (optyka)','technika',1000,'frachtowiec kontenerowy','kanon: Christophsis',15000,1,1000,1,'amortyzacja'),
('rhydonium','rhydonium','paliwo',3000,'tankowiec ciśnieniowy','kanon: Abafar',20000,1,3000,3,'ciśnienie, izolacja — wybuchowe'),
('silniki_jonowe','silniki jonowe Sienar','technika',1500,'frachtowiec kontenerowy','Lianna — Sienar Fleet Systems',90000,1,1500,1,'zabezpieczenie kontenerów'),
('mineraly_hiperpaliwowe','minerały hiperpaliwowe','surowiec',20000,'frachtowiec rudowy','Mimban',3500,1,20000,1,'')
ON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa),kategoria=VALUES(kategoria),ladownosc_t=VALUES(ladownosc_t),klasa_transportu=VALUES(klasa_transportu),
  zrodlo=VALUES(zrodlo),cena_bazowa_kr_t=VALUES(cena_bazowa_kr_t),unikat=VALUES(unikat),ladunek_max_t=VALUES(ladunek_max_t),
  kapitan_min_ranga=VALUES(kapitan_min_ranga),warunki_transportu=VALUES(warunki_transportu);

INSERT INTO gosp_produkcja (planeta,towar,wydajnosc_t_doba,zrodlo) VALUES
('Thyferra','bakta',1800,'kanon'),
('Manaan','kolto',600,'kanon'),
('Ryloth','ryll_medyczny',120,'kanon'),
('Kessel','koaksjum',15,'kanon'),
('Kessel','glitterstim',40,'kanon'),
('Kashyyyk','drewno_wroshyr',60000,'kanon'),
('Naboo','plazma_naboo',25000,'kanon'),
('Naboo','zywnosc',2000000,'wygenerowane'),
('Alderaan','wino_alderaanskie',900,'kanon'),
('Alderaan','luksus',120000,'wygenerowane'),
('Yavin 4','klejnoty_corusca',1,'kanon'),
('Felucia','wyciag_felucjanski',400,'kanon'),
('Ithor','nasiona_ithor',3500,'kanon'),
('Christophsis','krysztaly_christophsis',4000,'kanon'),
('Abafar','rhydonium',9000,'kanon'),
('Lianna','silniki_jonowe',3500,'wygenerowane'),
('Mimban','mineraly_hiperpaliwowe',30000,'wygenerowane'),
('Chandrila','zywnosc',4500000,'wygenerowane'),
('Dantooine','zywnosc',2000000,'wygenerowane'),
('Agamar','zywnosc',900000,'wygenerowane'),
('Malastare','paliwo',3000000,'wygenerowane'),
('Ord Ibanna','tibanna',300000,'wygenerowane')
ON DUPLICATE KEY UPDATE wydajnosc_t_doba=VALUES(wydajnosc_t_doba),zrodlo=VALUES(zrodlo);

-- Rynek: produkcja i zużycie (t/d), ceny jak w 102 — indeks z bilansu i odległości do najbliższego producenta.
INSERT INTO gosp_rynek (planeta,towar,obieg,produkcja_t_doba,zuzycie_t_doba,cena_indeks,cena_kr_t,szczegolowosc,zrodlo,uwagi)
SELECT x.planeta,x.towar,'oficjalny_hurt',x.prod,x.kons,
 ROUND(LEAST(2.5,GREATEST(0.5,(1-0.30*(x.prod-x.kons)/NULLIF(x.prod+x.kons,0))*(1+0.00008*x.odl))),3),
 ROUND(x.cena*LEAST(2.5,GREATEST(0.5,(1-0.30*(x.prod-x.kons)/NULLIF(x.prod+x.kons,0))*(1+0.00008*x.odl))),2),
 'szacunek','wygenerowane',x.uwagi
FROM (
 SELECT a.planeta,a.towar,a.prod,a.kons,a.uwagi,t.cena_bazowa_kr_t AS cena,
  CASE WHEN a.prod>0 THEN 0 ELSE COALESCE((SELECT MIN(SQRT(POW(mp.x-pp.x,2)+POW(mp.y-pp.y,2)))
   FROM gosp_produkcja gp JOIN mapa_planety pp ON pp.nazwa=gp.planeta JOIN mapa_planety mp ON mp.nazwa=a.planeta
   WHERE gp.towar=a.towar AND gp.wydajnosc_t_doba>0),3000) END AS odl
 FROM (
  -- producenci unikatów i ich import
  SELECT 'Thyferra' AS planeta, 'bakta' AS towar, 1800 AS prod, 0 AS kons, 'eksport: zbiorniki Xucphra i Zaltin, monopol na baktę' AS uwagi
  UNION ALL SELECT 'Thyferra','zywnosc',0,900000,'import: dżungle zajęte uprawą alazhi i kavamu'
  UNION ALL SELECT 'Thyferra','elektronika',0,20000,'import: aparatura zbiorników'
  UNION ALL SELECT 'Manaan','kolto',600,0,'eksport: podwodne pola kolto, popyt maleje od wynalezienia bakty'
  UNION ALL SELECT 'Manaan','zywnosc',0,300000,'import'
  UNION ALL SELECT 'Ryloth','ryll_medyczny',120,0,'eksport: legalna partia na licencji imperialnej (lecznictwo)'
  UNION ALL SELECT 'Ryloth','zywnosc',0,1500000,'import: jaskiniowe miasta'
  UNION ALL SELECT 'Ryloth','elektronika',0,40000,'import'
  UNION ALL SELECT 'Kessel','koaksjum',15,0,'eksport: dostawy dla Imperialnej Floty (reszta poza rejestrem)'
  UNION ALL SELECT 'Kessel','glitterstim',40,0,'eksport: licencjonowana partia dla laboratoriów i lecznictwa'
  UNION ALL SELECT 'Kessel','zywnosc',0,200000,'import: kopalnie, obozy pracy'
  UNION ALL SELECT 'Kessel','paliwo',0,120000,'import: atmosfera wytwarzana sztucznie'
  UNION ALL SELECT 'Kashyyyk','drewno_wroshyr',60000,0,'eksport: wyręby imperialne (praca przymusowa Wookiee)'
  UNION ALL SELECT 'Kashyyyk','elektronika',0,15000,'import: administracja i garnizony'
  UNION ALL SELECT 'Naboo','plazma_naboo',25000,0,'eksport: plazma z rdzenia planety'
  UNION ALL SELECT 'Naboo','zywnosc',2000000,800000,'nadwyżka: Krainy Jezior i Wielkie Równiny'
  UNION ALL SELECT 'Naboo','elektronika',0,120000,'import'
  UNION ALL SELECT 'Alderaan','wino_alderaanskie',900,200,'eksport: winnice gór i wysp'
  UNION ALL SELECT 'Alderaan','luksus',120000,60000,'eksport: sztuka, tkaniny, wyroby rzemiosła'
  UNION ALL SELECT 'Alderaan','elektronika',0,300000,'import'
  UNION ALL SELECT 'Yavin 4','klejnoty_corusca',1,0,'eksport: kopalnie w atmosferze gazowego olbrzyma Yavin'
  UNION ALL SELECT 'Yavin 4','zywnosc',0,20000,'import: placówka górnicza'
  UNION ALL SELECT 'Yavin 4','paliwo',0,30000,'import'
  UNION ALL SELECT 'Felucia','wyciag_felucjanski',400,0,'eksport: zbiór i ekstrakcja leczniczej flory'
  UNION ALL SELECT 'Felucia','elektronika',0,10000,'import'
  UNION ALL SELECT 'Ithor','nasiona_ithor',3500,0,'eksport: Ithorianie sprzedają nasiona i sadzonki z rojów-statków'
  UNION ALL SELECT 'Ithor','elektronika',0,30000,'import'
  UNION ALL SELECT 'Christophsis','krysztaly_christophsis',4000,0,'eksport: kryształy do optyki i celowników'
  UNION ALL SELECT 'Christophsis','zywnosc',0,500000,'import'
  UNION ALL SELECT 'Abafar','rhydonium',9000,0,'eksport: rafinerie na pustyni Pustki'
  UNION ALL SELECT 'Abafar','zywnosc',0,50000,'import'
  UNION ALL SELECT 'Lianna','silniki_jonowe',3500,0,'eksport: Sienar Fleet Systems'
  UNION ALL SELECT 'Lianna','metale_rzadkie',0,40000,'import'
  UNION ALL SELECT 'Lianna','durastal',0,300000,'import'
  UNION ALL SELECT 'Lianna','elektronika',0,80000,'import'
  UNION ALL SELECT 'Mimban','mineraly_hiperpaliwowe',30000,0,'eksport: kopalnie imperialne'
  UNION ALL SELECT 'Mimban','zywnosc',0,200000,'import: garnizony'
  -- światy z towarami powszechnymi
  UNION ALL SELECT 'Chandrila','zywnosc',4500000,1200000,'eksport: rolnictwo'
  UNION ALL SELECT 'Chandrila','elektronika',0,200000,'import'
  UNION ALL SELECT 'Dantooine','zywnosc',2000000,100000,'eksport: równiny rolnicze'
  UNION ALL SELECT 'Agamar','zywnosc',900000,150000,'eksport: farmy'
  UNION ALL SELECT 'Malastare','paliwo',3000000,600000,'eksport: paliwo z metanu'
  UNION ALL SELECT 'Ord Ibanna','tibanna',300000,0,'eksport: kopalnie gazu w atmosferze'
  -- odbiorcy unikatów w Jądrze i światach wojskowych
  UNION ALL SELECT 'Coruscant','bakta',0,700,'import: szpitale stolicy'
  UNION ALL SELECT 'Coruscant','kolto',0,80,'import: kliniki niższych poziomów'
  UNION ALL SELECT 'Coruscant','ryll_medyczny',0,50,'import: lecznictwo'
  UNION ALL SELECT 'Coruscant','glitterstim',0,12,'import: laboratoria i służby'
  UNION ALL SELECT 'Coruscant','drewno_wroshyr',0,25000,'import: rezydencje i wnętrza'
  UNION ALL SELECT 'Coruscant','plazma_naboo',0,9000,'import: energetyka'
  UNION ALL SELECT 'Coruscant','wino_alderaanskie',0,400,'import: elity stolicy'
  UNION ALL SELECT 'Coruscant','klejnoty_corusca',0,1,'import: jubilerzy i kolekcjonerzy'
  UNION ALL SELECT 'Coruscant','wyciag_felucjanski',0,150,'import: koncerny farmaceutyczne'
  UNION ALL SELECT 'Coruscant','krysztaly_christophsis',0,1500,'import: optyka i elektronika'
  UNION ALL SELECT 'Kuat','koaksjum',0,6,'import: KDY — hipernapędy'
  UNION ALL SELECT 'Kuat','krysztaly_christophsis',0,800,'import: celowniki turbolaserów'
  UNION ALL SELECT 'Kuat','rhydonium',0,2000,'import: próby napędów'
  UNION ALL SELECT 'Kuat','mineraly_hiperpaliwowe',0,12000,'import: hipernapędy'
  UNION ALL SELECT 'Corellia','koaksjum',0,2,'import: CEC — hipernapędy'
  UNION ALL SELECT 'Corellia','mineraly_hiperpaliwowe',0,9000,'import: CEC'
  UNION ALL SELECT 'Corellia','drewno_wroshyr',0,15000,'import: wnętrza jachtów'
  UNION ALL SELECT 'Corellia','rhydonium',0,1500,'import'
  UNION ALL SELECT 'Carida','bakta',0,300,'import: Akademia Wojskowa'
  UNION ALL SELECT 'Anaxes','bakta',0,250,'import: baza floty'
  UNION ALL SELECT 'Anaxes','rhydonium',0,3000,'import: baza floty'
  UNION ALL SELECT 'Anaxes','koaksjum',0,3,'import: baza floty'
  UNION ALL SELECT 'Fondor','silniki_jonowe',0,1500,'import: stocznie'
  UNION ALL SELECT 'Fondor','koaksjum',0,4,'import: stocznie'
  UNION ALL SELECT 'Fondor','krysztaly_christophsis',0,900,'import: stocznie'
  UNION ALL SELECT 'Lothal','silniki_jonowe',0,1500,'import: fabryka myśliwców Sienar'
  UNION ALL SELECT 'Denon','plazma_naboo',0,8000,'import: energetyka miasta'
  UNION ALL SELECT 'Esseles','wyciag_felucjanski',0,200,'import: laboratoria'
  UNION ALL SELECT 'Esseles','bakta',0,150,'import: szpitale'
  UNION ALL SELECT 'Zeltros','wino_alderaanskie',0,200,'import: domy rozrywki'
  UNION ALL SELECT 'Chandrila','nasiona_ithor',0,1500,'import: farmy wzorcowe'
  UNION ALL SELECT 'Chandrila','wino_alderaanskie',0,150,'import'
 ) a JOIN gosp_towary t ON t.kod=a.towar
) x
ON DUPLICATE KEY UPDATE produkcja_t_doba=VALUES(produkcja_t_doba),zuzycie_t_doba=VALUES(zuzycie_t_doba),cena_indeks=VALUES(cena_indeks),
  cena_kr_t=VALUES(cena_kr_t),szczegolowosc=VALUES(szczegolowosc),zrodlo=VALUES(zrodlo),uwagi=VALUES(uwagi);

-- Stali odbiorcy (obiekty tła) i jawne kontrakty dostaw (gosp_linie, obieg oficjalny). Unikaty wożą szybkie,
-- mniejsze jednostki: ładunek jednego kursu = ladunek_max_t, odstęp = ładunek / zużycie na dobę.
INSERT INTO gosp_obiekty (id,planeta,nazwa,rodzaj,miejsce,szer,dl,kat_deg,opis) VALUES
(9001,'Coruscant','Imperialne Centrum Medyczne — składnica bakty','szpital','powierzchnia',12.400,-33.100,NULL,'Centralny magazyn bakty i środków leczniczych stolicy.'),
(9002,'Coruscant','Importerzy dzielnicy Uscru','handel','powierzchnia',-8.200,71.900,NULL,'Hurtownie towarów luksusowych dla elit stolicy.'),
(9003,'Coruscant','Elektrownie plazmowe sektora Senatu','energetyka','powierzchnia',3.900,15.500,NULL,'Odbiorca plazmy z Naboo.'),
(9004,'Kuat','KDY — wydział hipernapędów','stocznia','pierscien',NULL,NULL,212.000,'Montaż i próby hipernapędów niszczycieli.'),
(9005,'Carida','Akademia Wojskowa Carida — ambulatoria','wojsko','powierzchnia',-21.000,104.000,NULL,'Zaplecze medyczne akademii.'),
(9006,'Anaxes','Baza floty Anaxes — magazyny','wojsko','powierzchnia',34.600,-12.300,NULL,'Magazyny zaopatrzenia floty.'),
(9007,'Fondor','Stocznie Fondor — montaż napędów','stocznia','pierscien',NULL,NULL,48.000,'Montaż napędów okrętów.'),
(9008,'Lothal','Kompleks Sienar na Lothalu','fabryka','powierzchnia',18.200,-44.700,NULL,'Fabryka myśliwców TIE.'),
(9009,'Corellia','CEC — wydział hipernapędów','stocznia','pierscien',NULL,NULL,131.000,'Corellian Engineering Corporation.'),
(9010,'Chandrila','Farmy wzorcowe Chandrili','rolnictwo','powierzchnia',-5.100,38.800,NULL,'Hodowla odmian roślin.'),
(9011,'Denon','Sieć energetyczna Denon','energetyka','powierzchnia',22.700,-91.400,NULL,'Odbiorca plazmy z Naboo.'),
(9012,'Esseles','Laboratoria farmaceutyczne Esseles','szpital','powierzchnia',-31.300,7.600,NULL,'Przetwórstwo surowców leczniczych.'),
(9013,'Zeltros','Domy rozrywki Zeltros','handel','powierzchnia',9.800,122.300,NULL,'Odbiorca win i luksusu.')
ON DUPLICATE KEY UPDATE planeta=VALUES(planeta),nazwa=VALUES(nazwa),rodzaj=VALUES(rodzaj),miejsce=VALUES(miejsce),szer=VALUES(szer),
  dl=VALUES(dl),kat_deg=VALUES(kat_deg),opis=VALUES(opis);

INSERT INTO gosp_zuzycie (obiekt_id,towar,t_doba) VALUES
(9001,'bakta',500),(9001,'kolto',60),(9001,'ryll_medyczny',40),(9001,'wyciag_felucjanski',120),
(9002,'wino_alderaanskie',300),(9002,'drewno_wroshyr',20000),(9002,'klejnoty_corusca',0.5),
(9003,'plazma_naboo',9000),
(9004,'koaksjum',5),(9004,'mineraly_hiperpaliwowe',10000),(9004,'krysztaly_christophsis',700),
(9005,'bakta',250),
(9006,'bakta',200),(9006,'rhydonium',2500),(9006,'koaksjum',3),
(9007,'silniki_jonowe',1200),(9007,'koaksjum',3),(9007,'krysztaly_christophsis',800),
(9008,'silniki_jonowe',1400),
(9009,'mineraly_hiperpaliwowe',9000),(9009,'koaksjum',2),(9009,'drewno_wroshyr',12000),
(9010,'nasiona_ithor',1300),
(9011,'plazma_naboo',7000),
(9012,'wyciag_felucjanski',180),(9012,'bakta',150),
(9013,'wino_alderaanskie',180)
ON DUPLICATE KEY UPDATE t_doba=VALUES(t_doba);

-- Linie: id 90001+. predkosc_au_h — szybkie kursy unikatów 6–8, ciężkie 2,5–3; faza rozkłada starty.
INSERT INTO gosp_linie (id,obiekt_id,towar,producent,t_doba,ladownosc_t,klasa,odstep_s,predkosc_au_h,postoj_h,faza,obieg)
SELECT l.id,l.obiekt,l.towar,l.producent,z.t_doba,LEAST(t.ladownosc_t,COALESCE(t.ladunek_max_t,t.ladownosc_t)),t.klasa_transportu,
  GREATEST(600,ROUND(LEAST(t.ladownosc_t,COALESCE(t.ladunek_max_t,t.ladownosc_t))*86400/z.t_doba)),l.predkosc,l.postoj,l.faza,'oficjalny_hurt'
FROM (
  SELECT 90001 AS id, 9001 AS obiekt, 'bakta' AS towar, 'Thyferra' AS producent, 7.00 AS predkosc, 4.0 AS postoj, 0.1100 AS faza
  UNION ALL SELECT 90002,9001,'kolto','Manaan',5.00,4.0,0.5300
  UNION ALL SELECT 90003,9001,'ryll_medyczny','Ryloth',8.00,3.0,0.2700
  UNION ALL SELECT 90004,9001,'wyciag_felucjanski','Felucia',7.00,4.0,0.8100
  UNION ALL SELECT 90005,9002,'wino_alderaanskie','Alderaan',6.00,3.0,0.4400
  UNION ALL SELECT 90006,9002,'drewno_wroshyr','Kashyyyk',2.80,10.0,0.0700
  UNION ALL SELECT 90007,9002,'klejnoty_corusca','Yavin 4',8.00,2.0,0.6600
  UNION ALL SELECT 90008,9003,'plazma_naboo','Naboo',3.00,8.0,0.3300
  UNION ALL SELECT 90009,9004,'koaksjum','Kessel',8.00,3.0,0.9200
  UNION ALL SELECT 90010,9004,'mineraly_hiperpaliwowe','Mimban',2.50,12.0,0.1900
  UNION ALL SELECT 90011,9004,'krysztaly_christophsis','Christophsis',3.50,6.0,0.5800
  UNION ALL SELECT 90012,9005,'bakta','Thyferra',7.00,4.0,0.7400
  UNION ALL SELECT 90013,9006,'bakta','Thyferra',7.00,4.0,0.3600
  UNION ALL SELECT 90014,9006,'rhydonium','Abafar',3.00,8.0,0.2200
  UNION ALL SELECT 90015,9006,'koaksjum','Kessel',8.00,3.0,0.0500
  UNION ALL SELECT 90016,9007,'silniki_jonowe','Lianna',3.50,8.0,0.6100
  UNION ALL SELECT 90017,9007,'koaksjum','Kessel',8.00,3.0,0.4700
  UNION ALL SELECT 90018,9007,'krysztaly_christophsis','Christophsis',3.50,6.0,0.8800
  UNION ALL SELECT 90019,9008,'silniki_jonowe','Lianna',3.50,8.0,0.1500
  UNION ALL SELECT 90020,9009,'mineraly_hiperpaliwowe','Mimban',2.50,12.0,0.6900
  UNION ALL SELECT 90021,9009,'koaksjum','Kessel',8.00,3.0,0.3000
  UNION ALL SELECT 90022,9009,'drewno_wroshyr','Kashyyyk',2.80,10.0,0.5200
  UNION ALL SELECT 90023,9010,'nasiona_ithor','Ithor',5.00,5.0,0.4000
  UNION ALL SELECT 90024,9011,'plazma_naboo','Naboo',3.00,8.0,0.7700
  UNION ALL SELECT 90025,9012,'wyciag_felucjanski','Felucia',7.00,4.0,0.2500
  UNION ALL SELECT 90026,9012,'bakta','Thyferra',7.00,4.0,0.6300
  UNION ALL SELECT 90027,9013,'wino_alderaanskie','Alderaan',6.00,3.0,0.9500
) l
JOIN gosp_zuzycie z ON z.obiekt_id=l.obiekt AND z.towar=l.towar
JOIN gosp_towary t ON t.kod=l.towar
ON DUPLICATE KEY UPDATE obiekt_id=VALUES(obiekt_id),towar=VALUES(towar),producent=VALUES(producent),t_doba=VALUES(t_doba),
  ladownosc_t=VALUES(ladownosc_t),klasa=VALUES(klasa),odstep_s=VALUES(odstep_s),predkosc_au_h=VALUES(predkosc_au_h),
  postoj_h=VALUES(postoj_h),faza=VALUES(faza),obieg=VALUES(obieg);

-- ---------- 3. Artefakty (tylko struktura; wpisy w paczkach prywatnych) ----------
-- Artefakt: jeden konkretny przedmiot (relikt, dzieło sztuki, prototyp, dokumenty, klejnot), nie rodzaj towaru.
CREATE TABLE IF NOT EXISTS artefakty (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kod VARCHAR(40) NOT NULL,
  nazwa VARCHAR(160) NOT NULL,
  rodzaj VARCHAR(60) NOT NULL DEFAULT 'relikt' COMMENT 'relikt, dzieło sztuki, prototyp, dokumenty, klejnot, broń, inne',
  opis VARCHAR(2000) NOT NULL DEFAULT '',
  masa_kg DECIMAL(10,2) NOT NULL DEFAULT 1,
  gabaryt ENUM('kieszonkowy','skrzynka','skrzynia','kontener') NOT NULL DEFAULT 'skrzynka',
  wartosc_kr BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'wycena (dla nagród i ubezpieczenia)',
  warunki_transportu VARCHAR(200) NOT NULL DEFAULT '' COMMENT 'chłodzenie, stabilizacja, osłona przed skanerami…',
  planeta VARCHAR(160) NULL COMMENT 'gdzie jest teraz',
  lokalizacja_id BIGINT UNSIGNED NULL,
  posiadacz_podmiot_id BIGINT UNSIGNED NULL,
  stan ENUM('ukryty','na_miejscu','w_transporcie','dostarczony','utracony') NOT NULL DEFAULT 'ukryty',
  utworzono TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_artefakty_kod (kod),
  KEY ix_artefakty_planeta (planeta),
  FOREIGN KEY (lokalizacja_id) REFERENCES lokalizacje (id) ON DELETE SET NULL,
  FOREIGN KEY (posiadacz_podmiot_id) REFERENCES podmioty (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Zlecenie przewozu artefaktu do konkretnego NPC-a. Rzadkie i premium. status:
--   ukryte    — istnieje w świecie, gracze go nie widzą (czeka na kartridż albo decyzję MG),
--   aktywne   — dostępne dla kont, które je aktywowały (artefakty_zlecenia_dostep),
--   przyjete / w_drodze / dostarczone / nieudane / anulowane — przebieg w interfejsie transportu (firma, statek, kapitan).
-- Wymagania przewozu: kapitan z co najmniej daną rangą Pilotażu albo Astronawigacji, statek nie większy niż
-- statek_max_ladownosc_t (mała, szybka jednostka), zwykle dyskrecja. Czasy w sekundach świata (czas_teraz()).
CREATE TABLE IF NOT EXISTS artefakty_zlecenia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  artefakt_id BIGINT UNSIGNED NOT NULL,
  zleceniodawca_podmiot_id BIGINT UNSIGNED NULL COMMENT 'NPC albo instytucja zlecająca',
  odbiorca_osoba_id BIGINT UNSIGNED NULL COMMENT 'NPC, któremu trzeba doręczyć (osoby)',
  odbiorca_opis VARCHAR(200) NOT NULL DEFAULT '' COMMENT 'jak go rozpoznać, hasło, gdzie bywa',
  odbior_planeta VARCHAR(160) NOT NULL COMMENT 'skąd zabrać',
  odbior_lokalizacja_id BIGINT UNSIGNED NULL,
  cel_planeta VARCHAR(160) NOT NULL COMMENT 'dokąd dowieźć',
  cel_lokalizacja_id BIGINT UNSIGNED NULL,
  nagroda_kr BIGINT UNSIGNED NOT NULL DEFAULT 0,
  zaliczka_kr BIGINT UNSIGNED NOT NULL DEFAULT 0,
  termin_s BIGINT NULL COMMENT 'najpóźniej (chwila świata); NULL — bez terminu',
  kapitan_min_ranga TINYINT UNSIGNED NOT NULL DEFAULT 3,
  statek_max_ladownosc_t INT UNSIGNED NULL COMMENT 'NULL — dowolny statek',
  dyskrecja TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = bez rejestru B0R5, nie pojawia się w danych publicznych',
  kartridz_id BIGINT UNSIGNED NULL COMMENT 'kartridż aktywujący zlecenie (datapad ze współrzędnymi i treścią)',
  status ENUM('ukryte','aktywne','przyjete','w_drodze','dostarczone','nieudane','anulowane') NOT NULL DEFAULT 'ukryte',
  firma_id VARCHAR(40) NULL COMMENT 'firma przewozowa, która przyjęła zlecenie',
  statek_id VARCHAR(40) NULL,
  kapitan_klucz VARCHAR(200) NULL COMMENT 'ttd_kapitanowie.klucz',
  przyjeto_s BIGINT NULL,
  dostarczono_s BIGINT NULL,
  tresc VARCHAR(4000) NOT NULL DEFAULT '' COMMENT 'treść zlecenia widoczna po aktywacji',
  uwagi_mg VARCHAR(1000) NOT NULL DEFAULT '',
  utworzono TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_artefakty_zlecenia_status (status),
  KEY ix_artefakty_zlecenia_kartridz (kartridz_id),
  FOREIGN KEY (artefakt_id) REFERENCES artefakty (id) ON DELETE CASCADE,
  FOREIGN KEY (zleceniodawca_podmiot_id) REFERENCES podmioty (id) ON DELETE SET NULL,
  FOREIGN KEY (odbiorca_osoba_id) REFERENCES osoby (podmiot_id) ON DELETE SET NULL,
  FOREIGN KEY (odbior_lokalizacja_id) REFERENCES lokalizacje (id) ON DELETE SET NULL,
  FOREIGN KEY (cel_lokalizacja_id) REFERENCES lokalizacje (id) ON DELETE SET NULL,
  FOREIGN KEY (kartridz_id) REFERENCES kartridze (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Konta, które zlecenie aktywowały (wgrany kartridż albo decyzja MG). Tylko one je widzą.
CREATE TABLE IF NOT EXISTS artefakty_zlecenia_dostep (
  zlecenie_id BIGINT UNSIGNED NOT NULL,
  konto_login VARCHAR(64) NOT NULL,
  zrodlo ENUM('kartridz','mg') NOT NULL DEFAULT 'kartridz',
  kartridz_egzemplarz_id BIGINT UNSIGNED NULL,
  aktywowano TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (zlecenie_id, konto_login),
  FOREIGN KEY (zlecenie_id) REFERENCES artefakty_zlecenia (id) ON DELETE CASCADE,
  FOREIGN KEY (kartridz_egzemplarz_id) REFERENCES kartridze_egzemplarze (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Historia artefaktu: gdzie był, u kogo, co się działo (odbiór, przejęcie, kontrola celna, doręczenie).
CREATE TABLE IF NOT EXISTS artefakty_historia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  artefakt_id BIGINT UNSIGNED NOT NULL,
  chwila_s BIGINT NOT NULL COMMENT 'chwila świata',
  zdarzenie VARCHAR(40) NOT NULL COMMENT 'odnaleziony, odebrany, w_drodze, kontrola, przejety, dostarczony, utracony',
  planeta VARCHAR(160) NULL,
  podmiot_id BIGINT UNSIGNED NULL,
  zlecenie_id BIGINT UNSIGNED NULL,
  opis VARCHAR(500) NOT NULL DEFAULT '',
  KEY ix_artefakty_historia (artefakt_id, chwila_s),
  FOREIGN KEY (artefakt_id) REFERENCES artefakty (id) ON DELETE CASCADE,
  FOREIGN KEY (zlecenie_id) REFERENCES artefakty_zlecenia (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v106-gospodarka-unikaty', 'Światy z unikalnymi surowcami (bakta, koaksjum, wroshyr…), cechy przewozu unikatów, fundament transportu artefaktów')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
