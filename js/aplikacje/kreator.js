// Kreator postaci: nowy gracz tworzy wygląd i kartę EotE. Aplikacja jest na pulpicie tylko wtedy, gdy konto nie ma jeszcze
// karty albo MG oddał ją do kreatora (api/kreator.php → kreator_stan). Sama strona: kreator/index.html, opis: narzedzia/kreator/OPIS.md.

import { h } from '../rdzen/narzedzia.js';

const kreator = {
  id: 'kreator',
  nazwa: 'Kreator postaci',
  ikona: '<circle cx="20" cy="15" r="8"/><path d="M6 41c1-10 7-15 14-15 4 0 7 1 10 4M36 28v14M29 35h14"/>',
  dostep: (stan) => !!stan.kreator,

  uruchom: (w, ctx) => ramkaKreatora(w, ctx, 'Kreator postaci', ''),
};
export default kreator;

// Garderoba: ta sama strona, ale zmienia się sam wygląd. Dla gracza ze strojem premium i zatwierdzoną kartą (kreator_stan → garderoba).
export const garderoba = {
  id: 'garderoba',
  nazwa: 'Garderoba',
  ikona: '<path d="M20 13a4 4 0 1 1 5 4c-1 .4-1 1-1 2.500M24 19.500L6 33c-1.500 1.200-.8 3 1 3h34c1.800 0 2.500-1.800 1-3z"/>',
  dostep: (stan) => !!stan.garderoba,
  uruchom: (w, ctx) => ramkaKreatora(w, ctx, 'Garderoba', '?garderoba=1'),
};

function ramkaKreatora(w, ctx, tytul, adres) {
  const ramka = h('iframe.kreator-ramka', { title: tytul, src: new URL(`../../kreator/index.html${adres}`, import.meta.url).href });
  w.classList.add('kreator-app');
  w.append(ramka);
  const odStrony = (e) => {
    if (e.source !== ramka.contentWindow || e.origin !== location.origin || e.data?.zrodlo !== 'kreator') return;
    if (e.data.typ === 'gotowa') ctx.postacGotowa();
    if (e.data.typ === 'zamknij') ctx.otworzApp('karta');
  };
  addEventListener('message', odStrony);
  return () => { removeEventListener('message', odStrony); ramka.remove(); };
}
