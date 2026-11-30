# Wywiad — szpiedzy, misje i raporty

Stan: etapy 1–3 (30|11|16). Kod: `api/wywiad.php`, `js/aplikacje/wywiad.js`, migracje `api/migracje/113_wywiad.sql`
`114_wywiad_kontrwywiad.sql` i `115_wywiad_rynek.sql` (SQL/021–023 w obu bazach).

## 1. Założenia

- Każdy gracz może zdobyć informację o innym graczu, NPC, firmie albo statku na trzy sposoby:
  1. **wynająć szpiega NPC**,
  2. **pójść sam** (ta sama mechanika, ale rzuca karta postaci gracza),
  3. **zgłosić sesję z MG**, który prowadzi scenę i na końcu wydaje raport.
- Szpieg to zwykły NPC, tak jak kapitan transportowca: `podmioty` + `osoby` (rola „Szpieg”), **pełna karta EotE**
  (`eote_cv_*`) i ukryte cechy (`osoby_statystyki`: lojalność, konspiracja). Nie ma osobnej „statystyki szpiega”.
  Wszystko liczy się z kart: cecha + ranga umiejętności → pula kości EotE.
- Nie ma jednego „poziomu szpiega”. Liczy się, **czy jego karta pasuje do warunków misji**. Kameleon z Oszustwem 5 i
  Komputerami 2 szybko wejdzie do biura, ale długo łamie terminal (a każda godzina w środku to ryzyko). Haker z
  Oszustwem 2 i Komputerami 5 do biura nie wejdzie, ale znajdzie węzeł holonetu i zgra dane z zewnątrz. Jest
  bezpiecznie, za to deszyfracja trwa tydzień, a dane są już nieświeże.
- Wynik to **raport**: zamrożony stan danych z chwili pozyskania (czas świata), z jakością 1–5. Jakość decyduje, ile pól
  widać (reszta jest zaczerniona), i z wiarygodnością przechodzi na pakiet wiedzy (przekazanie innemu graczowi).
- Działa tak samo w grze właściwej i w instancjach (własny zegar: `czas_teraz()`).

## 2. Dwanaście kategorii informacji

| Kod | Kategoria | Cele | Co zawiera raport | Źródło |
|---|---|---|---|---|
| `finanse` | Finansowe | gracz, firma | saldo, przepływy z ostatnich 30 dni, główni kontrahenci, ostatnie transakcje | bank |
| `lokalizacja` | Lokalizacyjne | gracz, NPC, statek, firma | gdzie jest teraz, miejsce, pokład, cel i ETA lotu; siedziba i budynki firmy | karta, `mapa_obiekty`, rozkazy skoków |
| `osobowe` | Osobowe | gracz, NPC | gatunek, wiek, status prawny i list gończy, kontakty, motywacja, zobowiązanie | karta, EotE |
| `kompetencje` | Kompetencje (teczka) | gracz, NPC, firma | opracowana dokumentacja: cechy, umiejętności, talenty; dla firmy: kapitanowie i ich karty | EotE |
| `flota` | Skład floty | gracz, firma | statki, klasy, ładowność, kapitanowie, stan | firmy, `ttd_kapitanowie`, `mapa_obiekty` |
| `technika` | Stan techniczny | statek, firma | paliwo, sprawność reaktora i hipernapędu, osłony, kadłub, naprawy w doku | `mapa_naped_jednostki`, `stocznia_naprawy` |
| `szlaki` | Szlaki i logistyka | firma, statek | trasy, cykl kursu, ładunek na pokładzie, ostatnie kursy | `ttd_trasy`, `ttd_kursy` |
| `zlecenia` | Zlecenia specjalne | firma, gracz | przyjęte i dostępne zlecenia na artefakty; dobry raport **daje dostęp do zlecenia** | `artefakty_zlecenia` |
| `gospodarka` | Gospodarcze | firma | magazyn, zakłady, budynki, kredyt, koszty doby | firmy, TTD |
| `lacznosc` | Łączność | gracz, firma | przechwycone wiadomości: nadawca, czas, tytuł (przy wysokiej jakości także treść) | skrzynki, powiadomienia |
| `zabezpieczenia` | Zabezpieczenia | wszystkie | poziom ochrony celu, kontrwywiad, wcześniejsze wykryte próby; **daje kości wzmocnienia** kolejnym misjom przeciw temu celowi | `wywiad_ochrona`, `wywiad_slady` |
| `organizacja` | Organizacyjne | gracz, firma, NPC | frakcja, oddział, ranga; członkowie firmy i ich role; pracodawca NPC | konta, firmy, `osoby` |

