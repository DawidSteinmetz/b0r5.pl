# Myśloodsiewnia Henryka Alamansusa

Strona: `<adres>/_/`. Ten folder to tylko treść Henryka: ustawienia, notatki, tabele i stan. Kod jest wspólny dla wszystkich postaci i leży w `../silnik/` (opis: `silnik/README.md`).

```
postac.json     nazwa, rok, strefa czasowa, radio
pismo.css       kroje pisma Henryka
index.html      strona główna (nie zmieniaj)
_dane/          stan tworzony przez serwer (zamknięty); nie kopiować między postaciami
radio/          muzyka Radia Bromberek (słucha jej też Artemida)
api/            tylko stary adres skrzynki na listy (poczta_odbierz.php), z którego korzysta poczta Artemidy
```

Pokoje: biblioteka, gabinet (odbiera listy, ustawienia w `gabinet/_logika/poczta_odbior.json`), ogród (mechanika `ogrod`, opis w `ogrod/README.md`), piwnica (mechanika `alchemia`, opis w `piwnica/README.md`), salon (mechanika `notes`, opis w `salon/README.md`), strych i sypialnia.

Zbiory z ogrodu trafiają do Składu w piwnicy, a nasiona płaci się z tej samej kasy. Tylko Henryk ma magiczny rozdzielacz (`piwnica/_logika/tabele/alchemia.json`: `"rozdzielacz": true`). Sen jest zawieszony: jego dane i stary kod leżą w `biblioteka/_sen/` (patrz tamtejszy `README.txt`).
