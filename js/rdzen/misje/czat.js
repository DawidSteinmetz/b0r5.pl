'use strict';
// Rozmowa postaci AI w misji solo (api/scenariusz_czat.php). Postacie gadają ze sobą, gdy gracz jest w zasięgu słuchu. Gracz pisze, kiedy chce:
// póki pisze, nikt się nie odzywa. Kto mówi i co, decyduje serwer; tu jest tylko tempo, okno i dymki.
globalThis.CZAT = (() => {
  const SLUCH = 14, KROTKO = 3.2, DLUGO = 15, CISZA = [22, 40], AWARIA = 45;      // metry; sekundy na przeczytanie kwestii, przerwa między tematami, przerwa po awarii
  let S = null, C = null, czeka = 4, wToku = false, zakolejkowane = '', poCiszy = false, limit = false, zwiniete = false, zapasNr = 0, blisko = false;
  const el = (id) => document.getElementById(id), los = ([a, b]) => a + Math.random() * (b - a);
  const czas = (t) => Math.max(KROTKO, Math.min(DLUGO, 1.6 + t.length / 15));
  const obecni = () => S.osoby().filter((o) => Math.hypot(o.x - gracz.x, o.y - gracz.y) < SLUCH);

  // s: zaczepy z scenariusz.js: dane, stan, osoby(), postac(), godzina(), powie(kod, tekst, ms), zapisz()
  function start(s) {
    S = s; C = s.stan.czat ||= { sesja: 0, wpisy: [] }; limit = false; wToku = false; czeka = 4; poCiszy = C.wpisy.length > 0;
    const d = document.createElement('section'); d.id = 'czOkno'; d.className = 'npcR'; d.setAttribute('aria-label', 'Rozmowa w pobliżu');
    d.innerHTML = '<header><b>Rozmowa</b><span id="czKto"></span><button type="button" class="przycisk" data-cz="zwin" aria-expanded="true">Zwiń</button></header><div class="npcR-zapis" id="czZapis" role="log" aria-live="polite" tabindex="0"></div><p id="czStan" role="status"></p><form class="cz-pisz"><textarea id="czTekst" rows="1" maxlength="400" aria-label="Twoje słowa" placeholder="Wtrąć się (Enter)" enterkeyhint="send" autocomplete="off"></textarea><button type="submit" class="przycisk glowny">Powiedz</button></form>';
    el('scUI').append(d); for (const w of C.wpisy) dopisz(w); const z = el('czZapis'); z.scrollTop = z.scrollHeight;
    d.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); powiedz(); });
    d.querySelector('[data-cz=zwin]').addEventListener('click', (e) => { zwiniete = !zwiniete; d.classList.toggle('zwiniete', zwiniete); e.currentTarget.textContent = zwiniete ? 'Rozwiń' : 'Zwiń'; e.currentTarget.setAttribute('aria-expanded', String(!zwiniete)); e.currentTarget.blur(); });
    cv.addEventListener('pointerdown', () => el('czTekst').blur()); pokaz();
  }
  const nazwa = (k) => (k === 'gracz' ? S.postac().imie : S.dane.osoby.find((o) => o.kod === k)?.imie || k);
  function dopisz(w) {                                     // nowy wpis nie rusza widoku, jeśli gracz czyta coś wyżej
    const z = el('czZapis'), naDole = z.scrollHeight - z.scrollTop - z.clientHeight < 30, d = document.createElement('div'), b = document.createElement('b');
    d.className = `npcR-wp ${w.k === 'gracz' ? 'k-droid' : 'k-npc'}`; b.textContent = nazwa(w.k) + (w.do && w.k !== 'gracz' ? ` → ${nazwa(w.do).split(' ')[0]}` : ''); d.append(b, w.t); z.append(d); while (z.children.length > 80) z.firstChild.remove(); if (naDole) z.scrollTop = z.scrollHeight;
  }
  function nowy(w) { C.wpisy.push(w); if (C.wpisy.length > 60) C.wpisy.shift(); dopisz(w); S.zapisz(); }
  function powiedz() {
    const p = el('czTekst'), t = p.value.trim().replace(/\s+/g, ' '); if (!t || !blisko) return; p.value = ''; nowy({ k: 'gracz', t }); el('czZapis').scrollTop = 1e9; poCiszy = false;
    if (wToku) zakolejkowane = zakolejkowane ? `${zakolejkowane} ${t}` : t; else pytaj(t);
  }
  async function pytaj(tekst = '') {
    const kto = obecni(); if (!kto.length || limit) { if (limit) zapas(); return; } wToku = true; stan(); const p = S.postac(), cisza = poCiszy && !tekst; poCiszy = false;
    try {
      const d = await ZAPIS.pytaj('scenariusz_mow', { kod: S.dane.kod, sesja: C.sesja, tekst, cisza, obecni: kto.map((o) => o.kod), imie: p.imie, plec: p.wyglad?.plec === 'k' ? 'k' : 'm', godz: S.godzina() }); C.sesja = d.sesja || C.sesja;
      if (d.wpis) { nowy(d.wpis); const ms = czas(d.wpis.t); S.powie(d.wpis.k, d.wpis.t, (ms + 1) * 1000); czeka = ms; if (d.wpis.koniec) { czeka += los(CISZA); poCiszy = true; } }
      else { limit = !!d.limit; if (d.powod) console.warn('AI:', d.powod); if (tekst || limit) zapas(); czeka = AWARIA; }
    } catch (e) { console.warn(e); if (tekst) zapas(); czeka = AWARIA; }
    wToku = false; stan(); if (zakolejkowane) { const t = zakolejkowane; zakolejkowane = ''; pytaj(t); }
  }
  function zapas() {                                       // AI milczy: gotowe zdanie z danych misji, żeby gracz nie mówił w próżnię
    const l = (S.dane.czat.zapas || []).filter((q) => obecni().some((o) => o.kod === q.k)); if (!l.length) return; const q = l[zapasNr++ % l.length]; nowy({ k: q.k, t: q.t }); S.powie(q.k, q.t, 5000);
  }
  const pisze = () => !!el('czTekst').value.trim();
  function stan() { const t = wToku ? '…' : limit ? 'Na dziś wszyscy są zmęczeni rozmową.' : pisze() ? 'Czekają, aż skończysz.' : ''; if (el('czStan').textContent !== t) el('czStan').textContent = t; }
  function pokaz() { el('czOkno').hidden = !blisko; el('czKto').textContent = obecni().map((o) => o.imie.split(' ')[0]).join(', '); }
  let pokT = 0;
  function krok(dt) {
    if (!S) return; if ((pokT -= dt) <= 0) { pokT = 0.4; blisko = obecni().length > 0; pokaz(); stan(); }
    if (!blisko || wToku || limit || document.hidden || pisze()) return; if ((czeka -= dt) <= 0) pytaj();
  }
  function zagadnij(o) { if (zwiniete) el('czOkno').querySelector('[data-cz=zwin]').click(); const p = el('czTekst'); if (!p.value.trim()) p.value = `${o.imie.split(' ')[0]}, `; p.focus(); p.setSelectionRange(p.value.length, p.value.length); }
  function klawiszPola(e) { if (e.target.id !== 'czTekst') return; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); powiedz(); } else if (e.key === 'Escape') e.target.blur(); }
  function klawisz(k, e) { if (k !== 'enter' || !blisko || zwiniete) return false; e?.preventDefault(); el('czTekst').focus(); return true; }      // ten Enter tylko otwiera pole
  function koniec() { S = null; el('czOkno')?.remove(); }
  return { start, krok, zagadnij, klawisz, klawiszPola, koniec, wpisy: () => C?.wpisy || [] };
})();