Kategorię wybiera się przy zleceniu. Triumf na etapie pozyskania dokłada drugą, pokrewną kategorię (np. przy
finansach organizację).

## 3. Podejścia (warunki misji)

Misja to **cel + kategoria + podejście**. Podejście to ciąg etapów, a każdy etap jest testem EotE:

- **umiejętności**: lista dopuszczonych; liczy się najlepsza pula wykonawcy, czyli max(cecha, ranga) kości, z czego
  min(cecha, ranga) to biegłość,
- **trudność**: bazowa + modyfikator z poziomu ochrony celu (1–5). Przy ochronie 4–5 jedna lub dwie kości trudności
  zamieniają się na wyzwanie,
- **czas próby**: bazowy × (1,6 − 0,2 × najlepsza ranga), więc niska ranga oznacza długą robotę,
- **miejsce**: `w_srodku` (waga 1), `przy_celu` (0,25) albo `zdalnie` (0). Każda godzina przy celu dokłada podejrzenia
  (ochrona × 0,07 × waga),
- **próby**: przy porażce próba przepada (czas leci), podejrzenie rośnie, najwyżej 3 próby, potem misja jest przerwana.

Skutki rzutu:

| Wynik | Skutek |
|---|---|
| sukcesy netto | etap zaliczony; nadwyżka skraca czas; sukcesy etapów `pozyskanie`/`opracowanie` podnoszą jakość raportu |
| przewagi | każda zbija 0,5 podejrzenia; 2 przewagi na etapie opracowania = +1 jakości |
| zagrożenia | +1 podejrzenia × waga miejsca (zdalnie: +0,3 — ślady w logach) |
| triumf | +1 jakości; na etapie pozyskania dodatkowa kategoria |
| rozpacz | w środku: natychmiastowy alarm; zdalnie: ślad u celu i −1 jakości (uszkodzone dane) |

**Alarm**: podejrzenie ≥ 8 + ranga Opanowania wykonawcy (najwyżej 10). Wtedy test ucieczki (Skradanie,
Koordynacja, Atletyka albo Oszustwo, trudność 2 + ochrona/2):

- udana ucieczka: misja przepada, szpieg jest **spalony u celu** (30 dni świata bez misji przeciw niemu), cel dostaje
  ślad „próba infiltracji”,
- nieudana: szpieg **zatrzymany** (`osoby.stan`), cel dostaje ślad z jego imieniem. Przesłuchanie: Dyscyplina z Wolą
  przeciw 3. Porażka ujawnia celowi zleceniodawcę.

Po udanej misji z podejrzeniem ≥ 4 cel i tak dostaje ślad bez nazwiska („ktoś interesował się…”).

### Podejścia w etapie 1

