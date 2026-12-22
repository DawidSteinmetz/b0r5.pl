// OPEN TTD: zakazane przesyłki w skrytkach statku (api/ttd_przemyt.php). Sekcja okna statku na mapie:
// przesyłka na każdy kierunek trasy, rozkaz na wypadek kontroli, dobudowa skrytek i reputacja firmy.

import { h, wyczysc, czasGry, dwaKroki } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
const kr = (n) => `${liczba(Math.round(n))} kr`;
const procent = (p) => `${liczba(p * 100, p < 0.1 ? 1 : 0)}%`;

const pamiec = new Map(); // trasa → ostatnia odpowiedź, żeby odświeżenie okna nie migało
let otwarte = false;

// trasa — z ttd_trasy; zmiany — czy wolno wydawać polecenia; poZmianie() — po zapisie (nowe salda i trasy).
export function utworzPrzemyt({ trasa, zmiany, poZmianie = () => {} }) {
  const tresc = h('div', h('p.slaby', 'Pobieranie danych...'));
  const info = h('div', { 'aria-live': 'polite' });
  const wybrane = [trasa.przesylka, trasa.powrot && trasa.p_przesylka].filter(Boolean).length;
  const el = h('details.mapa-ttd-pule.przemyt', { open: otwarte, ontoggle: (e) => { otwarte = e.target.open; if (otwarte) wczytaj(); } },
    h('summary', wybrane ? 'W skrytkach jadą przesyłki' : 'Przesyłki poza manifestem'), info, tresc);
  let pobrano = false;

  function wczytaj() {
    if (pobrano) return;
    pobrano = true;
    api('ttd_przemyt', undefined, { trasa_id: trasa.id }).then((d) => { pamiec.set(trasa.id, d); rysuj(d); })
      .catch((e) => { wyczysc(tresc).append(h('p.slaby', e.message)); });
  }
  async function wykonaj(akcja, dane) {
    wyczysc(info);
    try {
      const d = await api(akcja, { trasa_id: trasa.id, ...dane });
      pamiec.set(trasa.id, d);
      rysuj(d);
      await poZmianie();
    } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); rysuj(pamiec.get(trasa.id)); }
  }

  function noga(d, n) {
    const w = n.przesylki.find((x) => x.kod === n.wybrana);
    const pole = n.noga ? 'p_przesylka' : 'przesylka';
    const nazwa = h('span.slaby', `${n.z} → ${n.na}`);
    if (!zmiany) return h('div', nazwa, ' ', w ? w.nazwa : 'puste skrytki');
    return h('div', h('label.mapa-ttd-pole', nazwa, h('select', { onchange: (e) => wykonaj('ttd_przemyt_ustaw', { [pole]: e.target.value }) },
      h('option', { value: '', selected: !w }, 'puste skrytki'),
      n.przesylki.map((x) => h('option', { value: x.kod, selected: x.kod === n.wybrana }, `${x.nazwa} · ${kr(x.zaplata)}`)))),
      w ? [h('div', 'Zapłata: ', h('b', kr(w.zaplata))), h('div', 'Ładunek: ', h('b', `${liczba(w.ilosc_t)} t`)), h('div', 'Ryzyko kontroli: ', h('b', procent(w.ryzyko)))] : null);
  }

  function rysuj(d) {
    if (!d) return;
    if (!d.gotowe) { wyczysc(tresc).append(h('p.slaby', 'Przesyłki czekają na aktualizację bazy (SQL 111).')); return; }
    const buduj = zmiany && !d.najem && d.dobudowa_maks_t > 0;
    const tony = buduj ? h('select', { 'aria-label': 'Ile ton skrytek dobudować' }, Array.from({ length: d.dobudowa_maks_t }, (_, i) => h('option', { value: i + 1 }, `${i + 1} t · ${kr((i + 1) * d.cena_t)}`))) : null;
    wyczysc(tresc).append(...[
      h('div', 'Skrytki: ', h('b', `${liczba(d.skrytki_t)} t`)),
      ...(d.skrytki_t ? d.nogi.map((n) => noga(d, n)) : [h('div.slaby', d.najem ? 'Kapitan nie pozwala przerabiać swojego statku.' : 'Ten statek nie ma skrytek.')]),
      d.skrytki_t && zmiany ? h('label.mapa-ttd-pole', h('span.slaby', 'Przy kontroli kapitan ma'), h('select', { onchange: (e) => wykonaj('ttd_przemyt_ustaw', { rozkaz: e.target.value }) },
        [['', `liczyć na skrytki · szansa ${procent(d.szanse.skrytki.szansa)}`], ['lapowka', `dać łapówkę · szansa ${procent(d.szanse.lapowka.szansa)}`], ['wyrzuc', 'wyrzucić przesyłkę']]
          .map(([k, x]) => h('option', { value: k, selected: d.rozkaz === k }, x)))) : null,
      buduj ? h('div.przemyt-dobuduj', h('label.mapa-ttd-pole', h('span.slaby', 'Dobuduj skrytki'), tony),
        h('button.przycisk.maly.drugi', { type: 'button', onclick: dwaKroki('Na pewno?', () => wykonaj('ttd_skrytki_dobuduj', { tony: Number(tony.value) })) }, 'Dobuduj')) : null,
      h('div', 'Podejrzenia Imperium: ', h('b' + (d.podejrzenia >= d.prog_kontraktow ? '.status-nieobecny' : ''), `${d.podejrzenia} / 100`)),
      d.podejrzenia >= d.prog_kontraktow ? h('div.status-nieobecny', 'Firma nie dostanie nowych kontraktów Imperialnych.') : null,
      h('div', 'Zaufanie półświatka: ', h('b', `${d.zaufanie} / 100`)),
      h('div.slaby', `Dostarczone przesyłki: ${liczba(d.dostaw)}`),
      h('div.slaby', `Konfiskaty: ${liczba(d.wpadek)}`),
      ...d.kontrole.map((k) => h('div.mapa-ttd-alert' + (k.zla ? '' : '.zwykly'), h('div.slaby', czasGry(k.czas_s)), k.opis)),
    ].filter(Boolean));
  }

  if (pamiec.has(trasa.id)) rysuj(pamiec.get(trasa.id));
  if (otwarte) wczytaj();
  return el;
}
