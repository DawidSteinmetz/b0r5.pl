// Zakładka „Planety” panelu MG: lista planet z bazy (z map galaktyki i odkrytych przy gwiazdach szumu) i wejście do
// edytora wyglądu powierzchni. Edytor to prototyp planet otwarty jako #mg<id>; uprawnienia sprawdza serwer (api/planety_mg.php).

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const NAJWIECEJ = 100;                                  // tyle wierszy naraz; resztę zawęża szukanie
const bezOgonkow = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
const kiedy = (u) => czasGry(new Date(String(u).replace(' ', 'T') + 'Z'));

export async function panelPlanet(kontener) {
  const info = h('div'), lista = h('div.przewijana'), licznik = h('p.slaby');
  const szukaj = h('input', { type: 'search', placeholder: 'Nazwa planety, np. Tatooine', 'aria-label': 'Szukaj planety' });
  const filtr = h('select', { 'aria-label': 'Które planety' }, h('option', { value: '' }, 'Wszystkie planety'), h('option', { value: 'mapa' }, 'Z map galaktyki'),
    h('option', { value: 'odkryte' }, 'Odkryte przy gwiazdach szumu'), h('option', { value: 'ustawione' }, 'Z ustaloną powierzchnią'));
  let planety = [];

  const otworz = (p) => window.open(new URL(`../narzedzia/planety/prototyp/#mg${p.id}`, import.meta.url).href, '_blank', 'noopener');
  const przywroc = async (p) => {
    if (!confirm(`Usunąć ustawienia MG planety ${p.nazwa}? ${p.odkryta ? 'Wróci wygląd z ziarna.' : 'Z mapy zniknie wejście na jej orbitę.'}`)) return;
    wyczysc(info);
    try { await api('mg_planeta_przywroc', { id: p.id }); await wczytaj(); info.append(msg(`Usunięto ustawienia planety ${p.nazwa}.`, 'ok')); }
    catch (e) { info.append(msg(e.message)); }
  };

  const zakaz = async (p) => {
    wyczysc(info);
    try {
      p.zakaz = (await api('mg_desant_zakaz', { planeta_id: p.id, zakaz: !p.zakaz })).zakaz; rysuj();
      info.append(msg(p.zakaz ? `${p.nazwa}: rozkazy zabraniają desantu.` : `${p.nazwa}: zakaz desantu zniesiony.`, 'ok'));
    } catch (e) { info.append(msg(e.message)); }
  };

  function rysuj() {
    const t = bezOgonkow(szukaj.value.trim()), f = filtr.value;
    const pasuje = planety.filter((p) => (!t || bezOgonkow(p.nazwa).includes(t))
      && (f === '' || (f === 'mapa' && !p.odkryta) || (f === 'odkryte' && p.odkryta && p.kategoria !== 'nieodkryta') || (f === 'ustawione' && p.ziarno !== null)));
    licznik.textContent = pasuje.length > NAJWIECEJ ? `Pokazuję ${NAJWIECEJ} z ${pasuje.length}. Wpisz nazwę, aby zawęzić listę.` : `Planet: ${pasuje.length}`;
    wyczysc(lista).append(h('table', h('tr', h('th', 'Planeta'), h('th', 'Skąd'), h('th', 'Powierzchnia'), h('th', '')),
      ...pasuje.slice(0, NAJWIECEJ).map((p) => h('tr',
        h('td', p.nazwa, p.typ ? h('div.slaby', p.typ) : null, p.zakaz ? h('div.slaby', 'zakaz desantu') : null),
        h('td', p.kategoria === 'nieodkryta' ? 'quest, jeszcze nieodkryta' : p.odkryta ? 'odkryta' : 'mapa galaktyki', p.kategoria !== 'jawna' && !p.odkryta ? h('div.slaby', p.kategoria) : null),
        h('td', p.ziarno === null ? (p.odkryta ? 'z ziarna' : 'nieustalona') : h('span', 'ustalił MG', h('div.slaby', `${p.zmienil}, ${kiedy(p.zmieniono_utc)}`))),
        h('td', h('div.rzad',
          p.kategoria === 'nieodkryta' ? h('span.slaby', 'edycja po odkryciu') : h('button.btn.glowny', { type: 'button', onclick: () => otworz(p) }, 'Ustal powierzchnię'),
          p.zakaz == null ? null : h('button.btn', { type: 'button', 'aria-pressed': String(p.zakaz), onclick: () => zakaz(p) }, p.zakaz ? 'Znieś zakaz desantu' : 'Zakaż desantu'),
          p.ziarno === null ? null : h('button.btn.zly', { type: 'button', onclick: () => przywroc(p) }, 'Usuń ustawienia')))))));
  }
  async function wczytaj() { ({ planety } = await api('mg_planety')); rysuj(); }

  szukaj.addEventListener('input', rysuj);
  filtr.addEventListener('change', rysuj);
  kontener.append(h('section.karta', h('h2', 'Planety'),
    h('p.slaby', 'Wybierz planetę i ustal, jak wygląda jej powierzchnia: ląd i woda, las, góry, rozmiar, doba, księżyce albo miasto. Edytor otworzy się w nowej karcie. Po zapisie gracze, którzy widzą planetę na mapie, wejdą na jej orbitę z karty planety i zobaczą ją tak samo. Skany i lądowania odkrywców się nie zmieniają.'),
    h('div.siatka', szukaj, filtr),
    h('div.rzad', h('button.btn', { type: 'button', onclick: async () => { wyczysc(info); try { await wczytaj(); } catch (e) { info.append(msg(e.message)); } } }, 'Odśwież listę'), licznik),
    info, lista));
  try { await wczytaj(); } catch (e) { info.append(msg(e.message)); }
}