| Kod | Podejście | Dla celów | Etapy (umiejętności · trudność · czas · miejsce) | Charakter |
|---|---|---|---|---|
| `przykrywka` | Przykrywka pracownika | firma, NPC | legenda i wejście (Oszustwo/Urok · 2 · 4 h · środek) → dojście do terminala (Skradanie/Krętactwo/Oszustwo · 2 · 2 h · środek) → **pozyskanie**: łamanie terminala (Komputery · 2 · 6 h · środek) → wyjście (Opanowanie/Oszustwo · 1 · 1 h · środek) | szybko, ryzykownie |
| `wezel` | Węzeł holonetu | gracz, firma, statek | namierzenie skrzynki (Komputery/Percepcja/Mechanika · 2 · 12 h · przy celu) → podpięcie (Mechanika/Komputery · 2 · 3 h · przy celu) → **pozyskanie**: zgranie pakietów (Komputery · 1 · 24 h · zdalnie) → **opracowanie**: deszyfracja (Komputery/W: Edukacja · 3 · 96 h · zdalnie) | wolno, bezpiecznie, dane starzeją się w trakcie |
| `informator` | Kupiony informator | gracz, NPC, firma, statek | typowanie słabego ogniwa (Znajomość ulicy/Percepcja/W: Półświatek · 2 · 24 h · przy celu) → werbunek (Negocjacje/Urok/Zastraszanie · 2 · 4 h · przy celu, łapówka) → **pozyskanie**: odbiór (Opanowanie/Skradanie · 1 · 2 h · przy celu) | średnio; dużo zależy od rozmowy |
| `wlamanie` | Włamanie nocą | firma, statek | rozpoznanie (Percepcja/Czujność · 1 · 6 h · przy celu) → wejście (Skradanie/Krętactwo · 2 · 1 h · środek) → **pozyskanie**: sejf lub terminal (Krętactwo/Komputery/Mechanika · 2 · 2 h · środek) → odwrót (Atletyka/Koordynacja/Skradanie · 1 · 1 h · środek) | bardzo szybko, bardzo ryzykownie |
| `nacisk` | Nacisk na pracownika | gracz, NPC, firma | znalezienie słabego ogniwa (Znajomość ulicy/Percepcja · 1 · 12 h · przy celu) → **pozyskanie**: zastraszenie (Zastraszanie/Bijatyka · 2 · 2 h · przy celu, zagrożenia ×2) | tanio i szybko, zostawia ślady |
| `obserwacja` | Obserwacja i ogon | gracz, NPC, statek | ustalenie bywania (Znajomość ulicy/Percepcja · 1 · 12 h · przy celu) → **pozyskanie**: ogon (Skradanie/Percepcja/Pilotaż planetarny · 2 · 24 h · przy celu) | tylko lokalizacja, osobowe, organizacja, zabezpieczenia |
| `rejestry` | Rejestry portowe | statek, firma | dostęp do kapitanatu (Oszustwo/Negocjacje/Komputery · 2 · 6 h · przy celu) → **pozyskanie**: przegląd logów (Komputery/Percepcja/Mechanika · 1 · 12 h · zdalnie) | tylko lokalizacja, technika, szlaki, flota |
| `kadry` | Archiwum kadr | gracz, NPC, firma | dostęp do akt (Komputery/Oszustwo · 2 · 8 h · przy celu) → **pozyskanie**: kopia akt (Komputery/Skradanie · 2 · 3 h · środek) → **opracowanie**: profil (W: Edukacja/Percepcja/W: Ksenologia · 2 · 24 h · zdalnie) | tylko kompetencje, osobowe, organizacja |

Każde podejście ma listę kategorii, które może dostarczyć. Aplikacja pokazuje tylko pasujące pary.

## 4. Przebieg w czasie

1. **Zlecenie**: wybór wykonawcy, celu, kategorii i podejścia. Przed startem aplikacja pokazuje **prognozę**
   (200 symulacji): czas (mediana i rozrzut), szansę powodzenia, ryzyko spalenia, ryzyko śladu. Bez raportu
   `zabezpieczenia` o celu prognoza zakłada ochronę 3 („szacunek”).
2. **Start**: opłata z rachunku zleceniodawcy (honorarium = stawka × prognozowane doby, plus koszty podejścia,
   np. łapówka). Serwer od razu rozgrywa całą misję z ziarna i zapisuje **plan**: etapy z chwilami świata.
   Nic się już nie przelosuje.
