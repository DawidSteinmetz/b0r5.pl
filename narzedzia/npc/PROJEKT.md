# Rozmawiający NPC — wspólny komponent

Jeden komponent rozmowy z NPC dla wszystkich gier: Śledztwa, wyprawy, Desant, a później Nar Shaddaa, mostek i stacje.
Tak samo jak wspólny ekwipunek (`narzedzia/misje/PROJEKT.md`, sekcja 23): **jeden rdzeń**, a każda gra ma własnego
**gospodarza** i interfejs przystosowany do swojego zakresu. Zmiana zasad rozmowy działa od razu wszędzie.

Punkt wyjścia: rozmowa ze Śledztw (`api/sledztwa.php`, `sl_rozmowa_*`; `api/ai.php`; tabele `sledztwo_rozmowy`,
`sledztwo_rozmowy_wpisy`, `ai_szablony`, `ai_wywolania`). Działa, ale jest przywiązana do śledztwa i jego faktów.

## 1. Co zostaje bez zmian

- **`api/ai.php`** jest już ogólny: stałe szablony promptów w bazie, w pola wchodzą tylko dane z bazy (brak pola =
  brak zapytania), odpowiedź tylko jako JSON zgodny ze schematem, kilku dostawców, dzienny limit, dziennik wywołań.
- **Rzut EotE na podejście** (uprzejmie, nacisk, groźba, łapówka, kłamstwo…): wynik testu (udany, triumf, rozpacz)
  idzie do promptu, a nastrój po rzucie ustala gra, nie model.
- **Gra bez AI**: gdy limit się skończy albo dostawca padnie, NPC mówi kwestie zastępcze z szablonów. Rozmowa nigdy nie
  utyka.

## 2. Rdzeń na serwerze: `api/npc.php`

Rozmowa jako stan, niezależny od gry:

| Część | Co zawiera |
|---|---|
| **Kto** | imię, gatunek, płeć, wygląd 3D (ten sam co w `osoby3d.js`), zawód, charakter, sposób mówienia |
| **Wiedza** | fakty jawne (powie każdemu), ukryte (powie po udanym teście albo przy dobrym nastroju), tajne (nigdy, model ich nie dostaje) |
| **Pamięć** | ostatnie wypowiedzi tej rozmowy i krótkie streszczenie wcześniejszych spotkań z tym graczem |
| **Nastrój** | uprzejmy, obojętny, wrogi, przestraszony (jak dziś), do tego zaufanie 0–5 trwałe między rozmowami |
| **Akcje** | co NPC może zrobić, podane przez gospodarza; model wybiera tylko z tej listy |

Tura: `npc_tura(rozmowa, wypowiedź gracza, podejście)` → rzut, jeśli jest podejście → szablon `npc_wypowiedz` →
`{wypowiedz, nastroj, konczy_rozmowe, akcje: [{typ, dane}]}`. Akcje, których gospodarz nie zna albo na które NPC go
nie stać, serwer odrzuca przed wykonaniem.

## 2a. Relacje, wiedza i pamięć (ustalenia z 16.12.2026)

**Stan dziś w Śledztwach:** wiedza NPC jest liczona w locie (`sl_fakty_o_osobie`) i dotyczy tylko osoby poszukiwanej (A)
i jej towarzysza (B). Poziom 1–3 mówi, jak dobrze NPC zna A (`znajomosc_poziom`), a nie, jak chętnie mówi. Nie ma tabeli
relacji między postaciami (`sledztwo_powiazania` to notatnik gracza). Pamięć NPC to tylko liczba rozmów, nastrój i
próby droida (`sl_pamiec_droida`), bez treści tego, o co pytał i co usłyszał.

**Nowy układ.** Wszystko powstaje razem z nowym śledztwem (generator sprawy), zapisane w SQL, stałe przez całą sprawę.

1. **Relacje** — `npc_relacje`: kto z kim i jak. O relacjach NPC mówią chętnie i ogólnie, ale nie o wszystkich.
   Przykład sprawy:

   | Osoba | Relacja | Do kogo | Jawna |
   |---|---|---|---|
   | Ben Coko | poszukiwany | — | tak |
   | Kalm Jojo | szef | Ben Coko | tak |
   | Koro Bibi | kolega z pracy | Ben Coko | tak |
   | Naju Keta | koleżanka z pracy | Ben Coko | tak |
   | Kalm Jojo | wierzyciel | Ben Coko | nie (to już wiedza) |

   Jawne relacje zna każdy, kto zna obie osoby; to one prowadzą gracza od osoby do osoby.
