// Zakładka „Planety” panelu MG: lista planet z bazy (z map galaktyki i odkrytych przy gwiazdach szumu) i wejście do
// edytora wyglądu powierzchni. Edytor to prototyp planet otwarty jako #mg<id>; uprawnienia sprawdza serwer (api/planety_mg.php).
// „Wygeneruj ponownie” losuje planecie z map nowe ziarno; każdą zmianę da się cofnąć z historii (MECHANIKA.md 32).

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
  let planety = [], historia = false;

  const otworz = (p) => window.open(new URL(`../narzedzia/planety/prototyp/#mg${p.id}`, import.meta.url).href, '_blank', 'noopener');
  // Słońca i księżyce planety (narzedzia/planety/ciala.html, api/ciala_wyglad.php): plamy, granulacja, kratery, lód.
  const otworzCiala = (p) => window.open(new URL(`../narzedzia/planety/ciala.html#${p.id}`, import.meta.url).href, '_blank', 'noopener');
  // Co zmiana terenu może popsuć: skany i lądowania graczy, lokacje w kilometrach, desanty.
  const skutki = (p) => [p.lokacje ? `${p.lokacje} lokacji ma współrzędne w kilometrach: zostaną w tych samych miejscach, ale teren pod nimi będzie inny.` : '',
    p.desanty ? `Na planecie było ${p.desanty} desantów: ich lądowiska mogą wypaść na wodzie albo w górach.` : '',
    p.odkryta ? 'Skan i lądowanie odkrywców się nie zmienią, więc mogą nie pasować do nowego terenu.' : ''].filter(Boolean).join('\n');
  const zmien = async (akcja, p, pytanie, gotowe) => {
    if (!confirm([pytanie, skutki(p), historia ? 'Zmianę da się cofnąć przyciskiem „Cofnij”.' : 'Bez SQL 037 tej zmiany nie da się cofnąć.'].filter(Boolean).join('\n\n'))) return;
    wyczysc(info);
    try { await api(akcja, { id: p.id }); await wczytaj(); info.append(msg(gotowe, 'ok')); }
    catch (e) { info.append(msg(e.message)); }
  };
  const przywroc = (p) => zmien('mg_planeta_przywroc', p, `Usunąć ustawienia MG planety ${p.nazwa}? ${p.odkryta ? 'Wróci wygląd z ziarna.' : 'Wróci wygląd z typu planety, a do następnego zapisu MG znikną wejście na orbitę z mapy i desant.'}`, `Usunięto ustawienia planety ${p.nazwa}.`);
  const generuj = (p) => zmien('mg_planeta_generuj', p, `Wygenerować planetę ${p.nazwa} ponownie? Dostanie nowe ziarno: inne lądy, morza i góry. Rodzaj i pozostałe ustawienia zostaną.`, `${p.nazwa}: nowe ziarno. Obejrzyj je przyciskiem „Ustal powierzchnię”.`);
  const cofnij = (p) => zmien('mg_planeta_cofnij', p, `Cofnąć ostatnią zmianę wyglądu planety ${p.nazwa}?`, `${p.nazwa}: przywrócono poprzedni wygląd.`);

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
        h('td', p.ziarno === null ? (p.odkryta ? 'z ziarna' : h('span', 'z typu planety', h('div.slaby', `${p.typ || 'umiarkowana'}, bez desantu`))) : h('span', 'ustalił MG', h('div.slaby', `${p.zmienil}, ${kiedy(p.zmieniono_utc)}`))),
        h('td', h('div.rzad',
          p.kategoria === 'nieodkryta' ? h('span.slaby', 'edycja po odkryciu') : h('button.btn.glowny', { type: 'button', onclick: () => otworz(p) }, 'Ustal powierzchnię'),
          p.kategoria === 'nieodkryta' ? null : h('button.btn', { type: 'button', onclick: () => otworzCiala(p) }, 'Słońca i księżyce'),
          p.odkryta || p.kategoria === 'nieodkryta' ? null : h('button.btn', { type: 'button', onclick: () => generuj(p) }, 'Wygeneruj ponownie'),
          p.zmian ? h('button.btn', { type: 'button', title: `Zmian w historii: ${p.zmian}`, onclick: () => cofnij(p) }, 'Cofnij') : null,
          p.zakaz == null ? null : h('button.btn', { type: 'button', 'aria-pressed': String(p.zakaz), onclick: () => zakaz(p) }, p.zakaz ? 'Znieś zakaz desantu' : 'Zakaż desantu'),
          p.ziarno === null ? null : h('button.btn.zly', { type: 'button', onclick: () => przywroc(p) }, 'Usuń ustawienia')))))));
  }
  async function wczytaj() { ({ planety, historia = false } = await api('mg_planety')); rysuj(); }

  szukaj.addEventListener('input', rysuj);
  filtr.addEventListener('change', rysuj);
  kontener.append(h('section.karta', h('h2', 'Planety'),
    h('p.slaby', 'Każda planeta z map ma w oknie okrętu wygląd z ziarna według swojego typu (pustynna, lodowa, gazowa, miasto…). Desant jest na niej możliwy dopiero po Twojej zgodzie: zapisie w edytorze albo „Wygeneruj ponownie”. Edytor otworzy się w nowej karcie: ustalisz w nim rodzaj, ląd i wodę, las, góry, rozmiar, dobę, księżyce albo miasto. Po zapisie gracze, którzy widzą planetę na mapie, wejdą na jej orbitę z karty planety i zobaczą ją tak samo. Skany i lądowania odkrywców się nie zmieniają.'),
    h('div.siatka', szukaj, filtr),
    h('div.rzad', h('button.btn', { type: 'button', onclick: async () => { wyczysc(info); try { await wczytaj(); } catch (e) { info.append(msg(e.message)); } } }, 'Odśwież listę'), licznik),
    info, lista));
  try { await wczytaj(); } catch (e) { info.append(msg(e.message)); }
}