3. **Podróż**: jeśli szpieg jest na innej planecie niż cel, najpierw leci (3 h + 1 h na 150 pc).
4. **Ujawnianie**: gracz widzi etapy w miarę upływu czasu świata (w toku, zaliczony, porażka, alarm).
5. **Pozyskanie**: przy pierwszym odczycie po chwili pozyskania serwer zamraża dane celu (migawka). Opracowanie (deszyfracja,
   profil) dzieje się potem, więc raport z węzła holonetu jest „sprzed tygodnia”.
6. **Raport** trafia do teczki zleceniodawcy. Raport `zlecenia` o jakości ≥ 3 dopisuje konto do
   `artefakty_zlecenia_dostep` (źródło `wywiad`).

## 5. Szpiedzy do wynajęcia

- Losowani deterministycznie, jak kapitanowie w porcie: planeta × okres (2 doby świata) × numer. Wszyscy gracze na
  planecie widzą tych samych. Do bazy trafia dopiero wynajęty.
- Profile mieszane, nie czyste archetypy: kameleon (Oszustwo, Urok, Opanowanie), haker (Komputery, Mechanika, W: Edukacja),
  włamywacz (Skradanie, Krętactwo, Koordynacja), zbir (Zastraszanie, Bijatyka, Znajomość ulicy), łącznik (Znajomość ulicy,
  W: Półświatek, Negocjacje), analityk (Percepcja, W: Edukacja, W: Ksenologia). Każdy dostaje 1–2 profile i 2–3 losowe
  umiejętności spoza nich, więc „Blef 5, Komputery 2” i „Blef 2, Komputery 5” zdarzają się naturalnie.
- Wynajęty szpieg zostaje w **siatce** gracza (stawka płatna tylko za misje), aż go zwolni albo szpieg zostanie spalony
  lub zatrzymany. Siatka liczy najwyżej 6 osób.
- Gracz widzi pełną kartę EotE swojego szpiega, a u kandydatów cechy i wszystkie umiejętności (rozmowa w kantynie).
  Lojalność i konspiracja są ukryte (widzi je MG).

### Balans (400 symulacji, ochrona 3, bez rozpoznania)

| Wykonawca | Przykrywka: szansa / spalenie / czas | Węzeł holonetu | Kupiony informator |
|---|---|---|---|
| Kameleon (Oszustwo 5, Komputery 2, Spryt 4) | 71% / 8% / 17 h | 51% / 0% / 9 dób | 90% / 0% / 40 h |
| Haker (Oszustwo 2, Komputery 5, Intelekt 4) | 18% / 46% / 14 h | 97% / 0% / 67 h | 46% / 0% / 58 h |
| Przeciętny (wszystko 2) | 20% / 60% | 39% / 0% | 51% / 0% |

Przy ochronie 4 spalenia rosną nierówno: kameleon w przykrywce z 8% do 47%, haker z 46% do 69% (w węźle z 0% do 18%),
a kupiony informator z 0% do 31–40%. Wtedy opłaca się najpierw rozpoznać zabezpieczenia
(kości wzmocnienia). Symulację da się powtórzyć w przeglądarce, bo to ten sam algorytm co `wywiad_symuluj`.

## 5a. Planety niejawne

Raport nie ujawnia planet niejawnych, których jego właściciel nie zna (`planety_niewidoczne_dla`). Ich nazwy są
zastąpione „[świat niezidentyfikowany]”, także przy przekazaniu kopii. Wiedzę o takich planetach nadal daje tylko MG
albo kartridż.

## 6. Sesja z MG

- Gracz zgłasza misję w trybie `sesja` (cel, kategoria, opis planu). MG widzi zgłoszenie w zakładce MG.
- Po scenie MG zamyka misję: wynik (sukces, porażka, spalony), jakość 1–5, ewentualnie dodatkowe kategorie, ślad dla celu
  (bez nazwiska, z nazwiskiem, ze zleceniodawcą). Raport powstaje z prawdziwych danych w chwili zamknięcia.
- MG może też wydać raport dowolnemu graczowi bez misji (np. z nagrody fabularnej) i przerwać każdą misję NPC.