2. **Wiedza** — `npc_wiedza`: pojedyncze zdania, każde z tym, **kto je wie**, **o kim**, temat i **chęć** 1–3
   (1 powie chętnie, 2 średnio, 3 niechętnie, dopiero po udanym teście albo przy zaufaniu), do tego „tajne”
   (model go nie dostaje, odsłania je tylko gra po triumfie albo rozkazie). Każde zdanie ma **kilka wersji**, żeby
   różni NPC nie mówili tego samego słowo w słowo:
   - „Ben Coko (poszukiwany) mieszka w strefie XYZ” — chęć 3, wie Naju Keta;
   - „Kalm Jojo wkurzył się ostatnio na Bena i go zwyzywał” — chęć 1, wiedzą Koro Bibi i Naju Keta;
   - „Ben pożyczył od Kalma pieniądze” — chęć 2, wie Kalm Jojo.

   Prompt dostaje tylko zdania danego NPC: chęć 1 jako „możesz powiedzieć”, 2 jako „powiesz, gdy zapytany wprost
   i nastrój nie jest wrogi”, 3 jako „ukrywasz, chyba że test się udał”. Gra wie, które zdania padły, więc trafiają
   one do notatnika jako tropy. Bez AI NPC mówi jedną z wersji zdania zamiast kwestii zastępczej.
3. **Pamięć** — `npc_pamiec` (NPC, login gracza): **po każdej rozmowie ten sam model robi streszczenie** (o co pytał
   gracz, co NPC odpowiedział, jak się rozstali) i to streszczenie trafia do SQL, razem z listą zdań wiedzy, które
   już padły, oraz zaufaniem. Pełny dialog dalej leży w `*_wpisy`, ale do następnej rozmowy idzie tylko streszczenie
   i kilka ostatnich wypowiedzi: cały dialog jako preprompt rósłby bez końca i zjadał limit. Bez AI streszczenie
   składa serwer z listy zdań, które padły, i z wyników testów.
   **Zrobione w Śledztwach (16.12.2026):** `sl_krag_zapamietaj` przy końcu rozmowy zapisuje streszczenie serwera,
   a po wysłaniu odpowiedzi graczowi model (szablon `npc_streszczenie`) zastępuje je swoim; następna rozmowa dostaje
   **Zmiana (16.12.2026):** każda rozmowa (także z przechodniem) zostaje na zawsze w `npc_rozmowy_zapis`: gracz,
   NPC, czas gry, pełny dialog. To, co NPC z niej pamięta (kolumna `pamiec`), rozmywa krok crona `npc`
   (`api/npc_rozmycie.php`): tego samego dnia dialog, po dniu streszczenie, po tygodniu jedno zdanie (oba modelem AI,
   bez AI serwer), po miesiącu ogólnik, po roku tylko to, że rozmowa była. Prompt dostaje ostatnie 8 rozmów z tym
   graczem w wersji rozmytej i zaufanie 0–5 (uprzejmy +1, przestraszony −1, wrogi −2).

**Generowanie przy nowym śledztwie:** generator tworzy osoby sprawy, potem relacje z szablonów sprawy (typ × relacja,
np. szantaż, dług), potem zdania wiedzy z szablonów, rozdane NPC według relacji (kolega wie o pracy, szef o długach,
sąsiad o adresie). Wersje zdań: z szablonów; przeredagowanie przez AI tylko w trakcie rozmowy, nie przy generowaniu
(nowe śledztwo nie zjada limitu).

## 3. Gospodarz rozmowy w każdej grze

Gra podaje rdzeniowi, co NPC wie i co może zrobić, i sama wykonuje jego akcje (po stronie serwera, w transakcji gry).

| Gra | Rozmówcy | Wiedza | Akcje |
|---|---|---|---|
| Śledztwa | świadkowie, podejrzani, VIP, straż | fakty sprawy, plotki, tropy | trop, wezwij straż, wpuść/wyrzuć, daj rzecz, przekupstwo |
| Wyprawy | kurier (MG bez gracza), kompani, eskorta | planeta z orbity, zapasy statku, ich ekwipunek | lądowisko, kurs, handel, wymiana rzeczy, rozkaz kompana |
| Desant | cywile, jeńcy, żołnierze garnizonu | okolica, wróg, rozkazy | poddaj się, informacja, prowadź, rozkaz żołnierza, daj rzecz |

**„Daj rzecz”, „sprzedaj”, „wymień”** idą zawsze przez wspólny ekwipunek (`ekwipunek_rzeczy`, `wyprawy_rzeczy`),
więc NPC handluje tymi samymi rzeczami, które gracz potem nosi.

## 4. Interfejs

**Zrobione (16.12.2026):** `css/rozmowa.css` (klasa `.npcR`): ramka panel.webp, rozmówca w dymku, droid po prawej, guziki guzik.webp, wysłanie złotym. Śledztwa już go używają (`js/aplikacje/sledztwa.js`); wyprawy i Desant podepną to samo okno, gdy dostaną rozmowy z NPC.

