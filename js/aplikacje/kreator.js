// Kreator postaci: nowy gracz tworzy wygląd i kartę EotE. Aplikacja jest na pulpicie tylko wtedy, gdy konto nie ma jeszcze
// karty albo MG oddał ją do kreatora (api/kreator.php → kreator_stan). Sama strona: kreator/index.html, opis: narzedzia/kreator/OPIS.md.

import { h, zegarSwiata } from '../rdzen/narzedzia.js';

export default {
  id: 'kreator',
  nazwa: 'Kreator postaci',
  ikona: '<circle cx="20" cy="15" r="8"/><path d="M6 41c1-10 7-15 14-15 4 0 7 1 10 4M36 28v14M29 35h14"/>',
  dostep: (stan) => !zegarSwiata().instancja && !!stan.kreator,

  uruchom(w, ctx) {
    const ramka = h('iframe.kreator-ramka', { title: 'Kreator postaci', src: new URL('../../kreator/index.html', import.meta.url).href });
    w.classList.add('kreator-app');
    w.append(ramka);
    const odStrony = (e) => {
      if (e.source !== ramka.contentWindow || e.origin !== location.origin || e.data?.zrodlo !== 'kreator') return;
      if (e.data.typ === 'gotowa') ctx.postacGotowa();
    };
    addEventListener('message', odStrony);
    return () => { removeEventListener('message', odStrony); ramka.remove(); };
  },
};
