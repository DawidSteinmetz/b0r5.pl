// Misje solo: historie premium dla jednego gracza na scenie wypraw (api/scenariusz.php, js/rdzen/misje/scenariusz.js). Gracz widzi tylko misje,
// które dał mu MG. MG widzi wszystkie i przy każdej zaznacza, kto może w nią zagrać. Misja otwiera się w osobnej karcie.

import { h, wyczysc, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import '../rdzen/gra/ui.js';               // globalThis.GRA_UI: plansza i kafle wspólne z Desantem i Śledztwami

const IKONA = '<circle cx="24" cy="11" r="5"/><path d="M15 43l3-13-3-3c0-6 4-9 9-9s9 3 9 9l-3 3 3 13"/><path d="M5 41c5-4 9-5 13-5M43 41c-5-4-9-5-13-5"/><path d="M38 8v8M34 12h8"/>';

export default {
  id: 'misje_solo',
  nazwa: 'Misje solo',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.uzytkownik && !stan.gosc,

  uruchom(w) {
    let zywy = true; const { GRA_UI } = globalThis; GRA_UI.style(); const tresc = h('div'), komunikat = h('div', { role: 'status' });
    const korzen = h('div.gra-ui', { style: 'position:absolute;inset:0;overflow:hidden;background:#05070a' }), plansza = GRA_UI.plansza({ tytul: 'Misje solo', wstep: 'Nagrania dla jednej osoby. Wchodzisz w nie jako własna postać, a jeśli jej nie masz, jako ktoś z nagrania. Nic ci tam nie grozi i nic nie trafi do twojej karty.' });
    plansza.append(tresc, komunikat); korzen.append(plansza); w.append(korzen); const koniecSkali = GRA_UI.skala(korzen);
    const pokaz = (t, rodzaj = 'blad') => { wyczysc(komunikat); if (t) komunikat.append(h(`div.komunikat.${rodzaj}`, t)); };
    async function wczytaj() { try { const d = await api('scenariusze'); if (zywy) rysuj(d); } catch (e) { pokaz(e.message); } }
    function przydzialy(s, gracze) {
      const ma = new Set(s.gracze || []), ile = h('summary'), licz = () => { ile.textContent = `Dostęp: ${ma.size ? gracze.filter((g) => ma.has(g.id)).map((g) => g.nazwa).join(', ') : 'tylko MG'}`; }; licz();
      return h('details', { style: 'margin-top:4px' }, ile, gracze.length ? h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 14px;margin-top:8px' }, gracze.map((g) => {
        const p = h('input', { type: 'checkbox' }); p.checked = ma.has(g.id);
        p.addEventListener('change', async () => {
          const daj = p.checked; p.disabled = true; pokaz('');
          try { await api('scenariusz_dostep', { kod: s.kod, gracz: g.id, ma: daj }); if (daj) ma.add(g.id); else ma.delete(g.id); licz(); } catch (e) { p.checked = !daj; pokaz(e.message); }
          p.disabled = false;
        });
        return h('label', { style: 'display:flex;gap:8px;align-items:center;min-height:40px' }, p, g.nazwa === g.login ? g.nazwa : `${g.nazwa} (${g.login})`);
      })) : h('p.maly-tekst', 'Nie ma jeszcze kont graczy.'));
    }
    function rysuj(d) {
      wyczysc(tresc); if (d.brak_bazy) { tresc.append(h('p.slaby', 'Nagrania są jeszcze niedostępne (kod 098).')); return; }
      if (!d.scenariusze.length) { tresc.append(h('p.slaby', d.mg ? 'W bazie nie ma jeszcze żadnej misji. Treść dodają pliki SQL/hololink/*.prywatne.sql.' : 'Nie masz jeszcze dostępu do żadnego nagrania.')); return; }
      tresc.append(h('div.gra-kafle', d.scenariusze.map((s) => h('section.gra-kafel', h('b', s.tytul), h('p', s.opis),
        h('a.gra-guz.zl', { href: `narzedzia/planety/prototyp/index.html?misja=1&scenariusz=${encodeURIComponent(s.kod)}`, target: '_blank', rel: 'noopener' }, 'Zagraj'), d.mg ? przydzialy(s, d.gracze || []) : null))));
    }
    wczytaj(); return () => { zywy = false; koniecSkali(); };
  },
};