## 7. Kontrwywiad (etap 1: minimum)

- `wywiad_ochrona`: poziom ochrony celu ustawiony przez MG (bez wpisu: gracz 2, NPC 2, firma 2–4 wg liczby budynków
  i floty, statek 3).
- `wywiad_slady`: co cel zauważył. Widać to w zakładce „Kontrwywiad” aplikacji (gracz i zarząd firmy) i w powiadomieniach.
- Dalej (etap 2): wykupienie ochrony przez firmę (koszt doby), dezinformacja (fałszywy raport o wysokiej wiarygodności),
  podwójni agenci (niska lojalność + przekupstwo przez cel).

## 7a. Kontrwywiad — etap 2 (30|11|16, migracja 114, SQL/022)

Kontrolę nad celem ma: postać nad sobą, a zarząd firmy (właściciel, menedżer) nad firmą i jej statkami. Płaci rachunek celu:
postać ze swojego konta, firma z konta `f:<id>`.

**Wykupiona ochrona** (`wywiad_ochrona_kupiona`)
- +1 albo +2 do poziomu ochrony (najwyżej 5) na 7 albo 30 dób świata, płatne z góry.
- Koszt doby: postać 500 kr × plus², firma 1200 kr × plus².
- Ochrona efektywna to poziom bazowy (MG albo domyślny) plus aktywny zakup. Liczy się ochrona w chwili startu misji.

**Fałszywki** (`wywiad_pulapki`)
- Pułapka dezinformacyjna dla jednej kategorii o jednym celu, na 7 albo 30 dób.
- Właściciel widzi prawdziwe pozycje (swoje dane) i wpisuje fałszywe wartości. Do tego dwie opcje:
  - *zniekształć liczby* (pozostałe liczby × 0,4–2,5),
  - *ukryj tabele* (zestawienia wychodzą jako nieczytelne).
- Poziom 1–3 (300 / 800 / 2000 kr za dobę) to trudność wykrycia 2–4.
- Gdy misja w tej kategorii się uda, a pułapka działała w chwili pozyskania, wykonawca robi test wykrycia
  (Percepcja, W: Edukacja albo Krętactwo, trudność 1 + poziom, potrzebne **2 sukcesy netto**; rozpoznanie zabezpieczeń
  celu o jakości 4+ daje −1 do trudności). Szansa przejrzenia przy poziomie 1 / 2 / 3: analityk (Spryt 3, Percepcja 3)
  51 / 40 / 31%, mistrz (Intelekt 4, W: Edukacja 4) 69 / 58 / 48%, przeciętny 23 / 16 / 11%:
  - wykrył: raport jest prawdziwy, z adnotacją „wykryto próbę dezinformacji”, a cel dostaje ślad, że pułapkę przejrzano,
  - nie wykrył: raport jest fałszywy, wygląda jak prawdziwy, a cel dostaje ślad „pułapka zadziałała”.
- Fałszywość raportu widzi tylko MG (`wywiad_raporty.falszywy`). Raport zabezpieczeń o jakości 5 pokazuje, w których
  kategoriach cel ma aktywne pułapki, a raport jakości 3+ pokazuje wykupioną ochronę.

**Zatrzymani szpiedzy i podwójni agenci** (`wywiad_szpiedzy`)
- Zatrzymany szpieg jest w rękach celu (`zatrzymal_cel_*`). Kontrolujący cel może:
  - *wypuścić* go: szpieg wraca do zleceniodawcy jako wolny, ale jest spalony u tego celu,
  - *przewerbować* go (koszt 5 × stawka, jedna próba): szansa (10 − lojalność) × 10%. Udane przewerbowanie wygląda
    dla zleceniodawcy jak wypuszczenie.