- **Wygląd jak wyprawy i Desant** (ustalenie z 16.12.2026): te same panele, ramki, przyciski, kolory i czcionki z `css/misja.css`, bez osobnego stylu Śledztw. W Śledztwach okno rozmowy zastępuje dzisiejsze, w Desancie i na wyprawach otwiera się tak samo jak ekwipunek.
- **Okno rozmowy: dymki, pole wpisu, gotowe podejścia z szansą rzutu,
  na górze portret i nastrój NPC. Na telefonie okno na całą szerokość ekranu, podejścia jako przyciski pod polem.
- **Na scenie** NPC z modelu 3D w pozie „rozmawia”, z ruchem ust (`mowi`), obrócony do gracza. W Śledztwach rozmowę
  prowadzi droid albo agent, więc ten sam komponent obsługuje obu.
- Moduł `js/rdzen/npc/rozmowa.js`: jedno okno, które gra wstawia w swój pulpit i do którego podaje swoje podejścia.

## 5. Dane (SQL)

- `npc_rozmowy` (gra, klucz rozmówcy, login gracza, nastrój, stan, gotowa_utc) i `npc_wpisy` (jak
  `sledztwo_rozmowy_wpisy`), `npc_pamiec` (gra, klucz rozmówcy, login: zaufanie, streszczenie).
- Śledztwa zostają na swoich tabelach, dopóki rdzeń nie przejdzie testu na serwerze; potem przechodzą na `npc_*`
  migracją, bez utraty starych rozmów.

## 6. Kolejność

1. Wydzielić rdzeń ze Śledztw (`api/npc.php`, `js/rdzen/npc/rozmowa.js`) tak, żeby Śledztwa działały bez zmian.
2. SQL `npc_*` i gospodarz wypraw: **kurier na orbicie** (pierwszy NPC poza Śledztwami: rozmowa o lądowisku, akcja
   „lądowisko”, bez MG).
3. Desant: jeńcy i cywile (poddanie się, informacja).
4. Śledztwa przechodzą na wspólne tabele.

## 6a. Wątki: każda postać ze swoim kontekstem

Modele, z których korzystamy (`api/ai.php`: Groq, OpenRouter, Gemini, Ollama przez `/chat/completions`), nie pamiętają
niczego między wywołaniami. Każde wywołanie jest osobne i dostaje cały kontekst od nowa. Dla nas to zaleta:
**wątek to wiersz w bazie, nie stan u dostawcy.** Każdy NPC (`npc_rozmowy` + `npc_wpisy` + `npc_pamiec`) ma swój
kontekst i nie miesza się z innymi, a tury różnych postaci mogą iść równolegle, bo nic ich nie łączy.

- Kontekst tury = stała karta postaci (kto, charakter, wiedza) + ostatnie wypowiedzi + streszczenie starszych spotkań.
  Długie rozmowy streszcza osobny szablon (`npc_streszczenie`), żeby prompt nie rósł bez końca.
- Ograniczenia: dzienny limit wywołań (`limit_dzienny`, dziś wspólny dla całej gry) i limity dostawców (HTTP 429:
  moduł bierze następnego dostawcę). Wiele postaci naraz to więcej wywołań, nie problem z wątkami.
- Ten sam NPC w dwóch grach to ten sam wiersz pamięci, jeśli odpowiedź na pierwsze pytanie z sekcji 7 brzmi „tak”.

## 7. Do ustalenia (proponowane odpowiedzi)

1. Pamięć NPC: osobna w każdej grze (zakres = sprawa, wyprawa, desant). Kurier spotkany w innej grze to nowa znajomość.
2. Limit AI: wspólny dzienny limit, ale z osobną pulą dla każdej gry, żeby jedna gra nie zjadła limitu innym.
3. MG może przejąć NPC i mówić za niego na żywo (jak dziś „operator” w Śledztwach); jego słowa też wchodzą do pamięci.
4. Trwające śledztwa: dostają relacje i wiedzę wygenerowane jednorazowo z tego, co już mają; nowe od razu przy tworzeniu.
5. **Ustalone:** własną wiedzę ma zawsze 12 osób sprawy (krąg), dwunasta to zawsze poszukiwany albo podejrzany (A).
   Gracz musi je znaleźć i przekonać, jeśli chce rozwiązać sprawę; nie musi wszystkich, ale wszystkie są w grze.
   Reszta (przechodnie, obsługa) mówi tylko o plotkach i grafikach, tak jak dziś. Zrobione: `api/sledztwa_krag.php`, SQL 085.

Sprawdzanie: PHP i wywołania AI tylko na serwerze, tu na oko; interfejs w demo w przeglądarce, na PC i telefonie.
