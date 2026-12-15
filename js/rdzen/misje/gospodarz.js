'use strict';
// Gospodarz wspólnego rdzenia. Sprzęt, ubiór, ładunek, walka i kryształy (sprzet.js, ubior.js, ladunek.js, walka.js, krysztaly3d.js)
// są jedne dla wypraw, Śledztw i Desantu: zmiana ekwipunku, warsztatu albo strzelania działa od razu we wszystkich trzech.
// Rdzeń nie zna gry. Pyta tylko gospodarza:
//   magazyn()  { szafki, ziemia, schowek, zaloga }: rzeczy poza plecakiem (szafki i stojak w bazie, ziemia, schowek materiałów)
//   wBazie()   czy postać jest przy bazie: statek kuriera (wyprawy), Sentinel (Desant), biuro i dok droida (Śledztwa).
//              Tylko tam szafki, stojak, schowek i zakładanie zbroi.
//   gdzie()    [x, y] postaci, którą gracz teraz prowadzi
//   zdarzenie(typ, dane), energia(m): zapis na serwerze
// Gra ustawia globalThis.GOSPODARZ przed wczytaniem rdzenia. Bez tego obowiązuje gospodarz wypraw (MISJA, gracz, ZAPIS).
globalThis.GOSPODARZ ||= {
  magazyn: () => MISJA.stan,
  wBazie: () => MISJA.przyPromie(),
  gdzie: () => [gracz.x, gracz.y],
  zdarzenie: (typ, dane) => ZAPIS.zdarzenie(typ, dane),
  energia: (m) => ZAPIS.energia(m),
};