- Zleceniodawca może szpiega *wykupić* (kaucja 10 × stawka), dopóki cel nie zdecyduje.
- Podwójny agent (`podwojny_cel_*`):
  - przy każdej misji zleconej mu przez dotychczasowego mocodawcę cel dostaje meldunek (kto, przeciw komu, jaka kategoria),
  - misja przeciw swojemu nowemu panu zawsze „się udaje”, ale raport jest fałszywką: pułapka celu, a bez niej
    zniekształcone liczby, bez testu wykrycia.
- Zdemaskowanie: raport organizacyjny o tym celu, jakości 5, wymienia „informatorów w obcych siatkach”.

## 7b. Rynek raportów, awans szpiegów, kontrwywiad NPC — etap 3 (30|11|16, migracja 115, SQL/023)

**Rynek** (`wywiad_oferty`, `wywiad_zakupy`) to giełda półświatka, wspólna dla całej galaktyki i anonimowa:
kupujący nie wie, kto sprzedaje, i widzi tylko jego losowy, stały pseudonim (`wywiad_sprzedawcy`) i notowanie.
- Wystawić można każdy raport z teczki: cena, krótki opis, oferta *kopii* (sprzedaje się wielokrotnie, sprzedawca
  zachowuje raport) albo *na wyłączność* (oryginał przechodzi na kupującego, oferta się zamyka). Oferta wygasa po 30
  dobach świata. Pośrednik bierze 10% od każdej sprzedaży.
- Kupujący przed zakupem widzi cel, kategorię, jakość, datę danych, cenę i opis. Treść widzi dopiero po zakupie.
  Kopia trafia do teczki ze źródłem „rynek”: z tą samą jakością i datą, z flagą fałszywki, jeśli oryginał był fałszywy
  (sprzedawca też mógł o tym nie wiedzieć), i z maskowaniem planet niejawnych kupującego. Raport „zlecenia specjalne”
  jakości 3+ daje kupującemu dostęp do zlecenia, chyba że jest fałszywką.
- **Cena sugerowana** = baza kategorii × jakość/3 × świeżość (1 − wiek/30 dób, najmniej 0,2). Bazy: zlecenia 8000,
  finanse 4000, szlaki 3500, kompetencje, flota, gospodarka i łączność 3000, lokalizacja i technika 2500, reszta 2000 kr.
- **Notowanie sprzedawcy**: liczba sprzedaży oraz oceny kupujących („zgodny” albo „podejrzany”, jedna ocena na zakup).
  Prawdę zna tylko MG.
- **Spreparowany raport**: kontrolujący cel (albo MG o dowolnym celu) może wystawić na rynek fałszywkę o sobie samym,
  z pozorną jakością, wpisanymi wartościami i zniekształconymi liczbami. To dezinformacja bez czekania na szpiega.
  Raport ma źródło „spreparowany” i flagę fałszywki (widzi ją MG).

**Awans szpiegów** (`wywiad_szpiedzy.doswiadczenie`)
- Każdy zaliczony etap udanej misji daje 1 punkt w użytej umiejętności. Awans z rangi r na r + 1 kosztuje 2 × (r + 1)
  punktów (najwyżej ranga 5). Karta EotE szpiega zmienia się od razu, a gracz dostaje powiadomienie.
- Postać gracza działająca osobiście dostaje PD do karty EotE: 3 za sukces, 1 za każdy inny wynik. Może prowadzić
  tylko jedną taką misję naraz.

**Fałszywki nie zdradzają się same**: gracz nie dostaje pola `meta` raportu. Fałszywe rozpoznanie zabezpieczeń pokazuje
kości wzmocnienia w prognozie, ale w prawdziwej misji ich nie daje.

**Kontrwywiad NPC**: MG ustawia ochronę (już było) oraz fałszywki o dowolnym celu (NPC, statki floty, firmy), bez opłat.

## 8. Dalsze etapy

- Etap 4: szpiedzy z agencji (agenci ISB jako najemnicy z legendą), wspólny generator NPC (kapitanowie, szpiedzy,
  załogi) w jednym pliku, zlecenia wywiadowcze od NPC (kontrakty na raporty).
