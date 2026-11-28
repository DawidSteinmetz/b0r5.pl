// Zakładka „Widoczność” panelu MG: kategorie widoczności planet, wiedza kont o planetach i kartridże.
// Reguła „kto widzi planetę” jest po stronie serwera: api/widocznosc.php.

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const TRYBY = { wszyscy: 'wszyscy (także goście)', zalogowani: 'zalogowani gracze', wiedza: 'tylko konta z wiedzą', mg: 'tylko MG', nikt: 'nikt (zapieczętowana)' };
const ZRODLA = { mg: 'MG', kartridz: 'kartridż', odkrycie: 'odkrycie', migracja: 'migracja' };
const linie = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);

export async function panelWidocznosci(kontener) {
  const dane = await api('widocznosc_mg');
  const info = h('div');
  const akcja = (nazwa, body, ok) => async () => {
    try {
      await api(nazwa, body());
      wyczysc(kontener);
      await panelWidocznosci(kontener);
      kontener.prepend(msg(ok, 'ok'));
    } catch (e) { wyczysc(info).append(msg(e.message)); }
  };
  const wyborKategorii = (pusta = false) => h('select',
    pusta ? h('option', { value: '' }, '— planeta —') : null,
    ...dane.kategorie.map((k) => h('option', { value: k.kod }, `${k.nazwa} (${k.kod})`)));
  const nazwaKategorii = Object.fromEntries(dane.kategorie.map((k) => [k.kod, k.nazwa]));

  // Słownik kategorii
  const kKod = h('input', { placeholder: 'kod, np. imperialna_tajna' });
  const kNazwa = h('input', { placeholder: 'Nazwa' });
  const kTryb = h('select', ...Object.entries(TRYBY).map(([v, n]) => h('option', { value: v }, n)));
  kTryb.value = 'wiedza';
  const kZnacznik = h('input', { placeholder: 'Znacznik na mapie (opcjonalnie)' });
  const kKolejnosc = h('input', { type: 'number', value: 50, style: 'width:6em' });
  const kOpis = h('input', { placeholder: 'Opis dla MG', style: 'width:100%' });
  const edytuj = (k) => { kKod.value = k.kod; kNazwa.value = k.nazwa; kTryb.value = k.tryb; kZnacznik.value = k.znacznik; kKolejnosc.value = k.kolejnosc; kOpis.value = k.opis; };

  // Planeta -> kategoria
  const pPlaneta = h('input', { placeholder: 'Nazwa planety z mapy' });
  const pKategoria = wyborKategorii();

  // Wiedza
  const wLogin = h('input', { placeholder: 'login konta' });
  const wPlaneta = h('input', { placeholder: 'planeta (albo wybierz kategorię)' });
  const wKategoria = wyborKategorii(true);

  // Kartridże
  const cKod = h('input', { placeholder: 'kod, np. KRT-OUTER-01' });
  const cNazwa = h('input', { placeholder: 'Nazwa kartridża (widzi ją gracz)' });
  const cOpis = h('input', { placeholder: 'Opis (widzi go gracz)', style: 'width:100%' });
  const cPlanety = h('textarea', { style: 'min-height:100px;width:100%', placeholder: 'Planety, jedna w linii' });
  const cKategorie = h('input', { placeholder: 'kategorie (kody, po przecinku) — opcjonalnie' });
  const edytujKartridz = (k) => { cKod.value = k.kod; cNazwa.value = k.nazwa; cOpis.value = k.opis; cPlanety.value = k.lista.join('\n'); cKategorie.value = k.kategorie || ''; };
  const dLogin = h('input', { placeholder: 'login konta' });
  const dKartridz = h('select', ...dane.kartridze.map((k) => h('option', { value: k.kod }, `${k.nazwa} (${k.kod})`)));
  const kodKartridza = Object.fromEntries(dane.kartridze.map((k) => [String(k.id), k]));

  kontener.append(
    h('h2', 'Kategorie widoczności'),
    h('p.slaby', 'Kategoria planety decyduje, kto ją widzi na mapie, w nawigacji, w katalogu i w danych publicznych. Planety zapieczętowane leżą poza mapą (mapa_planety_ukryte) i odsłania się je migracją.'),
    h('table',
      h('tr', h('th', 'Kod'), h('th', 'Nazwa'), h('th', 'Kto widzi'), h('th', 'Znacznik'), h('th', 'Planet'), h('th', '')),
      ...dane.kategorie.map((k) => h('tr',
        h('td', k.kod), h('td', k.nazwa), h('td', TRYBY[k.tryb] || k.tryb), h('td', k.znacznik || '—'), h('td', String(k.planet)),
        h('td', h('button.btn', { type: 'button', onclick: () => edytuj(k) }, 'Edytuj'))))),
    h('div.rzad', kKod, kNazwa, kTryb, kZnacznik, kKolejnosc), kOpis,
    h('div.rzad', h('button.btn.glowny', { type: 'button', onclick: akcja('widocznosc_kategoria_zapisz',
      () => ({ kod: kKod.value.trim(), nazwa: kNazwa.value, tryb: kTryb.value, znacznik: kZnacznik.value, kolejnosc: Number(kKolejnosc.value), opis: kOpis.value }),
      'Zapisano kategorię.') }, 'Zapisz kategorię')),

    h('h2', 'Planety niejawne'),
    h('div.rzad', pPlaneta, pKategoria, h('button.btn.glowny', { type: 'button', onclick: akcja('widocznosc_planeta_kategoria',
      () => ({ planeta: pPlaneta.value, kategoria: pKategoria.value }), 'Zmieniono kategorię planety.') }, 'Ustaw kategorię')),
    dane.planety.length
      ? h('table', h('tr', h('th', 'Planeta'), h('th', 'Kategoria')),
        ...dane.planety.map((p) => h('tr', h('td', p.nazwa), h('td', nazwaKategorii[p.kategoria] || p.kategoria))))
      : h('p.slaby', 'Wszystkie planety mapy są jawne.'),

    h('h2', 'Wiedza kont'),
    h('p.slaby', 'Konto zna planetę (albo całą kategorię) — widzi wtedy planety o trybie „tylko konta z wiedzą”.'),
    h('div.rzad', wLogin, wPlaneta, wKategoria,
      h('button.btn.glowny', { type: 'button', onclick: akcja('widocznosc_wiedza',
        () => ({ login: wLogin.value, planeta: wPlaneta.value, kategoria: wKategoria.value }), 'Nadano wiedzę.') }, 'Nadaj'),
      h('button.btn', { type: 'button', onclick: akcja('widocznosc_wiedza',
        () => ({ login: wLogin.value, planeta: wPlaneta.value, kategoria: wKategoria.value, odbierz: true }), 'Odebrano wiedzę.') }, 'Odbierz')),
    h('table', h('tr', h('th', 'Konto'), h('th', 'Planeta / kategoria'), h('th', 'Źródło'), h('th', 'Od')),
      ...dane.wiedza.map((w) => h('tr', h('td', w.konto_login), h('td', w.planeta), h('td', ZRODLA[w.zrodlo] || w.zrodlo), h('td', czasGry(w.nadano)))),
      ...dane.wiedza_kategorie.map((w) => h('tr', h('td', w.konto_login), h('td', `kategoria: ${nazwaKategorii[w.kategoria] || w.kategoria}`),
        h('td', ZRODLA[w.zrodlo] || w.zrodlo), h('td', czasGry(w.nadano))))),

    h('h2', 'Kartridże'),
    h('p.slaby', 'Kartridż z danymi nawigacyjnymi: gracz wgrywa go w datapadzie (Karta postaci → Ekwipunek) i poznaje zapisane planety. Planety muszą być na mapie; zwykle w kategorii „nieznana”.'),
    h('table', h('tr', h('th', 'Kod'), h('th', 'Nazwa'), h('th', 'Planety'), h('th', 'Kategorie'), h('th', '')),
      ...dane.kartridze.map((k) => h('tr', h('td', k.kod), h('td', k.nazwa), h('td', k.lista.join(', ') || '—'), h('td', k.kategorie || '—'),
        h('td', h('button.btn', { type: 'button', onclick: () => edytujKartridz(k) }, 'Edytuj'))))),
    h('div.rzad', cKod, cNazwa, cKategorie), cOpis, cPlanety,
    h('div.rzad', h('button.btn.glowny', { type: 'button', onclick: akcja('kartridz_zapisz',
      () => ({ kod: cKod.value.trim(), nazwa: cNazwa.value, opis: cOpis.value, planety: linie(cPlanety.value),
        kategorie: cKategorie.value.split(',').map((x) => x.trim()).filter(Boolean) }), 'Zapisano kartridż.') }, 'Zapisz kartridż')),
    h('h3', 'Wydaj kartridż'),
    dane.kartridze.length
      ? h('div.rzad', dLogin, dKartridz, h('button.btn.glowny', { type: 'button', onclick: akcja('kartridz_daj',
        () => ({ login: dLogin.value, kartridz: dKartridz.value }), 'Wydano kartridż.') }, 'Wydaj'))
      : h('p.slaby', 'Najpierw zapisz kartridż.'),
    h('table', h('tr', h('th', 'Konto'), h('th', 'Kartridż'), h('th', 'Otrzymano'), h('th', 'Wgrano'), h('th', '')),
      ...dane.egzemplarze.map((e) => h('tr', h('td', e.konto_login), h('td', kodKartridza[String(e.kartridz_id)]?.nazwa || e.kartridz_id),
        h('td', czasGry(e.otrzymano)), h('td', e.wgrano ? czasGry(e.wgrano) : '—'),
        h('td', h('button.btn', { type: 'button', onclick: akcja('kartridz_zabierz', () => ({ id: e.id }), 'Zabrano kartridż (nadana wiedza zostaje).') }, 'Zabierz'))))),
    info);
}
