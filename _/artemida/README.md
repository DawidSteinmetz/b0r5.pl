# Myśloodsiewnia Artemidy Steinmetz

Strona: `<adres>/_/artemida/` (stary adres `<adres>/__/` przekierowuje tutaj). Ten folder to tylko treść Artemidy: ustawienia, notatki, tabele i stan. Kod jest wspólny dla wszystkich postaci i leży w `../silnik/` (opis: `silnik/README.md`).

```
postac.json     nazwa, rok, strefa czasowa, radio i słowa Artemidy ("slowa")
pismo.css       kroje pisma Artemidy
index.html      strona główna (nie zmieniaj)
_dane/          stan tworzony przez serwer (zamknięty); nie kopiować między postaciami
```

Kuchnia ma tę samą alchemię co piwnica Henryka (mechanika `alchemia`, opis w `kuchnia/README.md`). Garnek zamiast kociołka, spiżarnię zamiast Składu i Artemidę zamiast Henryka robi słownik w `postac.json`. Ogród ma tę samą mechanikę co ogród Henryka, ale działkę 40×80 m, plan w stylu „sad” i własny wygląd (`ogrod/pokoj.css`, opis w `ogrod/README.md`). Buduar ma sekretarzyk do listów (mechanika `sekretarzyk`, ustawienia w `buduar/_logika/poczta.json`). Radio gra muzykę z folderu Henryka (`postac.json`: `radio.folder`), więc Artemida nie ma własnego `radio/`. Sen jest zawieszony: jego dane leżą w `biblioteka/_sen/`.
