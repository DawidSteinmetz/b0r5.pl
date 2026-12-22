'use strict';
// Wspólny interfejs gry (Desant, Misje solo i wyprawy, Śledztwa): style css/gra.css, ikony, pulpit, guziki, plansze, wynik testu,
// skala i klawisze. Zwykły skrypt: ustawia globalThis.GRA_UI, więc działa i w stronie planety, i przez import w datapadzie.
// Ta sama czynność ma wszędzie ten sam klawisz: R skaner (w Śledztwach monitoring), M holomapa, N notatnik, I ekwipunek (teczka), J dziennik, E użyj, C środek widoku,
// + i − przybliżenie, Esc zamknij, cyfry: czynności albo rozkazy.
globalThis.GRA_UI = (() => {
  const KATALOG = (document.currentScript ? document.currentScript.src : new URL('js/rdzen/gra/ui.js', document.baseURI).href).replace(/js\/rdzen\/gra\/.*$/, '');
  const IKONY = {
    skan: 'M5 3h14v18H5zM8 6h8v7H8zM12 13V9l3-2M8 17h2M12 17h1M15 17h1', mapa: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', plecak: 'M6 9a6 6 0 0 1 12 0v12H6zM9 4V2h6v2M6 14h12M9 14v3h6v-3',
    notatnik: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4', dziennik: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14', teczka: 'M3 7h6l2 2h10v11H3zM3 12h18M8 15.500h5', lupa: 'M10 4a6 6 0 1 0 .1 0M14.500 14.500L21 21',
    ucho: 'M7 10a5 5 0 0 1 10 0c0 4-4 4-4 8a3 3 0 0 1-5 2M10 10a2 2 0 0 1 4 0c0 2-2 2-2 4', konsola: 'M3 5h18v12H3zM9 21h6M12 17v4M7 9l3 2-3 2M12 13h4', planeta: 'M12 3a9 9 0 1 0 .1 0M3.500 9.500c5 2 12 2 17 0M3.500 14.500c5 2 12 2 17 0M12 3c-4 5-4 13 0 18M12 3c4 5 4 13 0 18',
    kosc: 'M12 2l8.500 5v10L12 22l-8.500-5V7zM12 2v6M3.500 7L12 8l8.500-1M12 8l-5 8h10zM7 16l5 6 5-6',
  };
  const ik = (n) => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="${IKONY[n] || n}"/></svg>`;
  const html = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  // Arkusz wspólny (i dodatkowe, np. 'rozmowa'): dokłada się raz na stronę.
  function style(...nazwy) {
    return Promise.all(['gra', ...nazwy].map((n) => { const href = `${KATALOG}css/${n}.css`; let l = [...document.querySelectorAll('link[rel=stylesheet]')].find((q) => q.href === href);
      if (l) return l.sheet ? null : l._gotowy; l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href }); l._gotowy = new Promise((ok) => { l.onload = l.onerror = ok; }); document.head.append(l); return l._gotowy; }));
  }
  // Pole pulpitu: { a akcja, k klawisz, n nazwa, ik ikona albo rysunek svg, dane, id, kl }. Znak w prawym górnym rogu: <em>.
  const pole = (q) => `<button type="button" ${q.a ? `data-a="${q.a}"` : ''} ${q.dane || ''} ${q.id ? `id="${q.id}"` : ''} class="${q.kl || ''}" title="${html(q.opis || q.n)}${q.k ? ` (${q.k})` : ''}" aria-label="${html(q.n)}">${q.svg || ik(q.ik)}<i>${q.k || ''}</i><em></em></button>`;
  // Pulpit: portret, imię z dopiskiem, dwa paski, pola z klawiszami. ids: identyfikatory z wypraw, gdzie elementy szuka się po id.
  function pulpit({ id = '', twarz = '', imie = '', opis = '', miary = [], pasekId = '', pola = [], reszta = '' }) {
    const nr = (v) => (v ? ` id="${v}"` : '');
    return `<div class="gra-pulpit"${nr(id)}><canvas class="gra-twarz"${nr(twarz)} width="216" height="216"></canvas><div class="gra-stan"${id ? ' id="mStan"' : ''}><div class="im"><b data-p="imie"${nr(imie)}></b><span data-p="opis"${nr(opis)}></span></div>${miary.map((m, i) =>
      `<span data-p="n${i}">${m.n}</span><div class="pas ${i ? 'od' : ''}"><i data-p="m${i}"${nr(m.id)}></i></div><span class="wart" data-p="w${i}"${nr(m.wart)}></span>`).join('')}</div><div class="gra-pasek"${nr(pasekId)}>${pola.map(pole).join('')}</div>${reszta}</div>`;
  }
  // Zmiana tekstu, paska albo stanu pola tylko wtedy, gdy coś się zmieniło (wołane co klatkę albo co odświeżenie).
  const tekst = (el, t) => { if (el && el.textContent !== t) { el.textContent = t; el.title = t; } };
  function stan(korzen, s) {
    const p = (n) => korzen.querySelector(`[data-p="${n}"]`); if (s.imie !== undefined) tekst(p('imie'), s.imie); if (s.opis !== undefined) tekst(p('opis'), s.opis);
    (s.miary || []).forEach((m, i) => { const w = `${Math.round(Math.max(0, Math.min(1, m.u)) * 1000) / 10}%`, e = p(`m${i}`); if (e && e.style.width !== w) e.style.width = w; tekst(p(`w${i}`), m.t ?? ''); if (m.n) tekst(p(`n${i}`), m.n); });
  }
  function ustawPole(korzen, a, { akt = false, wyl = false, znak = '', nazwa, ukryte } = {}) {
    const b = korzen.querySelector(`.gra-pasek [data-a="${a}"]`); if (!b) return; b.classList.toggle('akt', !!akt); if (b.disabled !== !!wyl) b.disabled = !!wyl; const e = b.querySelector('em'); if (e.textContent !== String(znak)) e.textContent = znak; if (ukryte !== undefined) b.hidden = ukryte;
    if (nazwa && b.getAttribute('aria-label') !== nazwa) { b.setAttribute('aria-label', nazwa); b.title = `${nazwa} (${b.querySelector('i').textContent})`; }
  }
  // Guzik prawego górnego rogu: Notatnik, Dziennik, Konsola. zegar: pokazuje czas złotymi cyframi.
  const guzikGory = (q) => `<button type="button" class="gra-guz-gora" ${q.id ? `id="${q.id}"` : ''} data-a="${q.a}" title="${html(q.n)} (${q.k})" aria-label="${html(q.n)}">${ik(q.ik)}<span>${html(q.n)}</span>${q.zegar ? '<b data-zegar></b>' : ''}</button>`;
  // Wynik testu: kość, nazwa i skutek. Tekst może zawierać HTML tylko po stronie wołającego.
  const rzut = (nazwa, udany, wiecej = '') => `<span class="gra-rzut ${udany ? 'dobre' : 'zle'}">${ik('kosc')}<span>${html(nazwa)}: ${udany ? 'udany' : 'nieudany'}${wiecej ? ` · ${html(wiecej)}` : ''}</span></span>`;
  const ELEMENT = document.createElement('template');
  const el = (kod) => { ELEMENT.innerHTML = kod.trim(); return ELEMENT.content.firstElementChild.cloneNode(true); };
  const plansza = ({ tytul, wstep = '', srodek = false }) => el(`<div class="gra-plansza${srodek ? ' srodek' : ''}"><h2>${html(tytul)}</h2>${wstep ? `<p>${html(wstep)}</p>` : ''}</div>`);
  // Skala korzenia (--s) i układ telefonu (.waski) według jego rozmiaru; zwraca funkcję kończącą.
  function skala(korzen) {
    const licz = () => { const w = korzen.clientWidth, h = korzen.clientHeight; if (!w || !h) return; korzen.style.setProperty('--s', Math.max(0.5, Math.min(1.6, (w - 12) / 1440, (h + 80) / 823)).toFixed(4)); korzen.classList.toggle('waski', w < 820 || h < 400); };
    const ro = new ResizeObserver(licz); ro.observe(korzen); licz(); return () => ro.disconnect();
  }
  // To samo dla całej strony (planeta, wyprawa): --s na dokumencie, klasa .waski na body.
  let sStrony = 1;
  function skalaStrony() { const w = innerWidth, h = innerHeight; sStrony = Math.min(1.6, (w - 12) / 1440, (h - 12) / 823); document.documentElement.style.setProperty('--s', sStrony.toFixed(4)); document.body?.classList.toggle('waski', w < 820 || h < 480); }
  const wPolu = (e) => !!e.target?.closest?.('input, textarea, select, [contenteditable=true]');
  // Klawisze komponentu: { klawisz: funkcja }. Pisanie w polu i skróty przeglądarki nie sterują grą.
  function klawisze(mapa, wolno = () => true) {
    const f = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !wolno(e)) return; const k = e.key.toLowerCase(); if (wPolu(e) && k !== 'escape') return; const g = mapa[k]; if (!g || e.repeat) return; if (g(e) !== false) e.preventDefault(); };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }
  return { KATALOG, IKONY, ik, html, style, pole, pulpit, stan, ustawPole, guzikGory, rzut, el, plansza, skala, skalaStrony, get s() { return sStrony; }, klawisze, tekst };
})();
