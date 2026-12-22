// Panel MG: konta graczy, dokumenty dekodera, komunikaty holonetu, dane frakcji, harmonogram.
// To narzędzie poza światem gry, więc mówi normalnym językiem.

import { h, wyczysc, czasGry, dataKrotka, swiat } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';
import { panelWydarzen } from './wydarzenia.js';
import { panelCzasu } from './czas.js';
import { panelGospodarki } from './gospodarka.js';
import { panelArchiwumCen } from './archiwum.js';
import { panelWyczynow } from './wyczyny.js';
import { panelWidocznosci } from './widocznosc.js';
import { panelGeneratora } from './generator.js';
import { KARIERY, karieraPostaci, normalizujKarte, rachunekPD } from '../js/rdzen/eote.js';
import { panelGrafik } from './grafiki.js';
import { panelPlanet } from './planety.js';
import { panelStatkow } from './statki.js';
import { panelZgod } from '../js/rdzen/wskazniki.js';

const FRAKCJE = ['Rebelia', 'Imperium', 'Syndykat'];
const glowna = document.getElementById('glowna');
const menu = document.getElementById('menu');
let biezaca = 'stan';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const pole = (etykieta, el) => h('label', etykieta, el);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);

function bezpiecznie(fn) {
  return async (...a) => {
    try {
      await fn(...a);
    } catch (e) {
      glowna.prepend(msg(e.message));
    }
  };
}

// ---------- start ----------

async function start() {
  let s;
  try {
    s = await api('stan');
  } catch (e) {
    wyczysc(glowna).append(msg('Brak połączenia z API: ' + e.message),
      h('p.slaby', 'Jeśli ten świat nie odpowiada, wybierz w nagłówku inny i zaloguj się tam. Przyczynę pokaże „Dziennik błędów serwera” w zakładce Czas.'));
    przelacznikSwiata(true);
    return;
  }
  if (s.uzytkownik?.rola === 'mg') return panel(s.uzytkownik);
  if (!s.mgIstnieje) return zalozMG();
  logowanie(s.uzytkownik ? 'To konto nie ma uprawnień MG.' : '');
}

function logowanie(komunikat) {
  const login = h('input', { autocomplete: 'username' });
  const klucz = h('input', { type: 'password', autocomplete: 'current-password' });
  const info = h('div', komunikat ? msg(komunikat) : null);
  wyczysc(glowna).append(h('form.karta', {
    style: 'max-width:380px',
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        const { uzytkownik } = await api('zaloguj', { login: login.value, klucz: klucz.value });
        if (uzytkownik.rola !== 'mg') return logowanie('To konto nie ma uprawnień MG.');
        panel(uzytkownik);
      } catch (err) {
        wyczysc(info).append(msg(err.message));
      }
    },
  }, h('h2', 'Logowanie MG'), info, pole('Login', login), h('br'), pole('Hasło', klucz), h('br'),
  h('button.btn.glowny', { type: 'submit' }, 'Zaloguj')));
}

function zalozMG() {
  const login = h('input');
  const klucz = h('input', { type: 'password', minlength: 8 });
  const info = h('div');
  wyczysc(glowna).append(h('form.karta', {
    style: 'max-width:420px',
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        const { uzytkownik } = await api('mg_zaloz', { login: login.value, klucz: klucz.value });
        panel(uzytkownik);
      } catch (err) {
        wyczysc(info).append(msg(err.message));
      }
    },
  }, h('h2', 'Pierwsze uruchomienie'), h('p.slaby', 'Nie ma jeszcze konta MG. Załóż je teraz (hasło min. 8 znaków). Później ta opcja znika.'),
  info, pole('Login MG', login), h('br'), pole('Hasło', klucz), h('br'), h('button.btn.glowny', { type: 'submit' }, 'Załóż konto MG')));
}

// Przełącznik świata w nagłówku (gra właściwa albo instancja, np. „Od Proklamacji” z OPEN TTD). Po zmianie panel wczytuje
// się od nowa w tej samej zakładce. Wybór dotyczy całej przeglądarki, także otwartej w niej gry (api/instancje.php).
// Przy awarii świata (poBledzie) przełącznik jest jedyną drogą do panelu, więc także bieżący świat można wybrać ponownie.
async function przelacznikSwiata(poBledzie = false) {
  const el = wyczysc(document.getElementById('swiaty'));
  let d;
  try { d = await api('instancje'); } catch (e) { el.append(h('span.slaby', `Nie udało się wczytać światów: ${e.message}`)); return; }
  if (d.instancje.length < 2) { el.append(h('span.slaby', 'Brak instancji w api/konfiguracja-bazy.php')); return; }
  const przyciski = d.instancje.map((i) => {
    const wybrany = (i.kod || null) === (d.biezaca.kod || null);
    return h('button' + (wybrany ? '.on' : ''), { type: 'button', 'aria-pressed': String(wybrany), onclick: async () => {
      if (wybrany && !poBledzie && !swiat().zmieniony) return;
      for (const p of przyciski) p.disabled = true;
      try {
        await api('instancja_wybierz', { kod: i.kod || '' });
        try { sessionStorage.setItem('mg.zakladka', biezaca); } catch { /* bez pamięci panel otworzy pierwszą zakładkę */ }
        location.reload();
      } catch (e) {
        for (const p of przyciski) p.disabled = false;
        glowna.prepend(msg(e.message));
      }
    } }, i.nazwa);
  });
  el.append(...przyciski);
}

function panel(u) {
  document.getElementById('kto').textContent = 'Zalogowano: ' + u.login;
  // Świat i jego data widoczne w każdej zakładce: wszystkie zmiany w panelu trafiają do tego świata.
  const znacznik = document.getElementById('swiat');
  const pokazSwiat = () => {
    const x = swiat();
    znacznik.classList.toggle('zmieniony', x.zmieniony);
    znacznik.textContent = x.zmieniony ? `W innej karcie wybrano świat: ${x.nazwa}. Odśwież stronę.` : x.nazwa ? `Świat: ${x.nazwa} · ${czasGry()}` : '';
  };
  pokazSwiat();
  setInterval(pokazSwiat, 1000);
  przelacznikSwiata();
  menu.hidden = false;
  const zakladki = { stan: 'Stan postaci', karty: 'Karty postaci', generator: 'Generator postaci', grafiki: 'Grafiki lokacji', mapa: 'Mapa', planety: 'Planety', widocznosc: 'Widoczność', bitwy: 'Bitwy / radar', floty: 'Floty', statki: 'Statki', czas: 'Czas', wyczyny: 'Wyczyny', konta: 'Konta', bank: 'Bank', gielda: 'Giełda', gospodarka: 'Gospodarka', archiwum: 'Archiwum cen', wydarzenia: 'Wydarzenia', rekrutacja: 'Rekrutacja', katalog: 'Katalog', dokumenty: 'Dokumenty', kanaly: 'Kanały', holonet: 'Holonet', frakcje: 'Frakcje', harmonogram: 'Kalendarz' };
  // Zakładka sprzed przełączenia świata (jednorazowo).
  try {
    const z = sessionStorage.getItem('mg.zakladka');
    sessionStorage.removeItem('mg.zakladka');
    if (z && Object.hasOwn(zakladki, z)) biezaca = z;
  } catch { /* bez pamięci przeglądarki */ }
  const rysujMenu = () => wyczysc(menu).append(
    ...Object.entries(zakladki).map(([k, n]) => h('button' + (k === biezaca ? '.on' : ''), { onclick: () => { biezaca = k; rysujMenu(); otworz(); } }, n)),
    h('button', { onclick: async () => { await api('wyloguj', {}); location.reload(); } }, 'Wyloguj'));
  rysujMenu();
  otworz();
}

function otworz() {
  wyczysc(glowna);
  ({ stan: stanPostaci, karty: kartyPostaci, mapa, bitwy: bitwyRadar, floty, czas: () => panelCzasu(glowna), gospodarka: () => panelGospodarki(glowna), archiwum: () => panelArchiwumCen(glowna), wyczyny: () => panelWyczynow(glowna), widocznosc: () => panelWidocznosci(glowna), generator: () => panelGeneratora(glowna), grafiki: () => panelGrafik(glowna), planety: () => panelPlanet(glowna), statki: () => panelStatkow(glowna), konta, bank, gielda, wydarzenia, firmy, rekrutacja, katalog, dokumenty, kanaly, holonet, frakcje, harmonogram }[biezaca])().catch((e) => glowna.prepend(msg(e.message)));
}

async function floty() {
  let dane = await api('mg_floty');
  let flotaId = Number(dane.floty[0]?.id || 0);
  const status = h('div');
  const widok = h('div');
  const nowaNazwa = h('input', { placeholder: 'Nazwa nowej floty' });
  const opcjeNpc = () => [h('option', { value: '' }, 'Bez kapitana NPC'), ...dane.npc.map((n) => h('option', { value: n.id }, `${n.nazwa} · NPC`))];
  const nowyDowodca = h('select', [h('option', { value: '' }, 'Bez dowódcy gracza'), ...dane.konta.map((k) => h('option', { value: k.login }, `${k.postac} · ${k.login}`))]);
  const nowyDowodcaNpc = h('select', opcjeNpc());
  nowyDowodca.addEventListener('change', () => { if (nowyDowodca.value) nowyDowodcaNpc.value = ''; });
  nowyDowodcaNpc.addEventListener('change', () => { if (nowyDowodcaNpc.value) nowyDowodca.value = ''; });
  const selektor = h('select');
  const nazwyStatkow = new Map(dane.jednostki.map((j) => [Number(j.id), j.nazwa]));

  async function przeladuj(id = flotaId) {
    dane = await api('mg_floty');
    flotaId = Number(id || dane.floty[0]?.id || 0);
    render();
  }

  function render() {
    wyczysc(glowna).append(h('h1', 'Edytor flot'), h('p.slaby', 'Każdy okręt może należeć tylko do jednej floty. Nazwy zmienisz tutaj dla składów flot, a dowolnego statku także w zakładce Mapa → Edytuj.'),
      panelZgod({ tytul: 'Wskaźniki pokładowe — goście na wszystkich okrętach (MG)' }),
      h('section.karta', h('h2', 'Nowa flota'), nowaNazwa, nowyDowodca,
        pole('Kapitan NPC (opcjonalnie)', nowyDowodcaNpc),
        h('button.btn.glowny', { onclick: async () => { try { const r = await api('mg_flota_zapisz', { nazwa: nowaNazwa.value, dowodca_login: nowyDowodca.value, dowodca_osoba_id: Number(nowyDowodcaNpc.value || 0) }); nowaNazwa.value = ''; await przeladuj(r.flota_id); } catch (e) { wyczysc(status).append(msg(e.message)); } } }, 'Utwórz flotę')),
      h('section.karta', h('h2', 'Wybierz flotę'), pole('Flota', selektor), status, widok));
    wyczysc(selektor).append(...dane.floty.map((f) => h('option', { value: f.id, selected: Number(f.id) === flotaId }, f.nazwa)));
    selektor.onchange = () => { flotaId = Number(selektor.value); render(); };
    const f = dane.floty.find((x) => Number(x.id) === flotaId);
    wyczysc(widok);
    if (!f) { widok.append(h('p.slaby', 'Nie ma jeszcze floty do edycji.')); return; }

    const nazwa = h('input', { value: f.nazwa, maxlength: 160 });
    const dowodca = h('select', [h('option', { value: '' }, 'Bez dowódcy'), ...dane.konta.map((k) => h('option', { value: k.login, selected: k.login === f.dowodca_login }, `${k.postac} · ${k.login}`))]);
    const dowodcaNpc = h('select', [h('option', { value: '' }, 'Bez kapitana NPC'), ...dane.npc.map((n) => h('option', { value: n.id, selected: Number(n.id) === Number(f.dowodca_osoba_id) }, `${n.nazwa} · NPC`))]);
    dowodca.addEventListener('change', () => { if (dowodca.value) dowodcaNpc.value = ''; });
    dowodcaNpc.addEventListener('change', () => { if (dowodcaNpc.value) dowodca.value = ''; });
    const sloty = h('div');
    const kolejnosc = [...f.jednostki].sort((a, b) => Number(a.kolejnosc || 0) - Number(b.kolejnosc || 0));
    let wybrane = kolejnosc.map((j) => Number(j.obiekt_id));
    if (!wybrane.length) wybrane = [0];

    function renderSlotow() {
      wyczysc(sloty);
      if (wybrane.length && wybrane.at(-1)) wybrane.push(0);
      wybrane.forEach((wartosc, indeks) => {
        const select = h('select');
        const opcje = [h('option', { value: 0 }, '— wybierz okręt —')];
        for (const j of dane.jednostki) {
          const id = Number(j.id);
          const aktualnaFlota = dane.floty.find((z) => Number(z.id) === Number(j.flota_id));
          const zajetaGdziesIndziej = j.flota_id && Number(j.flota_id) !== flotaId;
          const duplikat = wybrane.some((inny, i) => i !== indeks && Number(inny) === id);
          const stan = zajetaGdziesIndziej ? ` · już w: ${aktualnaFlota?.nazwa || 'innej flocie'}` : (Number(j.flota_id) === flotaId ? ' · w tej flocie' : ' · wolny');
          opcje.push(h('option', { value: id, selected: id === Number(wartosc), disabled: zajetaGdziesIndziej || duplikat }, `${j.nazwa} · ${j.klasa || j.typ}${stan}`));
        }
        select.append(...opcje);
        select.value = String(wartosc || 0);
        select.addEventListener('change', () => { wybrane[indeks] = Number(select.value); renderSlotow(); });
        const jednostka = dane.jednostki.find((j) => Number(j.id) === Number(wartosc));
        const nazwaStatku = jednostka ? h('label', 'Nazwa statku', h('input', { maxlength: 160, value: nazwyStatkow.get(Number(wartosc)) || jednostka.nazwa, oninput: (ev) => nazwyStatkow.set(Number(wartosc), ev.currentTarget.value) })) : null;
        const usun = wartosc ? h('button.btn.zly', { type: 'button', onclick: () => {
          wybrane.splice(indeks, 1);
          if (!wybrane.length) wybrane = [0];
          renderSlotow();
        } }, 'Usuń z floty') : null;
        sloty.append(h('div.mapa-gm-slot', h('span', indeks === 0 ? 'Okręt flagowy' : `Okręt ${indeks + 1}`), select, nazwaStatku, usun));
      });
    }
    renderSlotow();

    const zapisz = h('button.btn.glowny', { onclick: async () => {
      try {
        const r = await api('mg_flota_zapisz', { id: f.id, nazwa: nazwa.value, dowodca_login: dowodca.value, dowodca_osoba_id: Number(dowodcaNpc.value || 0) });
        const ids = [...new Set(wybrane.filter(Boolean).map(Number))];
        const tie = {}, rola = {};
        const kolejnosc = {};
        ids.forEach((id, index) => { const j = dane.jednostki.find((x) => Number(x.id) === id); tie[id] = j?.tie_liczba ?? ''; rola[id] = index === 0 ? 'okręt flagowy' : `okręt ${index + 1}`; kolejnosc[id] = index; });
        const nazwy = Object.fromEntries(ids.map((id) => [id, nazwyStatkow.get(id) || dane.jednostki.find((j) => Number(j.id) === id)?.nazwa || '']));
        await api('mg_flota_jednostki', { flota_id: f.id, jednostki: ids, tie, rola, kolejnosc, nazwy });
        wyczysc(status).append(msg('Zapisano skład floty.', 'sukces'));
        await przeladuj(f.id);
      } catch (e) { wyczysc(status).append(msg(e.message)); }
    } }, 'Zapisz flotę');

    const nx = h('input', { type: 'number', step: '0.1', placeholder: 'X' }), ny = h('input', { type: 'number', step: '0.1', placeholder: 'Y' });
    const powod = h('input', { placeholder: 'Powód teleportacji sesyjnej' });
    const teleport = h('button.btn', { onclick: async () => {
      try {
        if (nx.value === '' || ny.value === '') throw new Error('Podaj współrzędne docelowe.');
        await api('mg_mapa_teleport', { flota_id: f.id, x: Number(nx.value), y: Number(ny.value), powod: powod.value });
        wyczysc(status).append(msg('Flota przeniesiona; operacja zapisana w dzienniku MG.', 'sukces'));
      } catch (e) { wyczysc(status).append(msg(e.message)); }
    } }, 'Teleportuj flotę');
    const pierwsza = f.jednostki?.[0] || {};
    const kursMg = h('input', { type: 'number', min: 0, max: 359, step: 1, placeholder: 'Kurs °', value: pierwsza.kurs != null ? Math.round(pierwsza.kurs) : '', style: 'max-width:110px' });
    const orbitaMg = h('input', { type: 'number', min: 0, max: 359, step: 1, placeholder: 'Orbita °', value: pierwsza.orbita_deg != null ? Math.round(pierwsza.orbita_deg) : '', style: 'max-width:110px' });
    const rozbityMg = h('input', { type: 'checkbox', checked: Number(pierwsza.rozbity) === 1 });
    // Prywatny statek: właściciel (login) i lokalizator (zasięg pc; wyłączony np. gdy złodziej go znalazł).
    const wlascicielMg = h('input', { placeholder: 'login właściciela', value: pierwsza.wlasciciel_login || '', style: 'max-width:150px' });
    const zasiegMg = h('input', { type: 'number', min: 0, step: 10, value: pierwsza.lokalizator_zasieg_pc ?? '', placeholder: 'pc', style: 'max-width:90px' });
    const lokalizatorMg = h('input', { type: 'checkbox', checked: pierwsza.lokalizator_aktywny == null || Number(pierwsza.lokalizator_aktywny) === 1 });
    // Frakcja floty: kolor na mapie graczy (sojusznik zielony, wróg czerwony, neutralny biały).
    const frakcjaMg = h('select', [['', 'automatycznie'], ...FRAKCJE.map((x) => [x, x]), ['neutralna', 'neutralna']]
      .map(([v, n]) => h('option', { value: v, selected: (pierwsza.frakcja || '') === v }, n)));
    const ustawKursMg = h('button.btn', { type: 'button', onclick: async () => {
      try {
        const dane = { flota_id: f.id, rozbity: rozbityMg.checked ? 1 : 0, frakcja: frakcjaMg.value,
          wlasciciel_login: wlascicielMg.value, lokalizator_aktywny: lokalizatorMg.checked ? 1 : 0 };
        if (zasiegMg.value !== '') dane.lokalizator_zasieg = Number(zasiegMg.value);
        if (kursMg.value !== '') dane.kurs = Number(kursMg.value);
        if (orbitaMg.value !== '') dane.orbita = Number(orbitaMg.value);
        await api('mg_flota_kurs', dane);
        wyczysc(status).append(msg('Zapisano kurs, miejsce na orbicie i stan floty (bez manewru).', 'sukces'));
      } catch (e) { wyczysc(status).append(msg(e.message)); }
    } }, 'Ustaw od razu');
    const konfiguracje = f.jednostki.map((j) => {
        const num = (key, value, step = '1') => h('label', key, h('input', { type: 'number', step, value: value ?? '', style: 'width:100px' }));
      const vals = {
        moc_reaktora: num('Reaktor', j.moc_reaktora), moc_hipernapedu: num('Napęd', j.moc_hipernapedu), klasa_hipernapedu: num('Klasa', j.klasa_hipernapedu, '0.1'),
        predkosc_pc_na_godzine: num('pc/godz.', j.predkosc_pc_na_godzine), paliwo: num('Paliwo', j.paliwo), paliwo_maks: num('Max paliwa', j.paliwo_maks), paliwo_na_parsek: num('Paliwo/pc', j.paliwo_na_parsek, '0.001'),
        sprawnosc_reaktora: num('Stan reaktora %', j.sprawnosc_reaktora), sprawnosc_hipernapedu: num('Stan napędu %', j.sprawnosc_hipernapedu), szum_bazowy: num('Szum °', j.szum_bazowy, '0.01'),
        obrot_deg_na_min: num('Obrót °/min', j.obrot_deg_na_min, '1'),
        komputer_klasa: num('Komputer (1–5)', j.komputer_klasa, '1'),
        oslony: num('Osłony %', j.oslony ?? 100, '1'), kadlub: num('Kadłub %', j.kadlub ?? 100, '1'),
        predkosc_podswietlna_kms: num('Podświetlna km/s', j.predkosc_podswietlna_kms ?? 300, '10'),
        ...(j.atmosferyczna_kmh != null ? { atmosferyczna_kmh: num('Atmosfera km/h', j.atmosferyczna_kmh, '10') } : {}),
        ...(j.podswietlna_pc_doba != null ? { podswietlna_pc_doba: num('Podświetlna pc/doba', j.podswietlna_pc_doba, '0.5') } : {}),
      };
      // Stan komputera: zhakowany = automat działa, ale po cichu daje duży rozrzut; przejęty/brak = mostek liczy ręcznie.
      const stanKomputera = h('select', ['sprawny', 'zhakowany', 'przejety', 'brak'].map((v) => h('option', { value: v, selected: (j.komputer_stan || 'sprawny') === v }, v)));
      // Może lądować: zdolność tej konkretnej jednostki (prom, Kom'rk, Gozanti…), nie całej klasy.
      const mozeLadowac = h('select', [['1', 'Tak'], ['0', 'Nie']].map(([v, n]) => h('option', { value: v, selected: String(Number(j.moze_ladowac) || 0) === v }, n)));
      const save = h('button.btn', { type: 'button', onclick: async () => {
        try { const payload = { obiekt_id: j.obiekt_id, komputer_stan: stanKomputera.value, moze_ladowac: Number(mozeLadowac.value) }; for (const [key, el] of Object.entries(vals)) payload[key] = Number(el.querySelector('input').value); await api('mg_naped_zapisz', payload); wyczysc(status).append(msg(`Zapisano napęd: ${j.obiekt_nazwa}`, 'sukces')); }
        catch (e) { wyczysc(status).append(msg(e.message)); }
      } }, 'Zapisz napęd');
      return h('details', h('summary', `${j.obiekt_nazwa || 'Jednostka'} · kurs ${Math.round(j.kurs ?? 90)}° · komputer ${j.komputer_klasa ?? 3} (${j.komputer_stan || 'sprawny'}) · może lądować: ${Number(j.moze_ladowac) ? 'Tak' : 'Nie'} · profil napędu`),
        h('div.mapa-gm-naped', ...Object.values(vals), h('label', 'Komputer nawigacyjny', stanKomputera), h('label', 'Może lądować', mozeLadowac), save));
    });
    const usunFlote = h('section.mapa-gm-usun-flote', h('h3', 'Usuń flotę'),
      h('p.slaby', 'Zwalnia okręty z tej floty i jej podgrup. Jednostki oraz historia rozkazów pozostaną w bazie.'),
      h('button.btn.zly.mapa-gm-przycisk-usun', { type: 'button', onclick: async (ev) => {
        const przycisk = ev.currentTarget;
        przycisk.disabled = true;
        try {
          await api('mg_flota_usun', { id: f.id });
          await przeladuj(0);
          wyczysc(status).append(msg(`Usunięto flotę „${f.nazwa}”. Jej jednostki są wolne.`, 'sukces'));
        } catch (e) { przycisk.disabled = false; wyczysc(status).append(msg(e.message)); }
      } }, 'Usuń flotę i zwolnij jej jednostki'));
    wyczysc(widok).append(h('h2', f.nazwa), h('div.formularz', pole('Nazwa floty', nazwa), pole('Dowódca', dowodca)),
      h('h3', 'Skład'), sloty, zapisz, h('h3', 'Teleport GM'), h('p.slaby', 'Przerywa aktywne skoki i zapisuje autora oraz powód.'),
      h('div.formularz', nx, ny, powod, teleport),
      h('p.slaby', 'Kąty: 0° = wschód, 90° = północ. Kurs = kierunek dziobu (z mostka ISD widać to, na co patrzy dziób). Orbita = strona planety, przy której stoi flota (dzień/noc, księżyc). Rozbita = wrak na powierzchni: z mostka widać powierzchnię. Tu zmiany są natychmiastowe; dowódca zmienia kurs manewrem (czas zależy od „Obrót °/min” najwolniejszej jednostki).'),
      h('div.formularz', pole('Kurs °', kursMg), pole('Orbita °', orbitaMg), pole('Frakcja', frakcjaMg), h('label', rozbityMg, ' rozbita na planecie'), ustawKursMg),
      h('div.formularz', pole('Właściciel (prywatny statek)', wlascicielMg), pole('Lokalizator: zasięg', zasiegMg), h('label', lokalizatorMg, ' lokalizator działa')), h('h3', 'Profile napędu'), ...konfiguracje, usunFlote);
  }
  render();
}

// ---------- mapa: pozycje, jednostki i dostępy ----------

async function mapa() {
  let { obiekty, konta } = await api('mg_mapa_obiekty');
  const typy = [['jednostka', 'Jednostka'], ['statek', 'Statek'], ['pojazd', 'Pojazd'], ['instalacja', 'Instalacja'], ['inne', 'Inny obiekt']];
  const form = (e = {}) => {
    const nazwa = h('input', { value: e.nazwa || '', maxlength: 160 });
    const typ = h('select', typy.map(([v, n]) => h('option', { value: v, selected: (e.typ || 'statek') === v }, n)));
    const rodzaj = h('input', { value: e.rodzaj || '' });
    const klasa = h('input', { value: e.klasa || '' });
    const wlasciciel = h('input', { value: e.wlasciciel || '' });
    const status = h('input', { value: e.status || '' });
    const x = h('input', { type: 'number', step: '0.1', value: e.x ?? '' });
    const y = h('input', { type: 'number', step: '0.1', value: e.y ?? '' });
    const kolor = h('input', { type: 'color', value: e.kolor || '#00ff66' });
    const znacznik = h('select', ['trojkat', 'kolo', 'kwadrat', 'romb'].map((v) => h('option', { value: v, selected: (e.znacznik || 'trojkat') === v }, v)));
    const opis = h('textarea', { maxlength: 5000 }, e.opis || '');
    const udostepnij = h('select', { multiple: true, size: Math.min(6, Math.max(2, konta.length)), style: 'min-height:90px' }, konta.map((k) => h('option', { value: k.login, selected: (e.odbiorcy || []).includes(k.login) }, `${k.login} · ${k.postac}`)));
    const info = h('div');
    const zapisz = bezpiecznie(async () => {
      await api('mg_mapa_obiekt_zapisz', { id: e.id || 0, nazwa: nazwa.value, typ: typ.value, rodzaj: rodzaj.value, klasa: klasa.value,
        wlasciciel: wlasciciel.value, status: status.value, x: Number(x.value), y: Number(y.value), kolor: kolor.value, znacznik: znacznik.value,
        opis: opis.value, odbiorcy: [...udostepnij.selectedOptions].map((o) => o.value) });
      wyczysc(glowna); await mapa();
      glowna.prepend(msg('Zapisano obiekt mapy.', 'ok'));
    });
    return h('div.karta', h('h2', e.id ? `Edycja: ${e.nazwa}` : 'Nowa jednostka lub obiekt'),
      e.typ === 'postac' ? h('p.slaby', 'Pozycję postaci pobieramy z jej karty. Edytuj ją w zakładce Karty postaci.') : null,
      e.typ === 'postac' ? null : h('div.siatka', pole('Nazwa', nazwa), pole('Typ', typ), pole('Rodzaj', rodzaj), pole('Klasa', klasa), pole('Właściciel / frakcja', wlasciciel), pole('Status', status), pole('X galaktyczne', x), pole('Y galaktyczne', y), pole('Kolor znacznika', kolor), pole('Kształt znacznika', znacznik), pole('Opis', opis), pole('Udostępnij pozycję kontom (Ctrl/⌘ + klik)', udostepnij)),
      e.typ === 'postac' ? null : h('div.rzad', btn('Zapisz', zapisz, '.glowny'), e.id ? btn('Anuluj', () => { wyczysc(glowna); mapa(); }) : null), info);
  };
  const edytorDostepu = (o) => {
    const wybor = h('select', { multiple: true, size: Math.min(4, Math.max(2, konta.length)), style: 'min-width:150px' },
      konta.map((k) => h('option', { value: k.login, selected: (o.odbiorcy || []).includes(k.login) }, k.login)));
    return h('div', wybor, btn('Zapisz dostęp', bezpiecznie(async () => {
      await api('mg_mapa_dostep_zapisz', { id: o.id, odbiorcy: [...wybor.selectedOptions].map((x) => x.value) });
      wyczysc(glowna); await mapa(); glowna.prepend(msg(`Zapisano dostęp do pozycji: ${o.nazwa}.`, 'ok'));
    })));
  };
  const wiersze = obiekty.map((o) => {
    const status = o.typ === 'postac' ? h('div.rzad', h('select', { 'data-stan': o.id },
      ...[['swobodna','Swobodna'],['uwieziona','Uwięziona'],['nieprzytomna','Nieprzytomna']].map(([v,n]) => h('option', { value:v, selected:(o.stan_swobody || 'swobodna') === v }, n))),
      btn('Zapisz', bezpiecznie(async () => { const el = glowna.querySelector(`[data-stan="${o.id}"]`); await api('mg_postac_swoboda', { id:o.id, stan:el.value }); o.stan_swobody=el.value; glowna.prepend(msg(`Zapisano stan swobody: ${o.nazwa}.`, 'ok')); }))) : null;
    return h('tr',
    h('td', h('b', o.nazwa), h('div.slaby', [o.klasa, o.wlasciciel].filter(Boolean).join(' · '))),
    h('td', o.typ),
    h('td', `${o.x ?? '—'} : ${o.y ?? '—'}`),
    h('td', status),
    h('td', edytorDostepu(o)),
    h('td.rzad', o.typ === 'postac' ? null : btn('Edytuj', () => {
      wyczysc(glowna);
      glowna.append(form(o));
    })));
  });
  glowna.append(
    h('div.karta',
      h('h2', 'Mapa galaktyki — pozycje i udostępnienia'),
      h('p.slaby', 'MG widzi wszystkie pozycje zapisane w SQL. Gracze widzą własną postać i obiekty udostępnione ich kontu.'),
      btn('Otwórz mapę GM', () => window.open('mapa.html', '_blank', 'noopener')),
      btn('Dodaj jednostkę / obiekt', () => { wyczysc(glowna); glowna.append(form()); })),
    h('div.karta.przewijana',
      h('h2', `Obiekty z pozycją (${obiekty.filter((o) => o.x !== null && o.y !== null).length})`),
      h('table',
        h('tr', h('th', 'Obiekt'), h('th', 'Typ'), h('th', 'Współrzędne'), h('th', 'Swoboda'), h('th', 'Odbiorcy'), h('th', '')),
        ...wiersze)));
}

async function bitwyRadar() {
  let dane = await api('mg_bitwy');
  const nazwa = h('input', { placeholder: 'np. Starcie nad Havis III', maxlength: 160 });
  const planeta = h('select', dane.planety.map((p) => h('option', { value:p.id }, p.nazwa)));
  const opis = h('textarea', { placeholder: 'Notatka MG (opcjonalnie)' });
  const odswiez = async () => { dane = await api('mg_bitwy'); wyczysc(glowna); await bitwyRadar(); };
  const karty = dane.bitwy.map((b) => {
    let sklad = b.uczestnicy.map((u) => ({ obiekt_id:Number(u.obiekt_id), strona:u.strona, kolor:u.kolor }));
    const lista = h('div.siatka');
    const rysujSklad = () => {
      wyczysc(lista);
      for (const [i,u] of sklad.entries()) {
        const obiekt = h('select', dane.obiekty.map((o) => h('option', { value:o.id, selected:Number(o.id)===u.obiekt_id }, `${o.nazwa} · ${o.typ}`)));
        const strona = h('input', { value:u.strona, placeholder:'Strona / frakcja' });
        const kolor = h('input', { type:'color', value:/^#[0-9a-f]{6}$/i.test(u.kolor) ? u.kolor : '#ff6b55' });
        const dodaj = () => { u.obiekt_id=Number(obiekt.value); u.strona=strona.value; u.kolor=kolor.value; };
        obiekt.onchange = dodaj; strona.oninput = dodaj; kolor.oninput = dodaj;
        lista.append(h('div.rzad', obiekt, strona, kolor, btn('Usuń', () => { dodaj(); sklad.splice(i,1); rysujSklad(); }, '.zly')));
      }
    };
    rysujSklad();
    return h('article.karta', h('h3', b.nazwa), h('p.slaby', `${b.planeta} · rozpoczęcie ${b.rozpoczecie_utc}`),
      btn('Dodaj uczestnika', () => { sklad.push({ obiekt_id:Number(dane.obiekty[0]?.id || 0), strona:'', kolor:'#ff6b55' }); rysujSklad(); }),
      lista, h('div.rzad',
        btn('Zapisz uczestników', bezpiecznie(async () => { lista.querySelectorAll('.rzad').forEach((r,i)=>{sklad[i].strona=r.querySelectorAll('input')[0].value;}); await api('mg_bitwa_uczestnicy_zapisz', { bitwa_id:b.id, uczestnicy:sklad }); await odswiez(); }), '.glowny'),
        btn('Zakończ bitwę', bezpiecznie(async () => { if (!confirm(`Zakończyć bitwę „${b.nazwa}”?`)) return; await api('mg_bitwa_zakoncz', { bitwa_id:b.id }); await odswiez(); }), '.zly')));
  });
  glowna.append(h('div.karta', h('h2','Radar planetarny i bitwy'),
    h('p.slaby','Bitwa jest widoczna jako radar dla wszystkich swobodnych postaci na przypisanej planecie. Dodaj uczestników z ich stronami; mapa pokazuje ich bieżące pozycje z SQL.'),
    h('div.siatka', pole('Nazwa bitwy', nazwa), pole('Planeta', planeta), pole('Opis', opis)),
    btn('Rozpocznij bitwę', bezpiecznie(async () => { await api('mg_bitwa_zapisz',{ nazwa:nazwa.value, planeta_id:Number(planeta.value), opis:opis.value }); await odswiez(); }), '.glowny')),
    ...(karty.length ? karty : [h('div.karta', h('p.slaby','Brak aktywnych bitew.'))]));
  glowna.append(await bazaSygnatur());
}

// Imperialna baza sygnatur: poszukiwane jednostki. Radar graczy pokazuje je na czerwono (z prawdziwym transponderem
// od razu, z fałszywym — dopiero po analizie sygnatury silnika i osłon).
async function bazaSygnatur() {
  let d;
  try { d = await api('mg_radar_baza'); } catch (e) { return h('div.karta', h('h2', 'Baza sygnatur'), msg(e.message)); }
  const box = h('div.karta', h('h2', 'Baza sygnatur (listy gończe)'),
    h('p.slaby', 'Poszukiwane jednostki świecą na radarze graczy na czerwono. Fałszywy transponder je ukrywa, dopóki duży okręt nie przeprowadzi analizy sygnatury (6 h).'));
  const odswiez = async () => { box.replaceWith(await bazaSygnatur()); };
  const statek = h('select', d.statki.map((s) => h('option', { value: s.id }, `${s.nazwa}${s.klasa ? ` · ${s.klasa}` : ''}${s.transponder_nazwa ? ` (transponder: ${s.transponder_nazwa})` : ''}`)));
  const nagroda = h('input', { type: 'number', min: 0, step: 1000, value: 10000 });
  const opis = h('input', { maxlength: 500, placeholder: 'np. przemyt broni dla Rebelii, ucieczka z Kessel' });
  box.append(
    d.baza.length ? h('table.tabela', h('thead', h('tr', h('th', 'Jednostka'), h('th', 'Nagroda'), h('th', 'Opis'), h('th', ''))),
      h('tbody', d.baza.map((b) => h('tr', h('td', `${b.nazwa || `#${b.obiekt_id}`}${b.klasa ? ` · ${b.klasa}` : ''}`), h('td', `${Number(b.nagroda).toLocaleString('pl-PL')} kr`), h('td.slaby', b.opis || '—'),
        h('td', btn('Usuń', bezpiecznie(async () => { await api('mg_radar_baza_zapisz', { obiekt_id: b.obiekt_id, usun: 1 }); await odswiez(); }), '.zly'))))))
      : h('p.slaby', 'Baza jest pusta.'),
    h('div.siatka', pole('Jednostka', statek), pole('Nagroda (kr)', nagroda), pole('Opis', opis)),
    btn('Dodaj / zmień wpis', bezpiecznie(async () => { await api('mg_radar_baza_zapisz', { obiekt_id: Number(statek.value), nagroda: Number(nagroda.value), opis: opis.value }); await odswiez(); }), '.glowny'));
  return box;
}

// ---------- konta ----------

async function konta(edytowany = null) {
  const { uzytkownicy } = await api('mg_uzytkownicy');
  let lokacjeStartu = [];
  try { lokacjeStartu = (await api('mg_karty')).lokacje || []; } catch { /* bez listy miejsc */ }
  // Detektywi (śledztwa droida): null = moduł niedostępny (brak migracji 082) — wtedy bez przycisku.
  let detektywi = null;
  try { detektywi = new Map((await api('mg_detektywi')).detektywi.map((d) => [d.konto_login.toLowerCase(), d])); } catch { /* bez modułu śledztw */ }
  // Wnioski detektywów o nakaz (śledztwa, migracja 086): MG wydaje albo odrzuca.
  let nakazy = [];
  if (detektywi) try { nakazy = (await api('mg_sledztwo_nakazy')).nakazy.filter((n) => n.stan === 'wniosek'); } catch { /* bez migracji 086 */ }
  // Rozwiązane sprawy (migracja 094): ocena, prawda, uzasadnienie i tropy gracza z oznaczeniem prawdziwości.
  let rozwiazane = [];
  if (detektywi) try { rozwiazane = (await api('mg_sledztwa')).sledztwa.filter((x) => x.stan === 'rozwiazane').slice(0, 12); } catch { /* bez modułu */ }
  const podgladSprawy = h('div');
  const pokazSprawe = (id) => bezpiecznie(async () => {
    const p = await api('mg_sledztwo_podglad', undefined, { id });
    const r = p.rozwiazanie || {};
    const w = r.wynik || {};
    wyczysc(podgladSprawy).append(h('div', { style: 'margin-top:10px;padding:8px;border:1px solid var(--linia)' },
      h('b', `Sprawa #${id}: ${w.ocena ?? '?'}/100`), h('p', w.prawda || ''),
      h('ul', (w.szczegoly || []).map((x) => h('li', x))),
      r.uzasadnienie ? h('p', h('i', `Uzasadnienie gracza (${r.kiedy || ''}, ${r.kiedy_lokalnie || ''}): `), r.uzasadnienie) : null,
      h('div.slaby', `Tropy gracza (${(p.tropy || []).length}):`),
      h('ul', (p.tropy || []).map((x) => h('li', `${Number(x.prawdziwy) ? '✓' : '✗'} [${x.rodzaj}${x.oznaczenie ? `, ${x.oznaczenie}` : ''}] ${x.tresc}`)))));
  });
  const decyzjaNakazu = (n, wydany) => bezpiecznie(async () => {
    const decyzja = window.prompt(`${wydany ? 'Wydać' : 'Odrzucić'} nakaz: ${n.budynek} (sprawa #${n.sledztwo_id}, ${n.konto_login})?\nKomentarz biura (opcjonalnie):`, '');
    if (decyzja === null) return;
    await api('mg_sledztwo_nakaz_decyzja', { id: n.id, wydany, decyzja });
    wyczysc(glowna); await konta();
  });
  const e = edytowany || {};
  const nowe = !e.id;
  // Nowy gracz: domyślnie zaproszenie (gracz sam ustawia hasło kodem jednorazowym); hasło od MG — opcjonalnie.
  const zaproszenie = h('input', { type: 'checkbox', checked: nowe, style: 'width:auto' });
  const start = h('select', h('option', { value: '' }, '— ustawię później (Stan postaci) —'),
    lokacjeStartu.map((l) => h('option', { value: l.klucz }, `${l.planeta} · ${l.nazwa}`)));
  const f = {
    login: h('input', { value: e.login || '', autocomplete: 'off' }),
    klucz: h('input', { type: 'password', autocomplete: 'new-password', placeholder: e.id ? 'zostaw puste = bez zmian' : 'wymagane bez zaproszenia' }),
    postac: h('input', { value: e.postac || '' }),
    frakcja: h('select', h('option', { value: '', selected: !!e.id && !e.frakcja }, '— bez frakcji —'), FRAKCJE.map((x, i) => h('option', { selected: e.id ? e.frakcja === x : i === 0 }, x))),
    oddzial: h('input', { value: e.oddzial || '' }),
    ranga: h('input', { value: e.ranga || '' }),
    poziom: h('input', { type: 'number', min: 1, max: 9, value: e.poziom || 1 }),
    rola: h('select', h('option', { value: 'gracz', selected: e.rola !== 'mg' }, 'gracz'), h('option', { value: 'mg', selected: e.rola === 'mg' }, 'MG')),
    // Poziom łącza (api/limity.php): standardowe — limit zapytań i wolniejsze odświeżanie; premium — pełna prędkość.
    premium: h('select', h('option', { value: '0', selected: !e.premium }, 'standardowe'), h('option', { value: '1', selected: !!e.premium }, 'premium (pełna prędkość)')),
  };
  const zapisz = bezpiecznie(async () => {
    const dane = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
    const zZaproszeniem = nowe && zaproszenie.checked && dane.rola === 'gracz';
    const r = await api('mg_uzytkownik_zapisz', { ...dane, klucz: zZaproszeniem ? '' : dane.klucz, zaproszenie: zZaproszeniem, id: e.id || '', poziom: Number(dane.poziom) });
    // Szablon startowy: miejsce startu od razu w karcie postaci.
    if (nowe && start.value && r.id) await api('mg_pozycja_ustaw', { lokacja: start.value, uids: [r.id], planeta: '', wspolrzedne: '', miejsce: '', budynek: '' });
    wyczysc(glowna);
    await konta();
    glowna.prepend(r.kod ? kartaZaproszenia(dane.login, r.kod, r.wazne_do)
      : msg('Zapisano konto. Hasło przekaż graczowi osobno — w panelu nie da się go już odczytać.', 'ok'));
  });
  const GOTOWOSC = { aktywne: 'aktywne', zaproszenie: 'czeka na aktywację', wygaslo: 'zaproszenie wygasło' };
  // Skąd jest postać gracza (api/kreator.php): nowi tworzą ją sami, resztę prowadzi MG.
  const POSTAC = { brak: 'bez karty, kreator otwarty', otwarta: 'karta oddana do kreatora', kreator: 'postać z kreatora', mg: 'karta od MG' };
  const gotowosc = (x) => {
    const g = x.gotowosc;
    if (!g) return h('td.slaby', '—');
    const kroki = [[g.konto === 'aktywne', `konto ${GOTOWOSC[g.konto]}${g.zaproszenie_do && g.konto === 'zaproszenie' ? ` (do ${dataKrotka(new Date(g.zaproszenie_do * 1000))})` : ''}`],
      ...(g.samo ? [[!!x.frakcja, x.frakcja ? 'konto założone samemu' : 'konto założone samemu, bez frakcji']] : []),
      [g.pozycja, g.pozycja ? 'pozycja ustawiona' : 'brak pozycji'],
      ...(g.postac ? [[g.postac === 'kreator' || g.postac === 'mg', POSTAC[g.postac] + (g.awatar ? ' z awatarem' : '')]] : []),
      [g.przewodnik !== 'nie', { ukonczony: 'przewodnik przejrzany', pominiety: 'przewodnik pominięty', nie: 'przewodnik nieotwarty' }[g.przewodnik]]];
    const gotowy = kroki[0][0] && kroki[1][0];
    return h('td', h('b', { style: `color:${gotowy ? 'var(--ok, #6fe07a)' : 'var(--niepewny, #f2b84b)'}` }, gotowy ? 'Gotowy do gry' : 'Przygotowanie w toku'),
      h('div.slaby', kroki.map(([ok, t]) => `${ok ? '✓' : '○'} ${t}`).join(' · ')));
  };

  // Reset postaci: MG ustawia pulę PD i stopień, a gracz sam rozdaje punkty i wybiera awatar (api/kreator.php → mg_kreator_otworz).
  async function resetPostaci(x) {
    const { eote } = await api('mg_eote', undefined, { uid: x.id });
    const k = eote ? normalizujKarte(eote) : null;
    let pd = Number(k?.pd?.zdobyte || 0);
    try { const r = k && rachunekPD(k); if (r) pd = Math.max(pd, r.wydane - r.start - r.dodatkowe); } catch { /* uszkodzona karta: zostaje zapisana liczba */ }
    const ile = h('input', { type: 'number', min: 0, max: 5000, value: String(pd) });
    const stopien = h('select', h('option', { value: '' }, 'poza Flotą'),
      KARIERY.kadet.poziomy.map((p, i) => h('option', { value: String(i), selected: k?.kariera === 'kadet' && karieraPostaci(k).poziom === i }, p.nazwa)));
    const czysc = h('input', { type: 'checkbox', checked: true, style: 'width:auto' });
    const okno = h('div.karta.reset-postaci', h('h2', `Reset postaci: ${x.postac} (${x.login})`),
      h('p.slaby', 'Gracz dostanie kreator: rozda punkty od nowa i wybierze wygląd. Imię, broń, sprzęt, kredyty i historia zostaną. Do zatwierdzenia działa dotychczasowa karta.'),
      h('div.siatka', pole('PD zdobyte w grze (startowe dolicza gatunek)', ile), pole('Stopień we Flocie', stopien), h('label', h('span', czysc, ' Zacznij od nierozdanych punktów'))),
      h('div.rzad', btn('Oddaj do kreatora', bezpiecznie(async () => {
        await api('mg_kreator_otworz', { id: x.id, otwarty: true, pd: Math.trunc(Number(ile.value) || 0), stopien: stopien.value === '' ? null : Number(stopien.value), czysc: czysc.checked });
        wyczysc(glowna); await konta();
        glowna.prepend(msg(`${x.postac} może teraz ułożyć postać w aplikacji „Kreator postaci”.`, 'ok'));
      }), '.glowny'), btn('Anuluj', () => okno.remove())));
    glowna.querySelector('.reset-postaci')?.remove();
    glowna.prepend(okno); okno.scrollIntoView({ block: 'nearest' }); ile.focus();
  }

  glowna.append(
    h('div.karta', h('h2', e.id ? `Edycja: ${e.login}` : 'Nowe konto gracza'),
      nowe ? h('p.slaby', 'Dodaj gracza: login, postać i frakcja wystarczą. Z zaproszeniem dostaniesz jednorazowy kod — gracz wpisze go przy pierwszym wejściu, sam ustawi hasło i stworzy postać w kreatorze. Jeśli chcesz przygotować postać sam, zapisz mu kartę w Generatorze postaci, zanim wejdzie.') : null,
      h('div.siatka', pole('Login', f.login), pole('Postać', f.postac), pole('Frakcja', f.frakcja),
        pole('Oddział', f.oddzial), pole('Ranga', f.ranga), pole('Poziom uprawnień (1–9)', f.poziom), pole('Rola', f.rola), pole('Łącze holonetu', f.premium),
        nowe ? pole('Miejsce startowe (szablon)', start) : null,
        nowe ? h('label', h('span', zaproszenie, ' Zaproszenie (gracz sam ustawi hasło)')) : null,
        pole(nowe ? 'Hasło (tylko bez zaproszenia)' : 'Nowe hasło', f.klucz)),
      h('div.rzad', btn('Zapisz', zapisz, '.glowny'), e.id ? btn('Anuluj', () => { wyczysc(glowna); konta(); }) : null)),
    ...(nakazy.length ? [h('div.karta', h('h2', `Wnioski o nakaz (${nakazy.length})`),
      h('table', h('tr', h('th', 'Detektyw'), h('th', 'Sprawa'), h('th', 'Budynek'), h('th', 'Uzasadnienie'), h('th', '')),
        nakazy.map((n) => h('tr', h('td', n.konto_login), h('td', `#${n.sledztwo_id} ${n.tytul || ''}`), h('td', n.budynek),
          h('td', n.uzasadnienie),
          h('td.rzad', btn('Wydaj', decyzjaNakazu(n, true), '.glowny'), btn('Odrzuć', decyzjaNakazu(n, false), '.zly'))))))] : []),
    ...(rozwiazane.length ? [h('div.karta', h('h2', `Rozwiązane sprawy (${rozwiazane.length})`),
      h('table', h('tr', h('th', 'Detektyw'), h('th', 'Sprawa'), h('th', 'Ocena'), h('th', '')),
        rozwiazane.map((x) => h('tr', h('td', x.konto_login), h('td', `#${x.id} ${x.tytul || ''}`), h('td', x.ocena !== null ? `${x.ocena}/100` : '—'),
          h('td', btn('Podgląd', pokazSprawe(x.id)))))),
      podgladSprawy)] : []),
    h('div.karta.przewijana', h('h2', `Konta (${uzytkownicy.length})`),
      h('table', h('tr', h('th', 'Login'), h('th', 'Postać'), h('th', 'Frakcja'), h('th', 'Oddział / ranga'), h('th', 'Poziom'), h('th', 'Gotowość'), h('th', '')),
        uzytkownicy.map((x) => h('tr',
          h('td', x.login, x.rola === 'mg' ? h('span.slaby', ' (MG)') : null, x.premium ? h('span.slaby', ' · premium') : null,
            detektywi?.has(x.login.toLowerCase()) ? h('span.slaby', ' · detektyw') : null),
          h('td', x.postac), h('td', x.frakcja), h('td', [x.oddzial, x.ranga].filter(Boolean).join(' / ')), h('td', x.poziom),
          gotowosc(x),
          h('td.rzad',
            btn('Edytuj', () => { wyczysc(glowna); konta(x); }),
            x.rola !== 'mg' ? btn(x.gotowosc?.konto === 'aktywne' ? 'Nowy kod (reset hasła)' : 'Nowy kod', bezpiecznie(async () => {
              if (x.gotowosc?.konto === 'aktywne' && !confirm(`Wydać nowy kod dla ${x.login}? Obecne hasło gracza przestanie działać.`)) return;
              const r = await api('mg_zaproszenie_nowe', { id: x.id });
              wyczysc(glowna); await konta();
              glowna.prepend(kartaZaproszenia(x.login, r.kod, r.wazne_do));
            })) : null,
            x.rola !== 'mg' ? btn('Postać i awatar', () => { biezaca = 'generator'; for (const p of menu.children) p.classList.toggle('on', p.textContent === 'Generator postaci'); wyczysc(glowna); bezpiecznie(() => panelGeneratora(glowna, { uid: x.id }))(); }) : null,
            x.gotowosc?.postac ? btn('Reset postaci', bezpiecznie(() => resetPostaci(x))) : null,
            x.gotowosc?.postac === 'otwarta' ? btn('Zamknij kreator', bezpiecznie(async () => {
              await api('mg_kreator_otworz', { id: x.id, otwarty: false });
              wyczysc(glowna); await konta();
            })) : null,
            x.gotowosc?.stroje ? h('details', h('summary', `Stroje premium (${x.gotowosc.stroje.filter((s) => s.ma).length})`),
              x.gotowosc.stroje.map((s) => h('label', { style: 'display:block' }, h('input', {
                type: 'checkbox', checked: s.ma, style: 'width:auto',
                onchange: bezpiecznie(async (z) => {
                  const pole = z.target;
                  try { await api('mg_stroj_ustaw', { id: x.id, stroj: s.kod, ma: pole.checked }); } catch (blad) { pole.checked = !pole.checked; throw blad; }
                  const d = pole.closest('details'); d.firstChild.textContent = `Stroje premium (${d.querySelectorAll('input:checked').length})`;
                }),
              }), ` ${s.nazwa}`))) : null,
            detektywi ? (() => {
              const d = detektywi.get(x.login.toLowerCase());
              return btn(d ? 'Odbierz detektywa' : 'Nadaj detektywa', bezpiecznie(async () => {
                if (d && !confirm(`Odebrać ${x.login} rolę detektywa?`)) return;
                await api('mg_detektyw_ustaw', { login: x.login, detektyw: !d });
                wyczysc(glowna); await konta();
              }));
            })() : null,
            btn('Usuń', bezpiecznie(async () => {
              if (!confirm(`Usunąć konto ${x.login}?`)) return;
              await api('mg_uzytkownik_usun', { id: x.id });
              wyczysc(glowna); await konta();
            }), '.zly')))))),
  );
}

// Kod zaproszenia pokazany raz (nie da się go potem odczytać): co przekazać graczowi.
function kartaZaproszenia(login, kod, wazneDo) {
  return h('div.karta', { style: 'border-color:var(--ok, #6fe07a)' },
    h('h2', `Zaproszenie dla: ${login}`),
    h('p', 'Przekaż graczowi: adres datapada, identyfikator ', h('b', login), ' i kod zaproszenia:'),
    h('div', { style: 'font-size:28px;letter-spacing:0.2em;margin:8px 0' }, kod),
    h('p.slaby', `Kod jest jednorazowy, ważny do ${dataKrotka(new Date(wazneDo * 1000), { rok: true })}. Na ekranie logowania gracz wybiera „Mam kod zaproszenia” i ustawia własne hasło. `
      + 'Kodu nie da się później odczytać — w razie zgubienia wydaj nowy na liście kont.'));
}

// ---------- bank ----------

const kr = (n) => `${Number(n).toLocaleString('pl-PL')} kr`;
const TYPY_OPERACJI = { przelew: 'przelew', wplata: 'wpływ', wyplata: 'wydatek', dochod: 'stały dochód', korekta: 'operacja MG' };

// Najbliższy termin wypłaty stałego dochodu (dzień miesiąca po ostatniej wypłacie).
function nastepnaWyplata(d) {
  const [r, m] = d.ostatnio.split('-').map(Number);
  const t = new Date(r, m, d.dzien); // miesiąc m (0-based) = miesiąc po „ostatnio”
  return dataKrotka(t, { rok: true });
}

async function bank(edytowany = null) {
  const { konta, dochody, transakcje, ksiega = false, inne_swiaty: inneSwiaty = [] } = await api('mg_bank');
  const nazwaSwiata = swiat().nazwa || 'bieżący świat';
  const nazwa = Object.fromEntries(konta.map((k) => [k.uid, k.postac]));
  const wyborPostaci = (wybrana) => h('select', konta.map((k) => h('option', { value: k.uid, selected: k.uid === wybrana }, `${k.postac} (${k.frakcja})`)));
  const odswiez = async (komunikat) => { wyczysc(glowna); await bank(); if (komunikat) glowna.prepend(msg(komunikat, 'ok')); };

  // Operacja jednorazowa
  const op = { uid: wyborPostaci(), kwota: h('input', { type: 'number', step: 1, placeholder: 'np. 500 albo -200' }), zrodlo: h('input', { placeholder: 'np. Nagroda Huttów' }), tytul: h('input'), powod: h('input', { maxlength: 500, placeholder: 'widzi tylko MG (3–500 znaków)' }) };
  const wykonaj = bezpiecznie(async () => {
    const kwota = Math.trunc(Number(op.kwota.value));
    if (!kwota) throw new Error('Podaj kwotę różną od zera (ujemna = obciążenie).');
    await api('mg_bank_korekta', { uid: op.uid.value, kwota, zrodlo: op.zrodlo.value, tytul: op.tytul.value, powod: op.powod.value });
    await odswiez(`Zaksięgowano ${kr(kwota)} dla: ${nazwa[op.uid.value]} (${nazwaSwiata}).`);
  });

  // Stały dochód
  const e = edytowany || {};
  const doch = {
    uid: wyborPostaci(e.uid),
    kwota: h('input', { type: 'number', step: 1, value: e.kwota ?? '' }),
    dzien: h('input', { type: 'number', min: 1, max: 28, value: e.dzien ?? 1 }),
    zrodlo: h('input', { value: e.zrodlo || '', placeholder: 'np. Dowództwo Rebelii' }),
    tytul: h('input', { value: e.tytul || '', placeholder: 'np. Żołd miesięczny' }),
  };
  const zapiszDochod = bezpiecznie(async () => {
    const kwota = Math.trunc(Number(doch.kwota.value));
    if (!kwota) throw new Error('Podaj kwotę różną od zera (ujemna = stała opłata).');
    await api('mg_bank_dochod_zapisz', { id: e.id || '', uid: doch.uid.value, kwota, dzien: Number(doch.dzien.value), zrodlo: doch.zrodlo.value, tytul: doch.tytul.value });
    await odswiez('Zapisano stały dochód.');
  });

  glowna.append(
    h('div.karta.przewijana', h('h2', `Rachunki: ${nazwaSwiata}`),
      h('p.slaby', 'Każdy świat ma osobny bank. Wszystkie operacje z tej zakładki trafiają do świata podanego wyżej. Świat zmienisz na górze panelu.'),
      h('table', h('tr', h('th', 'Postać'), h('th', 'Frakcja'), h('th', 'Rachunek'), h('th', 'Saldo'), ksiega ? h('th', 'Kredyt') : null, ksiega ? h('th', 'Zaległości') : null),
        konta.map((k) => h('tr', h('td', k.postac), h('td', k.frakcja), h('td', k.numer), h('td', kr(k.saldo)),
          ksiega ? h('td', k.kredyt ? kr(k.kredyt) : '—') : null, ksiega ? h('td', k.zalegle ? kr(k.zalegle) : '—') : null)))),
    ...inneSwiaty.map((x) => h('div.karta.przewijana', h('h2', `Inny świat: ${x.nazwa} (tylko podgląd)`),
      x.blad ? msg('Nie udało się odczytać banku tego świata. Szczegóły są w dzienniku błędów.')
        : !x.konta.length ? h('p.slaby', 'Brak rachunków z pieniędzmi albo operacjami.')
          : h('table', h('tr', h('th', 'Właściciel'), h('th', 'Saldo'), h('th', 'Ostatnia operacja')),
            x.konta.map((k) => h('tr', h('td', k.wlasciciel), h('td', kr(k.saldo)),
              h('td', k.ostatnia ? `${dataKrotka(k.ostatnia.czas, { rok: true, godz: true })} · ${k.ostatnia.kwota > 0 ? '+' : ''}${kr(k.ostatnia.kwota)}${k.ostatnia.tytul ? ` · ${k.ostatnia.tytul}` : ''}` : '—')))))),
    h('div.karta', h('h2', 'Operacja jednorazowa'),
      h('p.slaby', 'Wpłata (kwota dodatnia) albo obciążenie (ujemna). Gracz zobaczy „Źródło” jako nadawcę lub odbiorcę.'
        + (ksiega ? ' Obciążenie nie może być większe niż saldo. Powód trafia do dziennika działań MG.' : '')),
      h('div.siatka', pole('Postać', op.uid), pole('Kwota', op.kwota), pole('Źródło', op.zrodlo), pole('Tytuł', op.tytul), ksiega ? pole('Powód', op.powod) : null),
      btn(`Zaksięguj (${nazwaSwiata})`, wykonaj, '.glowny')),
    h('div.karta', h('h2', e.id ? 'Edycja stałego dochodu' : 'Nowy stały dochód'),
      h('p.slaby', 'Wypłacany co miesiąc w podanym dniu (1–28). Kwota ujemna działa jak stała opłata. Nowy dochód wypłaca się pierwszy raz w najbliższym takim dniu. Jeśli nikt nie wchodził do banku, zaległe wypłaty dopiszą się przy pierwszym wejściu.'),
      h('div.siatka', pole('Postać', doch.uid), pole('Kwota miesięczna', doch.kwota), pole('Dzień miesiąca', doch.dzien), pole('Źródło (nadawca)', doch.zrodlo), pole('Tytuł', doch.tytul)),
      h('div.rzad', btn('Zapisz', zapiszDochod, '.glowny'), e.id ? btn('Anuluj', () => { wyczysc(glowna); bank(); }) : null)),
    h('div.karta.przewijana', h('h2', `Stałe dochody (${dochody.length})`),
      h('table', h('tr', h('th', 'Postać'), h('th', 'Kwota'), h('th', 'Dzień'), h('th', 'Źródło / tytuł'), h('th', 'Następna wypłata'), h('th', '')),
        dochody.map((d) => h('tr',
          h('td', nazwa[d.uid] || '(usunięta postać)'), h('td', kr(d.kwota)), h('td', d.dzien),
          h('td', d.zrodlo || '—', h('div.slaby', d.tytul || '')), h('td', nastepnaWyplata(d)),
          h('td.rzad',
            btn('Edytuj', () => { wyczysc(glowna); bank(d); }),
            btn('Usuń', bezpiecznie(async () => {
              if (!confirm('Usunąć stały dochód?')) return;
              await api('mg_bank_dochod_usun', { id: d.id });
              await odswiez('Usunięto.');
            }), '.zly')))))),
    h('div.karta.przewijana', h('h2', 'Ostatnie operacje'),
      h('table', h('tr', h('th', 'Czas'), h('th', 'Typ'), h('th', 'Od'), h('th', 'Do'), h('th', 'Kwota'), h('th', 'Tytuł')),
        transakcje.map((t) => h('tr', h('td', dataKrotka(t.czas, { rok: true, godz: true })), h('td', TYPY_OPERACJI[t.typ] || t.typ),
          h('td', t.od_nazwa), h('td', t.do_nazwa), h('td', kr(t.kwota)), h('td', t.tytul || ''))))),
  );
}

// ---------- katalog: towary i planety ----------

const WZOR_TOWAROW = [
  { nazwa: 'Zboże', kategoria: 'żywność', masa: 1, jednostka: 't', cena: 20 },
  { nazwa: 'Ogniwa paliwowe', kategoria: 'paliwo', masa: 2, jednostka: 'skrzynia', cena: 60 },
  { nazwa: 'Części hipernapędu', kategoria: 'technika', masa: 5, jednostka: 'kontener', cena: 900 },
];
const WZOR_OFERT = [
  { nazwa: 'Kopalnia Kessa', typ: 'kopalnia', planeta: 'Zephyria', wspolrzedne: 'Z-04 · 12.7 / 88.1', powierzchnia: 2400, pietra: 2, szyby: 6, cena: 5000, pojemnosc: 40, pensja: 15, opis: 'Stare sztolnie, żyła rudy na wyczerpaniu.' },
  { nazwa: 'Hangar 7', typ: 'hangar', planeta: 'Zephyria', wspolrzedne: 'Z-01 · 3.2 / 4.9', powierzchnia: 900, pietra: 1, szyby: 0, cena: 800, pojemnosc: 5, pensja: 10 },
];
const WZOR_LOKACJI = [
  { nazwa: 'Port kosmiczny Zephyria', planeta: 'Zephyria', typ: 'port', x: 0, y: 0, publiczna: true },
  { nazwa: 'Hangar 3', planeta: 'Zephyria', typ: 'hangar', x: 1.2, y: -0.8, publiczna: true, jakosc: 4, paliwo: 40, cena_paliwa: 15 },
  { nazwa: 'Hotel Pod Bantą', planeta: 'Zephyria', typ: 'hotel', x: 4.5, y: 2.1, publiczna: true },
  { nazwa: 'Bankomat przy targu', planeta: 'Zephyria', typ: 'bankomat', x: 4.2, y: 2.6, publiczna: true },
  { nazwa: 'Sklep Watta', planeta: 'Zephyria', typ: 'sklep', x: 3.9, y: 2.9, publiczna: true, oferta: [{ nazwa: 'Medpak', cena: 120 }, { nazwa: 'Racje żywnościowe (tydzień)', cena: 40 }] },
  { nazwa: 'Kantyna „Trzy Księżyce”', planeta: 'Zephyria', typ: 'kantyna', x: 6.3, y: 1.0, publiczna: true },
  { nazwa: 'Melina Huttów', planeta: 'Zephyria', typ: 'sklep', x: 22.5, y: -14, publiczna: false, oferta: [{ nazwa: 'Blaster bez numerów', cena: 900 }] },
];
const WZOR_PLANET = [
  { nazwa: 'Zephyria', sektor: 'Zewnętrzne Rubieże', typ: 'oceaniczna', wspolrzedne: 'Z-12 · 044.10 / 017.32', urbanizacja: 'wysoka', taksowka: 4, specyfika: { 'żywność': 0.7, technika: 1.3 } },
  { nazwa: 'Tatooine', sektor: 'Arkanis', typ: 'pustynna', kontrola: 'Kontrola Lotów Mos Eisley', wspolrzedne: 'R-16 · 112.07 / -33.90', urbanizacja: 'niska', specyfika: { 'żywność': 1.6, paliwo: 0.8 } },
];

async function katalog() {
  const { katalog: k, gieldy: listaGield, firmy: listaFirm } = await api('mg_katalog');
  const towary = h('textarea', { style: 'min-height:260px' }, JSON.stringify(k.towary, null, 2));
  // Specyfika planet: klucze t:<id>/k:<kategoria> zamieniamy na nazwy, żeby dało się je czytać.
  const nazwaTowaru = Object.fromEntries(k.towary.map((t) => [t.id, t.nazwa]));
  const planetyCzytelne = k.planety.map((p) => ({
    ...p,
    specyfika: Object.fromEntries(Object.entries(p.specyfika || {}).map(([kl, v]) => [kl.startsWith('t:') ? (nazwaTowaru[kl.slice(2)] || kl) : kl.slice(2), v])),
  }));
  const planety = h('textarea', { style: 'min-height:200px' }, JSON.stringify(planetyCzytelne, null, 2));
  const pl = Object.fromEntries(k.planety.map((p) => [p.id, p.nazwa]));
  const oferty = h('textarea', { style: 'min-height:200px' }, JSON.stringify(k.oferty.map((o) => ({ ...o, planeta: pl[o.planeta] || '' })), null, 2));
  const lokacje = h('textarea', { style: 'min-height:260px' }, JSON.stringify((k.lokacje || []).map((l) => ({ ...l, planeta: pl[l.planeta] || '' })), null, 2));
  const info = h('div');
  const spolki = (k.spolki || []).map((s) => ({ ...s }));
  const npc = (k.npc || []).map((n) => ({ ...n }));
  const listaSpolek = h('div');
  const rysujSpolki = () => {
    wyczysc(listaSpolek).append(...spolki.map((s, i) => {
      const symbol = h('input', { value: s.symbol || '', maxlength: 6, placeholder: 'np. CEC', style: 'width:90px' });
      const nazwa = h('input', { value: s.nazwa || '', placeholder: 'Nazwa spółki' });
      const branza = h('input', { value: s.branza || '', placeholder: 'Branża', style: 'width:140px' });
      const status = h('select', [h('option', { value: 'notowana', selected: s.status !== 'poza_gielda' }, 'Firma notowana na giełdzie'),
        h('option', { value: 'poza_gielda', selected: s.status === 'poza_gielda' }, 'Firma poza giełdą')]);
      const gielda = h('select', listaGield.map((g) => h('option', { value: g.id, selected: g.id === s.gielda }, g.nazwa)));
      const cena = h('input', { type: 'number', min: 1, step: 'any', value: s.cena || 100, title: 'Cena bazowa akcji', style: 'width:110px' });
      const pochodzenie = h('input', { value: s.pochodzenie || '', placeholder: 'Planeta pochodzenia', style: 'width:160px' });
      const profil = h('select', Object.entries(PROFILE_BIZNES).map(([key, label]) => h('option', { value: key, selected: key === (s.profil || 'produkcja') }, label)));
      const skala = h('select', [h('option', { value: 'mala', selected: s.skala === 'mala' }, 'Mała'),
        h('option', { value: 'srednia', selected: s.skala === 'srednia' }, 'Średnia'), h('option', { value: 'duza', selected: s.skala === 'duza' }, 'Duża')]);
      const menedzer = npc.find((n) => n.spolka_symbol === s.symbol);
      const imieMenedzera = h('input', { value: menedzer?.imie || s.menedzer || '', placeholder: 'NPC — menedżer' });
      const funkcjaMenedzera = h('input', { value: menedzer?.funkcja || s.funkcja_menedzera || 'Dyrektor zarządzający', placeholder: 'Funkcja', style: 'width:180px' });
      const wiersz = h('div.panel', { style: 'padding:10px; margin:8px 0' },
        h('div.rzad', { style: 'gap:8px; flex-wrap:wrap' }, symbol, nazwa, branza, status, gielda, cena, pochodzenie),
        h('div.rzad', { style: 'gap:8px; margin-top:8px; flex-wrap:wrap' }, profil, skala, imieMenedzera, funkcjaMenedzera));
      wiersz._dane = () => ({ symbol: symbol.value, nazwa: nazwa.value, branza: branza.value, status: status.value,
        gielda: gielda.value, cena: Number(cena.value), pochodzenie: pochodzenie.value, profil: profil.value, skala: skala.value,
        firma_id: s.firma_id || '', menedzer_id: menedzer?.id || s.menedzer_id || '', menedzer: imieMenedzera.value, funkcja_menedzera: funkcjaMenedzera.value });
      wiersz._npc = () => ({ id: menedzer?.id || s.menedzer_id || '', spolka_symbol: symbol.value, imie: imieMenedzera.value, funkcja: funkcjaMenedzera.value });
      return wiersz;
    }));
  };
  rysujSpolki();
  glowna.append(h('div.karta',
    h('h2', 'Katalog gry'),
    h('p.slaby', 'Wspólna lista dla całej gry: towary używają firmy i giełda, spółki pokazują ich status notowania, a planety używają planowanie kursów i mapa. '
      + 'Pole „id” nadaje serwer — nie zmieniaj go, bo odwołują się do niego magazyny i kursy. Nowe pozycje dopisuj bez „id”. '
      + 'Towar: nazwa, kategoria, masa (t na jednostkę), jednostka, cena (bazowa, kr). '
      + 'Planeta: nazwa, sektor, typ (pustynna, lodowa, oceaniczna, lesna, wulkaniczna, gazowa, miasto, bagienna, skalista — widok z powierzchni i chmury przy starcie), wspolrzedne (do skoku), kontrola (nazwa kontroli lotów, np. „Imperialna Kontrola Lotów”; brak = planeta bez kontroli), specyfika — mnożniki ceny dla towarów albo kategorii, np. {"surowce": 0.6, "Zboże": 1.5} '
      + '(0.6 = tanio, bo się tam produkuje; 1.5 = drogo, bo jest popyt). Kursy wahają się codziennie o ±8%, kupno/sprzedaż różnią się o 10%. '
      + 'Mapa galaktyki: planety łączą się z mapą po nazwie. Planetę, której mapa nie zna, dodaje pole mapa: {"x": 8340, "y": -2990, "kwadrat": "Q-12"} '
      + '(y rośnie na północ; region opcjonalny, domyślnie region najbliższej planety). Pole widoczna_dla: ["ISB-5023", ...] — loginy, które widzą tę planetę na mapie; '
      + 'pozostali gracze w ogóle się o niej nie dowiedzą (MG widzi zawsze).'),
    info,
    h('label', 'Towary', towary), h('br'),
    h('h3', 'Spółki'),
    h('p.slaby', 'Lista obejmuje spółki notowane i prywatne. Profil, skalę kapitału i NPC-menadżera ustawiasz tutaj. Dla notowanych giełda prowadzi akcje; firmy poza giełdą nie są dostępne do handlu. Symbol można zostawić pusty — system nada go automatycznie.'),
    listaSpolek,
    btn('Dodaj spółkę', () => { spolki.push({ symbol: '', nazwa: '', branza: '', status: 'poza_gielda', gielda: listaGield[0]?.id || '', cena: 100, pochodzenie: '' }); rysujSpolki(); }),
    h('br'),
    h('div.karta', h('h3', `Firmy w systemie (${listaFirm?.length ?? 0})`),
      h('p.slaby', 'Spółki giełdowe i prywatne mają własne profile działalności, personel NPC i rachunki bankowe.'),
      btn('Otwórz rejestr firm', () => { wyczysc(glowna); firmy(true); }, '.glowny')),
    h('label', 'Planety', planety), h('br'),
    h('label', 'Lokacje — miejsca na planetach, do których postacie mogą się przemieszczać: nazwa, planeta, typ (hangar, platforma, port, hotel, bankomat, sklep, kantyna, biuro, garaz, inne; lądowiska: hangar, platforma, port), '
      + 'x i y (km na mapie planety), publiczna (true = każdy zna; false = tylko postacie z „znane miejsca” w karcie). Hangar: jakosc 1–5 (szybkość obsługi), paliwo (zapas w %; brak = bez ograniczeń), cena_paliwa (kr za 1%). '
      + 'Sklep: oferta [{"nazwa": "...", "cena": 0}]. Budynki firm z x i y są lokacjami automatycznie.', lokacje), h('br'),
    h('p.slaby', 'Czas świata: gra właściwa 1:1 z rzeczywistym, instancja we własnym tempie; zegar i pojedyncze procesy — zakładka Czas. Planety: urbanizacja brak / niska / wysoka (taksówki), taksowka = kr za km.'),
    h('label', 'Rynek nieruchomości — oferty budynków do kupienia przez firmy (nazwa, typ, planeta po nazwie, wspolrzedne, powierzchnia w m², pietra nad ziemią, szyby = poziomy pod ziemią, cena, pojemnosc, pensja na pracownika, opis). Kupiona oferta znika.', oferty), h('br'),
    h('div.rzad',
      btn('Zapisz katalog', async () => {
        try {
          await api('mg_katalog_zapisz', { towary: JSON.parse(towary.value), spolki: [...listaSpolek.children].map((x) => x._dane()),
            npc: [...listaSpolek.children].map((x) => x._npc()).filter((n) => n.imie.trim()),
            planety: JSON.parse(planety.value), oferty: JSON.parse(oferty.value), lokacje: JSON.parse(lokacje.value) });
          wyczysc(glowna); await katalog();
          glowna.prepend(msg('Zapisano katalog.', 'ok'));
        } catch (e) {
          wyczysc(info).append(msg(e instanceof SyntaxError ? 'Błąd w JSON: ' + e.message : e.message));
        }
      }, '.glowny'),
      btn('Wstaw przykład', () => {
        if (towary.value.trim() === '[]') towary.value = JSON.stringify(WZOR_TOWAROW, null, 2);
        if (planety.value.trim() === '[]') planety.value = JSON.stringify(WZOR_PLANET, null, 2);
        if (oferty.value.trim() === '[]') oferty.value = JSON.stringify(WZOR_OFERT, null, 2);
        if (lokacje.value.trim() === '[]') lokacje.value = JSON.stringify(WZOR_LOKACJI, null, 2);
      }))));
}

// ---------- stan faktyczny: scena w tle datapadów ----------

const SCENY = {
  kosmos: 'Przestrzeń (gwiazdy)',
  wejscie: 'Wejście w nadświetlną → tunel',
  nadswietlna: 'Lot w nadświetlnej (tunel)',
  wyjscie: 'Wyjście z nadświetlnej → planeta',
  orbita: 'Orbita planety',
  powierzchnia: 'Na powierzchni (widok z okna / hangaru)',
  start: 'Start z planety (5 min chmur → orbita)',
};
const WNETRZA = { '': 'na zewnątrz', biuro: 'okno biura', hotel: 'okno hotelu', kantyna: 'okno kantyny', hangar: 'wrota hangaru', port: 'port kosmiczny' };
const PLANETY = {
  pustynna: 'pustynna', lodowa: 'lodowa', oceaniczna: 'oceaniczna', lesna: 'leśna', wulkaniczna: 'wulkaniczna',
  gazowa: 'gazowy olbrzym', miasto: 'miasto-planeta', bagienna: 'bagienna', skalista: 'skalista',
};
const ODLEGLOSCI = { blisko: 'blisko (planeta wypełnia dół ekranu)', srednio: 'średnio', daleko: 'daleko (mała kula)' };

async function stanPostaci() {
  const { postacie } = await api('mg_sceny');
  const { postacie: karty, npc = [], budynki, lokacje, planety: planetyMg = [], floty: flotyMg = [] } = await api('mg_karty');
  const pozycje = Object.fromEntries(karty.map((k) => [k.uid, k.karta.pozycja]));
  let planetyKatalogu = [];
  try { planetyKatalogu = (await api('mg_katalog')).katalog.planety.map((p) => p.nazwa); } catch { /* katalog pusty */ }
  const wybrane = new Set(JSON.parse(sessionStorage.getItem('mg.sceny.wybrane') || '[]'));
  const zapamietaj = () => sessionStorage.setItem('mg.sceny.wybrane', JSON.stringify([...wybrane]));

  const wybor = (opcje, dom) => h('select', Object.entries(opcje).map(([k, n]) => h('option', { value: k, selected: k === dom }, n)));
  const f = {
    scena: wybor(SCENY, 'nadswietlna'),
    planeta: wybor(PLANETY, 'oceaniczna'),
    odleglosc: wybor(ODLEGLOSCI, 'srednio'),
    miejsce: h('input', { list: 'mg-planety', placeholder: 'np. Kashyyyk' }),
    opis: h('input', { placeholder: 'np. Kurs: Kashyyyk · ETA 2 h' }),
    wnetrze: wybor(WNETRZA, ''),
  };
  const info = h('div');
  const ustaw = async (nadpisz = {}) => {
    try {
      const dane = { ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])), ...nadpisz, uids: [...wybrane] };
      const { ile } = await api('mg_scena_ustaw', dane);
      wyczysc(glowna);
      await stanPostaci();
      glowna.prepend(msg(`Ustawiono „${SCENY[dane.scena]}” dla ${ile} postaci. Tablety odświeżą się w ciągu kilku sekund.`, 'ok'));
    } catch (e) {
      wyczysc(info).append(msg(e.message));
    }
  };
  const opis = (sc) => [SCENY[sc.scena], ['wyjscie', 'orbita'].includes(sc.scena) ? `${PLANETY[sc.planeta]}, ${sc.odleglosc}` : '', sc.miejsce, sc.opis].filter(Boolean).join(' · ');
  const nazwaBudynku = Object.fromEntries(budynki.map((b) => [b.klucz, `${b.nazwa} (${b.firma})`]));
  const nazwaLokacji = Object.fromEntries(lokacje.map((l) => [l.klucz, l.nazwa]));
  const opisPozycji = (p) => (p ? [nazwaLokacji[p.lokacja], p.wspolrzedne, p.miejsce !== nazwaLokacji[p.lokacja] ? p.miejsce : '', nazwaBudynku[p.budynek]].filter(Boolean).join(' · ') : '');

  // Pozycja (karta postaci) etapami: obszar → planeta / flota / okręt → lokacja albo statek → pomieszczenie.
  // Każdy wybór zawęża następną listę; zmiana wyższego poziomu czyści niższe. Przed zapisem pełna ścieżka.
  const hier = pozycjaHierarchia({ planety: planetyMg, floty: flotyMg, lokacje, budynki });
  const wyborNpc = h('select', { multiple:true, size:Math.min(6,Math.max(2,npc.length)), style:'min-width:260px;min-height:100px' },
    npc.map((n) => h('option', { value:n.id }, `${n.nazwa}${n.rola ? ` · ${n.rola}` : ''}`)));
  const ustawPozycje = async () => {
    try {
      const dane = hier.dane();
      if (!dane) throw new Error('Wybierz co najmniej obszar i miejsce główne (planetę, flotę albo okręt).');
      await api('mg_pozycja_ustaw', { ...dane, uids: [...wybrane], npc_ids:[...wyborNpc.selectedOptions].map((x)=>Number(x.value)) });
      wyczysc(glowna);
      await stanPostaci();
      glowna.prepend(msg('Ustawiono pozycję.', 'ok'));
    } catch (e) {
      wyczysc(info).append(msg(e.message));
    }
  };

  // Statki w locie (start, orbita, skok): zakończenie skoku przy celu.
  const { statki: wLocie } = await api('mg_statki_w_locie');
  const sekcjaLotow = wLocie.length ? h('div.karta',
    h('h2', `Statki w locie (${wLocie.length})`),
    h('p.slaby', 'Start i skok uruchamiają gracze z Nawigacji (skok: współrzędne planety z katalogu). „Zakończ skok” wyprowadza statek z nadprzestrzeni przy celu. '
      + 'Lądują gracze: autopilot na znane lądowisko, ręcznie po współrzędnych (x / y lokacji typu hangar, platforma, port) albo po przydziale od kontroli lotów, którą tu odgrywasz.'),
    wLocie.map((s) => {
      const tresc = h('input', { placeholder: 'odpowiedź kontroli lotów' });
      const przydzial = h('select', h('option', { value: '' }, '— bez przydziału —'), s.ladowiska.map((l) => h('option', { value: l.klucz, selected: s.watek?.przydzial === l.klucz }, `${l.nazwa} (${l.typ}, ${l.x} / ${l.y})`)));
      return h('div', { style: 'border-top:1px solid var(--linia);padding:12px 0' },
        h('div.rzad',
          h('div', { style: 'flex:1' }, h('b', s.nazwa), h('span.slaby', `  ${s.firma} · przy: ${s.przy}${s.cel ? ' · SKOK DO: ' + s.cel + (s.eta ? ' · wyjście ' + czasGry(s.eta) + ' (zmiana: zakładka Czas)' : ' · bez wyliczonego czasu') : ''} · na pokładzie: ${s.zaloga.join(', ') || '—'}`)),
          s.cel ? btn('Zakończ skok', bezpiecznie(async () => {
            await api('mg_skok_koniec', { statek: s.klucz });
            wyczysc(glowna); await stanPostaci();
            glowna.prepend(msg('Statek wyszedł z nadprzestrzeni przy celu.', 'ok'));
          }), '.glowny') : null),
        !s.cel ? h('div', { style: 'margin-top:8px' },
          h('div.slaby', s.kontrola ? `Kontrola lotów: ${s.kontrola}${s.watek?.czeka ? ' · CZEKAJĄ NA ODPOWIEDŹ' : ''}` : 'Planeta bez kontroli lotów — gracze lądują sami (lista znanych lądowisk albo współrzędne).'),
          (s.watek?.wiadomosci || []).slice(-6).map((x) => h('div', { style: 'margin:4px 0' }, h('span.slaby', `${new Date(x.czas).toLocaleTimeString('pl-PL')} ${x.autor}: `), x.tresc)),
          s.kontrola ? h('div.rzad', { style: 'margin-top:6px' }, h('div', { style: 'flex:2;min-width:220px' }, tresc), h('div', { style: 'flex:1;min-width:180px' }, przydzial),
            btn('Odpowiedz jako kontrola', bezpiecznie(async () => {
              await api('mg_lacznosc_odpowiedz', { statek: s.klucz, tresc: tresc.value, przydzial: przydzial.value });
              wyczysc(glowna); await stanPostaci();
              glowna.prepend(msg('Nadano odpowiedź kontroli lotów.', 'ok'));
            }), '.glowny')) : null) : null);
    })) : null;
  // Morale załóg okrętów (inspekcje oficerów): grupa → 0–100.
  let morale = [];
  try { morale = (await api('mg_morale')).morale || []; } catch { /* bez danych */ }
  const kartaMorale = morale.length ? h('div.karta', h('h2', 'Morale załóg'),
    h('p.slaby', 'Zmienia się po inspekcjach oficerów: udana rozmowa podnosi morale grupy, nieudana obniża (start: 60).'),
    h('table', h('tr', h('th', 'Okręt'), h('th', 'Grupa'), h('th', 'Morale')),
      morale.map((m) => h('tr', h('td', m.okret), h('td', m.grupa),
        h('td', h('b', { style: `color:${m.morale >= 60 ? 'var(--akcent)' : m.morale >= 35 ? 'inherit' : 'var(--zly)'}` }, String(m.morale))))))) : null;
  // natywne append zamieniłoby null na tekst „null”
  glowna.append(...[sekcjaLotow, kartaMorale].filter(Boolean),
    h('datalist#mg-planety', planetyKatalogu.map((n) => h('option', { value: n }))),
    h('div.karta',
      h('h2', 'Kto?'),
      h('p.slaby', 'Zaznacz postacie, które są w tym samym miejscu (np. na pokładzie jednego statku). Zaznaczenie zostaje do zamknięcia karty.'),
      h('table', h('tr', h('th', ''), h('th', 'Postać'), h('th', 'Frakcja'), h('th', 'Teraz widzi'), h('th', 'Pozycja')),
        postacie.map((p) => {
          const cb = h('input', { type: 'checkbox', checked: wybrane.has(p.uid), style: 'width:auto' });
          cb.addEventListener('change', () => { cb.checked ? wybrane.add(p.uid) : wybrane.delete(p.uid); zapamietaj(); });
          return h('tr', h('td', cb), h('td', p.postac), h('td', p.frakcja), h('td.slaby', opis(p.scena)), h('td.slaby', opisPozycji(pozycje[p.uid])));
        })),
      h('div.rzad', { style: 'margin-top:8px' },
        btn('Zaznacz wszystkich', () => { postacie.forEach((p) => wybrane.add(p.uid)); zapamietaj(); wyczysc(glowna); stanPostaci(); }),
        btn('Odznacz', () => { wybrane.clear(); zapamietaj(); wyczysc(glowna); stanPostaci(); }))),
    h('div.karta',
      h('h2', 'Szybko'),
      h('div.rzad',
        btn('🌌 Przestrzeń', () => ustaw({ scena: 'kosmos' })),
        btn('⚡ Skok w nadświetlną', () => ustaw({ scena: 'wejscie' }), '.glowny'),
        btn('〰 Nadświetlna', () => ustaw({ scena: 'nadswietlna' })),
        btn('🪐 Wyjście przy planecie (ustawienia niżej)', () => ustaw({ scena: 'wyjscie' }), '.glowny'),
        btn('Orbita', () => ustaw({ scena: 'orbita' })))),
    h('div.karta',
      h('h2', 'Dokładnie'),
      info,
      h('div.siatka', pole('Scena', f.scena), pole('Typ planety', f.planeta), pole('Odległość od planety', f.odleglosc), pole('Miejsce', f.miejsce), pole('Opis na pulpicie', f.opis), pole('Widok z (dla „na powierzchni”)', f.wnetrze)),
      h('p.slaby', 'Postać stojąca w lokacji na planecie sama widzi krajobraz tej planety (typ planety z katalogu). Scena ustawiona tutaj wygrywa, dopóki postać nie przemieści się dalej.'),
      h('p.slaby', 'Typ planety i odległość działają przy wyjściu z nadświetlnej i na orbicie. „Miejsce” wpływa też na rysunek powierzchni (ta sama nazwa = ta sama planeta). '
        + 'Animacje skoku i wyjścia grają na tabletach, które są włączone w chwili zmiany; tablet włączony później od razu pokazuje stan końcowy.'),
      btn('Ustaw dla zaznaczonych', () => ustaw(), '.glowny')),
    h('div.karta',
      h('h2', 'Pozycja (karta postaci)'),
      h('p.slaby', 'Wpisz nazwę w wyszukiwarce i kliknij wynik albo wybieraj po kolei: obszar, potem planeta, flota albo okręt, potem miejsce. Flota bez wskazanego statku = okręt flagowy (możesz wybrać inny). '
        + 'Pozycja może kończyć się na dowolnym poziomie. Współrzędne i opis to opcjonalne szczegóły dla miejsc spoza katalogu. Możesz zaznaczyć też NPC z listy poniżej.'),
      hier.el,
      pole('Ustaw tę samą pozycję także NPC (Ctrl/⌘ + klik)', wyborNpc),
      btn('Ustaw pozycję dla zaznaczonych', ustawPozycje, '.glowny')),
  );
}

// ---------- pozycja: wybór hierarchiczny ----------

const REGIONY_MG = ['Głębokie Jądro', 'Światy Jądra', 'Kolonie', 'Wewnętrzne Rubieże', 'Obszar Ekspansji',
  'Środkowe Rubieże', 'Zewnętrzne Rubieże', 'Przestrzeń Huttów', 'Nieznane Regiony', 'Dzika Przestrzeń'];
const PRZESTRZEN = '#przestrzen';
const alfabetycznie = (a, b) => String(a).localeCompare(String(b), 'pl', { numeric: true, sensitivity: 'base' });
const poNazwie = (a, b) => alfabetycznie(a.nazwa, b.nazwa);
// Do szukania: małe litery bez znaków diakrytycznych („zlomowisko” znajdzie „Złomowisko”).
const doSzukania = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');

function pozycjaHierarchia({ planety, floty, lokacje, budynki }) {
  // Wszystkie listy wyboru są alfabetyczne (okręty bez przedrostka „Pokład: ”).
  const nazwaOkretu = (l) => l.nazwa.replace(/^Pokład: /, '');
  planety = [...planety].sort(poNazwie);
  floty = [...floty].sort(poNazwie);
  budynki = [...budynki].sort(poNazwie);
  lokacje = [...lokacje].sort((a, b) => alfabetycznie(nazwaOkretu(a), nazwaOkretu(b)));
  const obszarPlanety = (p) => (p.sektor ? `Sektor: ${p.sektor}` : p.region != null ? `Region: ${REGIONY_MG[p.region] || p.region}` : p.region_nazwa ? `Region: ${p.region_nazwa}` : 'Bez obszaru');
  const obszarNazwy = new Map(planety.map((p) => [p.nazwa, obszarPlanety(p)]));
  const obszarMiejsca = (nazwaPlanety) => (!nazwaPlanety || ['przestrzeń', '?'].includes(nazwaPlanety) ? PRZESTRZEN : obszarNazwy.get(nazwaPlanety) || 'Bez obszaru');
  const okrety = lokacje.filter((l) => l.klucz.startsWith('okret:'));
  const miejscaPlanet = lokacje.filter((l) => !l.klucz.startsWith('okret:') && !l.klucz.startsWith('flota:'));
  // Obszary: sektory, potem regiony; „przestrzeń” — floty i okręty poza układami.
  const obszary = [...new Set([...planety.map(obszarPlanety), ...okrety.map((l) => obszarMiejsca(l.planeta))])].filter((o) => o !== PRZESTRZEN)
    .sort((a, b) => (a.startsWith('Sektor') === b.startsWith('Sektor') ? alfabetycznie(a, b) : a.startsWith('Sektor') ? -1 : 1));
  const opcja = (v, t) => h('option', { value: v }, t);
  const s = {
    obszar: h('select', opcja('', '— wybierz obszar —'), opcja(PRZESTRZEN, 'Przestrzeń (poza układami)'), obszary.map((o) => opcja(o, o))),
    rodzaj: h('select', opcja('planeta', 'Planeta / księżyc'), opcja('flota', 'Flota'), opcja('okret', 'Statek / okręt')),
    szukaj: h('input', { type: 'search', placeholder: 'planeta, lokacja, flota albo okręt…', autocomplete: 'off' }),
    obiekt: h('select'),
    konkret: h('select'),
    pomieszczenie: h('select'),
    wspolrzedne: h('input', { placeholder: 'np. K-17 · 34.12 / -77.80' }),
    miejsce: h('input', { placeholder: 'np. pokój 14, hotel Pod Bantą' }),
    budynek: h('select', opcja('', '— żaden —'), budynki.map((b) => opcja(b.klucz, `${b.nazwa} (${b.firma})`))),
  };
  const sciezka = h('div', { style: 'margin:8px 0;color:var(--akcent, #4de2c9)' });
  const etykiety = { obiekt: h('span'), konkret: h('span') };
  const poleKonkret = pole(etykiety.konkret, s.konkret);
  const polePom = pole('Pomieszczenie (plan wnętrza okrętu)', s.pomieszczenie);
  const wypelnij = (el, lista, pusta) => { wyczysc(el).append(...(pusta ? [opcja('', pusta)] : []), ...lista); };
  const tekst = (el) => el.selectedOptions[0]?.textContent || '';
  let wnetrzeOkretu = 0;

  function obiekty() {
    const ob = s.obszar.value, r = s.rodzaj.value;
    etykiety.obiekt.textContent = { planeta: 'Planeta / księżyc', flota: 'Flota', okret: 'Statek / okręt' }[r];
    if (!ob) return wypelnij(s.obiekt, [], '— najpierw obszar —');
    if (r === 'planeta') {
      const lista = ob === PRZESTRZEN ? [] : planety.filter((p) => obszarPlanety(p) === ob);
      return wypelnij(s.obiekt, lista.map((p) => opcja(p.nazwa, p.nazwa)), lista.length ? '— wybierz planetę —' : '— brak planet w tym obszarze —');
    }
    if (r === 'flota') {
      const lista = floty.filter((f) => f.okrety.some((o) => obszarMiejsca(o.planeta) === ob));
      return wypelnij(s.obiekt, lista.map((f) => opcja(String(f.id), `${f.nazwa} (${f.okrety.length})`)), lista.length ? '— wybierz flotę —' : '— brak flot w tym obszarze —');
    }
    const lista = okrety.filter((l) => obszarMiejsca(l.planeta) === ob);
    return wypelnij(s.obiekt, lista.map((l) => opcja(l.klucz, `${nazwaOkretu(l)}${l.planeta && l.planeta !== 'przestrzeń' ? ` · ${l.planeta}` : ''}`)),
      lista.length ? '— wybierz okręt —' : '— brak okrętów w tym obszarze —');
  }
  function konkrety() {
    const r = s.rodzaj.value, v = s.obiekt.value;
    poleKonkret.hidden = !v || r === 'okret';
    if (r === 'planeta') {
      etykiety.konkret.textContent = 'Lokacja / budynek';
      wypelnij(s.konkret, miejscaPlanet.filter((l) => l.planeta === v).map((l) => opcja(l.klucz, `${l.nazwa} (${l.typ})`)), '— bez lokacji (powierzchnia, orbita, ogólnie) —');
    } else if (r === 'flota') {
      etykiety.konkret.textContent = 'Statek we flocie';
      const f = floty.find((x) => String(x.id) === v);
      const flagowy = f?.okrety[0];
      wypelnij(s.konkret, [...(f?.okrety || [])].sort(poNazwie).map((o) => opcja(String(o.id), `${o === flagowy ? '★ flagowy: ' : ''}${o.nazwa}${o.klasa ? ` · ${o.klasa}` : ''}`)));
      if (flagowy) s.konkret.value = String(flagowy.id); // domyślnie flagowy, choć lista jest alfabetyczna
    }
  }
  async function pomieszczenia() {
    const id = okretWybrany();
    polePom.hidden = !id;
    if (id === wnetrzeOkretu) return;
    wnetrzeOkretu = id;
    wypelnij(s.pomieszczenie, [], id ? 'wczytywanie…' : '');
    if (!id) return;
    try {
      const { pomieszczenia: lista } = await api('mg_wnetrze', undefined, { okret: id });
      if (id !== wnetrzeOkretu) return;
      const grupy = new Map();
      for (const x of lista) { if (!grupy.has(x.grupa)) grupy.set(x.grupa, []); grupy.get(x.grupa).push(x); }
      wypelnij(s.pomieszczenie, [...grupy].sort((a, b) => alfabetycznie(a[0] || 'Okręt', b[0] || 'Okręt')).map(([g, l]) => h('optgroup', { label: g || 'Okręt' }, l.sort(poNazwie).map((x) => opcja(String(x.id), x.nazwa)))),
        lista.length ? '— bez przypisania do pomieszczenia —' : '— okręt bez planu wnętrza —');
    } catch { wypelnij(s.pomieszczenie, [], '— bez przypisania do pomieszczenia —'); }
    podsumuj();
  }
  const okretWybrany = () => (s.rodzaj.value === 'okret' && s.obiekt.value ? Number(s.obiekt.value.slice(6))
    : s.rodzaj.value === 'flota' && s.konkret.value ? Number(s.konkret.value) : 0);
  function podsumuj() {
    const czesci = [s.obszar.value === PRZESTRZEN ? 'Przestrzeń' : s.obszar.value];
    if (s.obiekt.value) czesci.push(`${{ planeta: '', flota: 'flota ', okret: 'okręt ' }[s.rodzaj.value]}${tekst(s.obiekt).replace(/ \(\d+\)$/, '')}`);
    if (!poleKonkret.hidden && s.konkret.value) czesci.push(tekst(s.konkret).replace(/^★ flagowy: /, 'statek '));
    if (!polePom.hidden && s.pomieszczenie.value) czesci.push(tekst(s.pomieszczenie));
    if (s.miejsce.value.trim()) czesci.push(`„${s.miejsce.value.trim()}”`);
    sciezka.textContent = s.obszar.value ? `Pozycja: ${czesci.filter(Boolean).join(' → ')}` : 'Pozycja: — wybierz obszar —';
  }
  // Wyszukiwarka na górze: przeszukuje wszystko naraz, kliknięcie wyniku ustawia listy poniżej.
  const ustaw = (obszar, rodzaj, obiekt, konkret = '') => {
    s.obszar.value = obszar; s.rodzaj.value = rodzaj; obiekty();
    s.obiekt.value = obiekt; konkrety();
    if (konkret) s.konkret.value = konkret;
    pomieszczenia(); podsumuj();
    s.szukaj.value = ''; szukaj();
  };
  const indeks = [
    ...planety.map((p) => ({ nazwa: p.nazwa, opis: `planeta · ${obszarPlanety(p)}`, wybierz: () => ustaw(obszarPlanety(p), 'planeta', p.nazwa) })),
    ...miejscaPlanet.filter((l) => obszarNazwy.has(l.planeta)).map((l) => ({ nazwa: l.nazwa, opis: `${l.typ} · ${l.planeta}`, wybierz: () => ustaw(obszarNazwy.get(l.planeta), 'planeta', l.planeta, l.klucz) })),
    ...floty.filter((f) => f.okrety.length).map((f) => ({ nazwa: f.nazwa, opis: `flota · okręty: ${f.okrety.length}`, wybierz: () => ustaw(obszarMiejsca(f.okrety[0].planeta), 'flota', String(f.id)) })),
    ...okrety.map((l) => ({ nazwa: nazwaOkretu(l), opis: `okręt · ${l.planeta || 'przestrzeń'}`, wybierz: () => ustaw(obszarMiejsca(l.planeta), 'okret', l.klucz) })),
  ].sort(poNazwie).map((x) => ({ ...x, klucz: doSzukania(x.nazwa) }));
  const wyniki = h('div', { style: 'display:grid;gap:4px;max-height:320px;overflow-y:auto;margin:6px 0 12px' });
  let znalezione = [];
  function szukaj() {
    const q = doSzukania(s.szukaj.value.trim());
    znalezione = q ? indeks.filter((x) => x.klucz.includes(q)) : [];
    wyczysc(wyniki).append(...znalezione.slice(0, 100).map((x) => h('button.btn', { type: 'button', style: 'text-align:left', onclick: x.wybierz }, x.nazwa, h('span.slaby', ` · ${x.opis}`))));
    if (q && !znalezione.length) wyniki.append(h('span.slaby', 'Nic nie znaleziono.'));
    if (znalezione.length > 100) wyniki.append(h('span.slaby', `Pokazano 100 z ${znalezione.length}. Wpisz więcej liter.`));
  }
  s.szukaj.addEventListener('input', szukaj);
  // Enter: dokładna nazwa, a bez niej pierwszy wynik.
  s.szukaj.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !znalezione.length) return;
    e.preventDefault();
    const q = doSzukania(s.szukaj.value.trim());
    (znalezione.find((x) => x.klucz === q) || znalezione[0]).wybierz();
  });
  s.obszar.addEventListener('change', () => { obiekty(); konkrety(); pomieszczenia(); podsumuj(); });
  s.rodzaj.addEventListener('change', () => { obiekty(); konkrety(); pomieszczenia(); podsumuj(); });
  s.obiekt.addEventListener('change', () => { konkrety(); pomieszczenia(); podsumuj(); });
  s.konkret.addEventListener('change', () => { pomieszczenia(); podsumuj(); });
  for (const el of [s.pomieszczenie, s.miejsce]) el.addEventListener('input', podsumuj);
  s.pomieszczenie.addEventListener('change', podsumuj);
  obiekty(); konkrety(); pomieszczenia(); podsumuj();

  return {
    el: h('div',
      pole('Szukaj miejsca', s.szukaj), wyniki,
      h('div.siatka', pole('1. Obszar (sektor / region)', s.obszar), pole('2. Miejsce główne', s.rodzaj), pole(etykiety.obiekt, s.obiekt), poleKonkret, polePom),
      h('details', h('summary.slaby', 'Szczegóły (opcjonalnie): współrzędne, opis miejsca, budynek firmy'),
        h('div.siatka', pole('Współrzędne', s.wspolrzedne), pole('Miejsce (opis)', s.miejsce), pole('Budynek firmy (gdy bez lokacji)', s.budynek))),
      sciezka),
    // Dane do mg_pozycja_ustaw albo null (za mało wybrane).
    dane() {
      const r = s.rodzaj.value, v = s.obiekt.value;
      if (!s.obszar.value || !v) return null;
      const wsp = { wspolrzedne: s.wspolrzedne.value, miejsce: s.miejsce.value, budynek: s.budynek.value };
      if (r === 'planeta') return { ...wsp, lokacja: s.konkret.value, planeta: s.konkret.value ? '' : v };
      const okret = okretWybrany();
      return { ...wsp, budynek: '', planeta: '', lokacja: `okret:${okret}`, pomieszczenie: Number(s.pomieszczenie.value) || 0 };
    },
  };
}

// ---------- karty postaci ----------

// Format edytora: jedna linia = „nazwa = wartość”.
const naLinie = (obj, fmt = (v) => v) => Object.entries(obj || {}).map(([k, v]) => `${k} = ${fmt(v)}`).join('\n');
const zLinii = (tekst, fmt = (v) => v) => Object.fromEntries(tekst.split('\n').map((l) => l.split('=')).filter((p) => p.length > 1 && p[0].trim()).map(([k, ...v]) => [k.trim(), fmt(v.join('=').trim())]));
const listaNaLinie = (l) => (l || []).map((x) => (x.opis ? `${x.nazwa} = ${x.opis}` : x.nazwa)).join('\n');

async function kartyPostaci(wybrany = null) {
  const { postacie } = await api('mg_karty');
  if (!postacie.length) return glowna.append(h('div.karta', h('p.slaby', 'Brak postaci graczy.')));
  const p = postacie.find((x) => x.uid === wybrany) || postacie[0];
  const k = p.karta;
  const wybor = h('select', postacie.map((x) => h('option', { value: x.uid, selected: x.uid === p.uid }, x.postac)));
  wybor.addEventListener('change', () => { wyczysc(glowna); kartyPostaci(wybor.value); });
  const pole2 = (wartosc, wys = 120, ph = '') => h('textarea', { style: `min-height:${wys}px`, placeholder: ph }, wartosc);
  const f = {
    atrybuty: pole2(naLinie(k.statystyki.atrybuty), 140, 'Siła = 3\nZręczność = 2\nIntelekt = 4'),
    umiejetnosci: pole2(naLinie(k.statystyki.umiejetnosci), 140, 'Pilotaż = 2\nBlaster = 1\nNegocjacje = 3'),
    liczniki: pole2(naLinie(k.statystyki.liczniki, (v) => `${v[0]}/${v[1]}`), 80, 'Rany = 3/12\nStres = 2/10'),
    reputacja: pole2(naLinie(k.reputacja), 100, 'Imperium = -40\nHuttowie = 25\nGildia Przemytników = 60'),
    dokumenty: pole2(listaNaLinie(k.dokumenty), 90, 'Licencja pilota kl. B = ważna do GST17\nTożsamość: Mara Senn = fałszywa, dobra jakość'),
    kontakty: pole2(listaNaLinie(k.kontakty), 90, 'Dex Molo = mechanik w dokach Mos Eisley, winien przysługę'),
    ekwipunek: pole2(listaNaLinie(k.ekwipunek), 90, 'Blaster DL-44 = zmodyfikowany\nKomlink szyfrowany'),
    gotowka: h('input', { type: 'number', min: 0, value: k.gotowka || 0 }),
    znane: pole2((k.znane || []).join('\n'), 80, 'Melina Huttów\nTajny bankomat w dokach'),
    pojazdy: pole2(JSON.stringify(k.pojazdy || [], null, 2), 90, '[{"nazwa": "Spider Kiry", "typ": "spider", "predkosc": 220, "lokacja": "Hotel Pod Bantą"}]'),
    stan: h('select', Object.entries({ czysty: 'czysty', notowany: 'notowany', poszukiwany: 'POSZUKIWANY (list gończy)' }).map(([a, b]) => h('option', { value: a, selected: k.status.stan === a }, b))),
    zlecajacy: h('input', { value: k.status.zlecajacy || '', placeholder: 'np. Imperium, Jabba' }),
    nagroda: h('input', { type: 'number', min: 0, value: k.status.nagroda || 0 }),
    opis: h('input', { value: k.status.opis || '', placeholder: 'np. żywy, za kradzież frachtowca' }),
  };
  const info = h('div');
  const zapisz = async () => {
    try {
      await api('mg_karta_zapisz', {
        uid: p.uid,
        statystyki: {
          atrybuty: zLinii(f.atrybuty.value, Number),
          umiejetnosci: zLinii(f.umiejetnosci.value, Number),
          liczniki: zLinii(f.liczniki.value, (v) => v.split('/').map(Number)),
        },
        reputacja: zLinii(f.reputacja.value, Number),
        status: { stan: f.stan.value, zlecajacy: f.zlecajacy.value, nagroda: Number(f.nagroda.value), opis: f.opis.value },
        dokumenty: f.dokumenty.value, kontakty: f.kontakty.value, ekwipunek: f.ekwipunek.value,
        gotowka: Number(f.gotowka.value), znane: f.znane.value, pojazdy: JSON.parse(f.pojazdy.value || '[]'),
      });
      wyczysc(glowna); await kartyPostaci(p.uid);
      glowna.prepend(msg(`Zapisano kartę: ${p.postac}.`, 'ok'));
    } catch (e) {
      wyczysc(info).append(msg(e instanceof SyntaxError ? 'Błąd w JSON pojazdów: ' + e.message : e.message));
    }
  };
  glowna.append(
    h('div.karta',
      h('div.rzad', h('h2', { style: 'flex:1;margin:0' }, 'Karta postaci'), wybor),
      h('p.slaby', 'Każde pole: jedna linia = „nazwa = wartość”. Statystyki są otwarte — wpisz cechy i umiejętności waszego systemu. '
        + 'Gracz widzi wszystko na swojej karcie (poza notatnikiem, który pisze sam). Pozycję ustawiasz w zakładce Stan postaci.'),
      info,
      h('div.siatka', pole('Cechy (liczby)', f.atrybuty), pole('Umiejętności (liczby)', f.umiejetnosci), pole('Liczniki (obecne/max)', f.liczniki)),
      h('div.siatka', pole('Reputacja (−100…100)', f.reputacja), pole('Dokumenty i licencje', f.dokumenty), pole('Kontakty', f.kontakty), pole('Ekwipunek', f.ekwipunek)),
      h('div.siatka', pole('Gotówka (kr)', f.gotowka), pole('Znane miejsca (niepubliczne lokacje, po jednej w linii)', f.znane), pole('Pojazdy prywatne (JSON: nazwa, typ, predkosc, lokacja)', f.pojazdy)),
      h('h2', { style: 'margin-top:12px' }, 'Status w rejestrach'),
      h('div.siatka', pole('Status', f.stan), pole('Zlecający', f.zlecajacy), pole('Nagroda (kr)', f.nagroda), pole('Uwagi', f.opis)),
      btn('Zapisz kartę', zapisz, '.glowny')),
    k.notatki ? h('div.karta', h('h2', 'Notatnik gracza (podgląd)'), h('div', { style: 'white-space:pre-wrap' }, k.notatki)) : null,
  );
}

// ---------- kanały szyfrowane (czarny rynek informacji) ----------

async function kanaly(edytowany = null) {
  const { kanaly: lista } = await api('mg_kanaly');
  const e = edytowany || {};
  const nazwa = h('input', { value: e.nazwa || '', placeholder: 'np. Szept Rubieży' });
  const klucz = h('input', { value: e.klucz || '', placeholder: 'np. KRK-77-WRAITH' });
  const odswiez = async (t) => { wyczysc(glowna); await kanaly(); if (t) glowna.prepend(msg(t, 'ok')); };
  glowna.append(
    h('div.karta',
      h('h2', e.id ? `Edycja kanału: ${e.nazwa}` : 'Nowy kanał'),
      h('p.slaby', 'Gracz instaluje kanał w Ustawieniach → Wtyczki zewnętrzne, wpisując klucz instalacyjny. Kanał pojawia się w Holonecie. '
        + 'Wiadomości pisz szyfrem słownym. Odszyfrowują je pliki deszyfrujące — dokumenty Dekodera ze słownikiem (zakładka Dokumenty). '
        + 'Różne pliki mogą znać różne hasła.'),
      h('div.siatka', pole('Nazwa kanału', nazwa), pole('Klucz instalacyjny', klucz)),
      h('div.rzad',
        btn('Zapisz', bezpiecznie(async () => { await api('mg_kanal_zapisz', { id: e.id || '', nazwa: nazwa.value, klucz: klucz.value }); await odswiez('Zapisano kanał.'); }), '.glowny'),
        e.id ? btn('Anuluj', () => { wyczysc(glowna); kanaly(); }) : null)),
    ...lista.map((k) => {
      const tresc = h('textarea', { style: 'min-height:80px;font-family:inherit', placeholder: 'Duży ptak opuścił gniazdo na Rykowie. Populacja ptaków zmalała tam do oczu.' });
      return h('div.karta',
        h('div.rzad', h('h2', { style: 'flex:1;margin:0' }, k.nazwa), h('span.slaby', `klucz: ${k.klucz}`),
          btn('Edytuj', () => { wyczysc(glowna); kanaly(k); }),
          btn('Usuń kanał', bezpiecznie(async () => { if (!confirm(`Usunąć kanał ${k.nazwa}?`)) return; await api('mg_kanal_usun', { id: k.id }); await odswiez('Usunięto kanał.'); }), '.zly')),
        h('p.slaby', 'Zainstalowali: ' + (k.odbiorcy.join(', ') || 'nikt')),
        tresc,
        h('div', { style: 'margin:6px 0 12px' }, btn('Nadaj wiadomość', bezpiecznie(async () => {
          await api('mg_wpis_zapisz', { kanal: k.id, tresc: tresc.value });
          await odswiez('Wiadomość nadana.');
        }), '.glowny')),
        h('table', [...k.wpisy].reverse().map((x) => h('tr',
          h('td.slaby', { style: 'white-space:nowrap' }, dataKrotka(x.data, { rok: true, godz: true })),
          h('td', x.tresc),
          h('td', btn('Usuń', bezpiecznie(async () => { await api('mg_wpis_usun', { kanal: k.id, id: x.id }); await odswiez('Usunięto wiadomość.'); }), '.zly'))))));
    }),
  );
  // Wiadomości planowane: wydarzenia, które same nadadzą coś w kanałach.
  await panelWydarzen(glowna, { tytul: 'Wiadomości z wydarzeń (nadają się same)', rodzaje: ['kanal'] });
}

// ---------- rekrutacja: pula kandydatów ----------

const WZOR_KANDYDATOW = [
  { imie: 'Orrin Vale', funkcja: 'inżynier górniczy', pensja: 200, opis: 'Twierdzi, że prowadził kopalnię na Kessel.', statystyki: { zarzadzanie: 7, logistyka: 5, lojalnosc: 4 } },
  { imie: 'Nyx', kryptonim: 'WRÓBEL', funkcja: 'pilot', pula: 'agencja', opis: 'Własny frachtowiec, długi u Huttów.', statystyki: { pilotaz: 8, konspiracja: 6, lojalnosc: 3 } },
];

async function rekrutacja() {
  const { kandydaci } = await api('mg_kandydaci');
  const { firmy: lista } = await api('mg_firmy');
  const nazwyFirm = Object.fromEntries(lista.map((f) => [f.id, f.nazwa]));
  const pole2 = h('textarea', { style: 'min-height:320px' }, JSON.stringify(kandydaci.map(({ testy, ...k }) => k), null, 2));
  const info = h('div');
  glowna.append(
    h('div.karta',
      h('h2', 'Pula kandydatów do zatrudnienia'),
      h('p.slaby', 'Kandydaci widoczni w zakładce Załoga firm. „pula”: „ogolna” (firmy i komórki) albo „agencja” (agencja handlowa). '
        + 'Ukryte „statystyki” (1–10): ' + Object.entries(STATYSTYKI).map(([k, n]) => `${k} (${n})`).join(', ') + '. '
        + 'Gracze mogą testować kandydata raz w miesiącu (każda firma osobno) i zatrudnić go — wtedy znika z puli. Nie zmieniaj pola „id”.'),
      info, pole2, h('br'),
      h('div.rzad',
        btn('Zapisz pulę', async () => {
          try {
            await api('mg_kandydaci_zapisz', { kandydaci: JSON.parse(pole2.value) });
            wyczysc(glowna); await rekrutacja();
            glowna.prepend(msg('Zapisano pulę kandydatów.', 'ok'));
          } catch (e) {
            wyczysc(info).append(msg(e instanceof SyntaxError ? 'Błąd w JSON: ' + e.message : e.message));
          }
        }, '.glowny'),
        btn('Wstaw przykład', () => { if (pole2.value.trim() === '[]') pole2.value = JSON.stringify(WZOR_KANDYDATOW, null, 2); }))),
    h('div.karta', h('h2', 'Testy przeprowadzone przez graczy'),
      h('table', h('tr', h('th', 'Kandydat'), h('th', 'Firma'), h('th', 'Data'), h('th', 'Wynik testu'), h('th', 'Prawda')),
        kandydaci.flatMap((k) => Object.entries(k.testy || {}).map(([fid, t]) => h('tr',
          h('td', k.imie), h('td', nazwyFirm[fid] || '?'), h('td', dataKrotka(t.data, { rok: true })),
          h('td', Object.entries(t.wyniki).map(([a, b]) => `${a}: ${b}`).join(', ')),
          h('td.slaby', Object.entries(k.statystyki || {}).map(([a, b]) => `${STATYSTYKI[a] || a} ${b}`).join(', '))))))));
}

// ---------- firmy ----------

const PROFILE_FIRM = { transport: 'Transport', wydobycie: 'Wydobycie', produkcja: 'Produkcja i przemysł', finanse: 'Finanse i bankowość', komorka: 'Komórka', agencja: 'Agencja (przykrywka ISB)' };
const PROFILE_BIZNES = { transport: 'Transport', wydobycie: 'Wydobycie', produkcja: 'Produkcja i przemysł', finanse: 'Finanse i bankowość' };
const ROLE_FIRMY = { wlasciciel: 'właściciel', menedzer: 'menedżer', pracownik: 'pracownik' };
const STATYSTYKI = { pilotaz: 'pilotaż', dowodzenie: 'dowodzenie', taktyka: 'taktyka', zarzadzanie: 'zarządzanie', logistyka: 'logistyka', lojalnosc: 'lojalność', konspiracja: 'konspiracja', handel: 'handel' };
const STATUS_KURSU = { szkic: 'szkic', zgloszony: 'CZEKA NA DECYZJĘ', w_realizacji: 'w trasie', wstrzymany: 'wstrzymany', zakonczony: 'zakończony', odrzucony: 'odrzucony' };
const OPERACJE = { zaladunek: 'załaduj z magazynu', rozladunek: 'rozładuj do magazynu', kup: 'kup', sprzedaj: 'sprzedaj' };

// Dane firmy do edytora: identyfikatory planet, towarów, statków i osób zamienione na nazwy.
function daneDoEdycji(d, kat) {
  const pl = Object.fromEntries(kat.planety.map((p) => [p.id, p.nazwa]));
  const tw = Object.fromEntries(kat.towary.map((t) => [t.id, t.nazwa]));
  const st = Object.fromEntries(d.flota.map((s) => [s.id, s.nazwa]));
  const os = Object.fromEntries(d.zaloga.map((z) => [z.id, z.imie]));
  const bu = Object.fromEntries((d.budynki || []).map((b) => [b.id, b.nazwa]));
  const wynik = {
    flota: d.flota.map(({ przygotowanie, ...s }) => ({ ...s, lokalizacja: pl[s.lokalizacja] || '', kapitan: os[s.kapitan] || '', hangar: LOKACJE[s.hangar] || '' })),
    zaloga: d.zaloga.map((z) => ({ ...z, statek: st[z.statek] || '', budynek: bu[z.budynek] || '' })),
    magazyn: d.magazyn.map((m) => ({ planeta: pl[m.planeta] || m.planeta, towar: tw[m.towar] || m.towar, ilosc: m.ilosc })),
  };
  wynik.budynki = (d.budynki || []).map((b) => ({ ...b, planeta: pl[b.planeta] || '', menedzer: os[b.menedzer] || '' }));
  wynik.pojazdy = (d.pojazdy || []).map((p) => ({ ...p, lokacja: LOKACJE[p.lokacja] || '', kierowca: os[p.kierowca] || '' }));
  wynik.zaklady = (d.zaklady || []).map((z) => ({ ...z, planeta: pl[z.planeta] || '', towar: tw[z.towar] || '' }));
  wynik.zaloga = wynik.zaloga.map((z) => ({ ...z, gracz: z.gracz ? (LOGINY[z.gracz] || z.gracz) : '' }));
  return wynik;
}

const LOGINY = {}; // id gracza -> login (uzupełniane przy wczytaniu zakładki Firmy)
const LOKACJE = {}; // klucz lokacji -> nazwa (uzupełniane przy wczytaniu zakładki Firmy)

const WZOR_AGENCJI = {
  flota: [{ nazwa: 'Szara Mewa', klasa: 'frachtowiec YT-2400', ladownosc: 40, stan: 'sprawny', lokalizacja: 'Zephyria', kapitan: 'Tobb' }],
  zaloga: [
    { imie: 'Tobb', kryptonim: 'KRUK', gracz: 'tobb', funkcja: 'przemytnik', statystyki: { pilotaz: 6, konspiracja: 4, lojalnosc: 3 } },
    { imie: 'Lessa', kryptonim: 'SOWA', funkcja: 'informatorka', statystyki: { konspiracja: 8, lojalnosc: 6 } },
  ],
  magazyn: [],
  budynki: [],
};

const WZOR_KOMORKI = {
  flota: [{ nazwa: 'Cień Zephyrii', klasa: 'korweta CR70', ladownosc: 60, stan: 'sprawny', lokalizacja: 'Zephyria', kapitan: 'Mara Dex' }],
  zaloga: [
    { imie: 'Mara Dex', funkcja: 'pilot', pensja: 0, statystyki: { pilotaz: 8, dowodzenie: 6, taktyka: 5, lojalnosc: 9 } },
    { imie: 'Orrin Vale', funkcja: 'inżynier', budynek: 'Kopalnia Kessa', statystyki: { zarzadzanie: 4, logistyka: 7, lojalnosc: 5 } },
    { imie: 'Sela', funkcja: 'strzelec' },
  ],
  magazyn: [{ planeta: 'Zephyria', towar: 'Ogniwa paliwowe', ilosc: 10 }],
  budynki: [{ nazwa: 'Kopalnia Kessa', typ: 'kopalnia', planeta: 'Zephyria', wspolrzedne: 'Z-04 · 12.7 / 88.1', powierzchnia: 2400, pietra: 2, szyby: 6, pojemnosc: 40, pracownicy: 12, pensja: 15, menedzer: 'Orrin Vale', opis: 'Wydobycie rudy w starych sztolniach.' }],
};

const WZOR_TRANSPORTU = {
  flota: [{ nazwa: 'Szary Wróbel', klasa: 'frachtowiec YT-1300', ladownosc: 100, stan: 'sprawny', lokalizacja: 'Zephyria', hangar: 'Hangar 3', paliwo: 35, kapitan: 'Dax Morrow' }],
  pojazdy: [{ nazwa: 'Spider X-34', typ: 'spider', predkosc: 250, lokacja: 'Biuro firmy', kierowca: 'Dax Morrow' }],
  budynki: [{ nazwa: 'Biuro firmy', typ: 'biuro', planeta: 'Zephyria', x: 8, y: -3, powierzchnia: 300, pietra: 2, opis: 'Biuro z garażem na dwa spidery.' }],
  zaloga: [
    { imie: 'Dax Morrow', funkcja: 'pilot', pensja: 300, statek: 'Szary Wróbel' },
    { imie: 'R5-K2', funkcja: 'droid astromechaniczny', pensja: 0, statek: '' },
  ],
  magazyn: [{ planeta: 'Zephyria', towar: 'Zboże', ilosc: 40 }],
};

const WZOR_WYDOBYCIA = {
  zaloga: [{ imie: 'Tarok Venn', funkcja: 'dyrektor wydobycia', pensja: 0, statystyki: { zarzadzanie: 7, logistyka: 6 } }],
  zaklady: [{ nazwa: 'Pole wydobywcze Kessel', typ: 'kopalnia', planeta: 'Kessel', towar: 'Coaxium surowe', wydajnosc: 120, stan: 'czynny', opis: 'Główne pole wydobywcze spółki.' }],
};
const WZOR_PRODUKCJI = {
  zaloga: [{ imie: 'Jora Pell', funkcja: 'dyrektorka zakładów', pensja: 0, statystyki: { zarzadzanie: 7, logistyka: 6 } }],
  zaklady: [{ nazwa: 'Zakłady główne', typ: 'fabryka', planeta: 'Corellia', towar: 'Moduły droidów', wydajnosc: 80, stan: 'czynny', opis: 'Kompleks produkcyjny.' }],
};
const WZOR_FINANSOW = {
  zaloga: [{ imie: 'Muun Rell', funkcja: 'dyrektor rachunków', pensja: 0, statystyki: { zarzadzanie: 8, logistyka: 7 } }],
  zaklady: [{ nazwa: 'Centrala', typ: 'siedziba', planeta: 'Coruscant', wydajnosc: 0, stan: 'czynny', opis: 'Centrala rozliczeniowa spółki.' }],
};

async function firmy(wrocDoKatalogu = false) {
  const { firmy: lista, katalog: kat } = await api('mg_firmy');
  const { konta } = await api('mg_bank');
  const rachunki = Object.fromEntries(konta.map((k) => [k.uid, k]));
  const { uzytkownicy } = await api('mg_uzytkownicy');
  for (const u of uzytkownicy) LOGINY[u.id] = u.login;
  for (const l of (await api('mg_karty')).lokacje) LOKACJE[l.klucz] = l.nazwa;
  const gracze = uzytkownicy.filter((u) => u.rola !== 'mg');
  const postac = Object.fromEntries(uzytkownicy.map((u) => [u.id, u.postac]));
  const odswiez = async (t) => { wyczysc(glowna); await firmy(wrocDoKatalogu); if (t) glowna.prepend(msg(t, 'ok')); };
  if (wrocDoKatalogu) glowna.append(h('div.karta', btn('← Wróć do Katalogu', () => { wyczysc(glowna); katalog(); })));

  // Kursy czekające na decyzję — na górze, bo to codzienna robota MG.
  const czekajace = lista.flatMap((f) => (f.dane.szlaki || [])
    .filter((s) => s.status === 'zgloszony' || (s.status === 'w_realizacji' && !s.auto)).map((s) => ({ f, s })));
  const automaty = lista.flatMap((f) => (f.dane.szlaki || [])
    .filter((s) => s.auto && ['w_realizacji', 'wstrzymany'].includes(s.status)).map((s) => ({ f, s })));
  if (czekajace.length) {
    const pl = Object.fromEntries(kat.planety.map((p) => [p.id, p.nazwa]));
    const tw = Object.fromEntries(kat.towary.map((t) => [t.id, t.nazwa]));
    glowna.append(h('div.karta', h('h2', `Kursy do obsłużenia (${czekajace.length})`),
      czekajace.map(({ f, s }) => {
        const uwagi = h('input', { placeholder: 'uwagi dla graczy (np. powód odrzucenia)' });
        const statek = f.dane.flota.find((x) => x.id === s.statek)?.nazwa || '?';
        const zmien = (status, pytanie) => bezpiecznie(async () => {
          if (pytanie && !confirm(pytanie)) return;
          await api('mg_szlak_status', { firma: f.id, szlak: s.id, status, uwagi: uwagi.value });
          await odswiez('Zmieniono status kursu.');
        });
        return h('div', { style: 'border-top:1px solid var(--linia);padding:12px 0' },
          h('div', h('b', `${f.nazwa}: ${s.nazwa}`), h('span.slaby', `  · ${statek} · ${STATUS_KURSU[s.status]}${s.auto ? ` · AUTOMAT co ${s.co_dni} dni` : ''} · zgłosił(a) ${s.autor || '?'}`)),
          h('ol', { style: 'margin:6px 0' }, s.przystanki.map((p) => h('li', pl[p.planeta] || '?',
            p.operacje.length ? h('span.slaby', ' — ' + p.operacje.map((o) => `${OPERACJE[o.typ] || o.typ} ${o.ilosc} × ${tw[o.towar] || '?'}`).join(', ')) : null))),
          s.notatka ? h('div.slaby', 'Notatka graczy: ' + s.notatka) : null,
          h('div.rzad', { style: 'margin-top:8px' },
            h('div', { style: 'flex:1;min-width:220px' }, uwagi),
            s.status === 'zgloszony' ? btn(s.auto ? 'Przyjmij (uruchom automat)' : 'Przyjmij (w trasie)', zmien('w_realizacji'), '.glowny') : null,
            s.status === 'w_realizacji' ? btn('Zakończ i rozlicz', zmien('zakonczony', 'Zakończyć kurs? Magazyny i położenie statku zmienią się zgodnie z planem.'), '.glowny') : null,
            btn('Odrzuć', zmien('odrzucony'), '.zly')));
      })));
  }

  // Działające automaty: wyniki ostatnich obiegów, zatrzymanie.
  if (automaty.length) {
    glowna.append(h('div.karta', h('h2', `Kursy automatyczne (${automaty.length})`),
      h('table', h('tr', h('th', 'Firma / kurs'), h('th', 'Status'), h('th', 'Ostatnie obiegi'), h('th', 'Następny'), h('th', '')),
        automaty.map(({ f, s }) => h('tr',
          h('td', h('b', s.nazwa), h('div.slaby', f.nazwa)),
          h('td', s.status === 'wstrzymany' ? h('span', { style: 'color:var(--zly)' }, 'wstrzymany') : 'działa', s.uwagi ? h('div.slaby', s.uwagi) : null),
          h('td', (s.dziennik || []).slice(-4).map((d) => h('div.slaby', `${d.data}: ${d.ok ? (d.zysk >= 0 ? '+' : '') + d.zysk + ' kr' : 'nieudany'}`))),
          h('td', s.status === 'w_realizacji' && s.nastepny ? dataKrotka(s.nastepny, { rok: true }) : '—'),
          h('td', btn('Zatrzymaj', bezpiecznie(async () => {
            if (!confirm('Zatrzymać automat? Statek wróci do dyspozycji firmy.')) return;
            await api('mg_szlak_status', { firma: f.id, szlak: s.id, status: 'zakonczony' });
            await odswiez('Automat zatrzymany.');
          }), '.zly')))))));
  }

  // Misje komórek: zatwierdzenie przed sesją, ręczne rozliczenie po sesji.
  const misje = lista.flatMap((f) => (f.dane.misje || [])
    .filter((m) => ['zgloszona', 'zatwierdzona'].includes(m.status)).map((m) => ({ f, m })));
  if (misje.length) {
    glowna.append(h('div.karta', h('h2', `Misje do obsłużenia (${misje.length})`), misje.map(({ f, m }) => kartaMisji(f, m, kat, odswiez))));
  }

  // Teczki agencji: otwarte cele obserwacji, do których MG dopisuje meldunki z terenu.
  const teczki = lista.flatMap((f) => (f.dane.cele || []).filter((c) => c.status === 'aktywny').map((c) => ({ f, c })));
  if (teczki.length) {
    glowna.append(h('div.karta', h('h2', `Teczki w obserwacji (${teczki.length})`), teczki.map(({ f, c }) => {
      const zrodlo = h('input', { placeholder: 'źródło (np. kryptonim agenta)' });
      const tresc = h('textarea', { style: 'min-height:70px;font-family:inherit', placeholder: 'Treść meldunku' });
      return h('div', { style: 'border-top:1px solid var(--linia);padding:12px 0' },
        h('div', h('b', `${f.nazwa}: ${c.nazwa}`), h('span.slaby', `  · założył(a) ${c.autor} · meldunków: ${c.meldunki.length}`)),
        c.opis ? h('div.slaby', c.opis) : null,
        c.meldunki.length ? h('div.slaby', { style: 'margin-top:4px' }, 'Ostatni: ' + c.meldunki[c.meldunki.length - 1].tresc.slice(0, 160)) : null,
        h('div.siatka', { style: 'margin-top:8px' }, pole('Źródło', zrodlo)), tresc,
        h('div', { style: 'margin-top:6px' }, btn('Dopisz meldunek', bezpiecznie(async () => {
          await api('mg_meldunek', { firma: f.id, cel: c.id, zrodlo: zrodlo.value, tresc: tresc.value });
          await odswiez('Meldunek dopisany.');
        }), '.glowny')));
    })));
  }

  // Edytor jednej firmy (nowej albo istniejącej).
  const edytor = (f) => {
    const nowa = !f;
    f = f || { id: '', nazwa: '', profil: 'transport', czlonkowie: [], dane: { flota: [], zaloga: [], magazyn: [], budynki: [], pojazdy: [] } };
    // Nowa firma: zmiana profilu podmienia pusty szablon danych (komórka ma też budynki).
    const pustyDlaProfilu = () => JSON.stringify({ flota: [], zaloga: [], magazyn: [], budynki: [], pojazdy: [], zaklady: [] }, null, 2);
    const nazwa = h('input', { value: f.nazwa });
    const profil = h('select', { disabled: !nowa }, Object.entries(PROFILE_FIRM).map(([k, n]) => h('option', { value: k, selected: k === f.profil }, n)));
    const czlonkowie = h('div');
    const wiersze = [];
    const dodajCzlonka = (c = { uid: gracze[0]?.id, rola: 'pracownik' }) => {
      const kto = h('select', gracze.map((u) => h('option', { value: u.id, selected: u.id === c.uid }, `${u.postac} (${u.login})`)));
      const rola = h('select', Object.entries(ROLE_FIRMY).map(([k, n]) => h('option', { value: k, selected: k === c.rola }, n)));
      const wiersz = h('div.rzad', { style: 'margin-bottom:6px' }, h('div', { style: 'flex:2' }, kto), h('div', { style: 'flex:1' }, rola),
        btn('×', () => { wiersz.remove(); wiersze.splice(wiersze.indexOf(para), 1); }, '.zly'));
      const para = { kto, rola };
      wiersze.push(para);
      czlonkowie.append(wiersz);
    };
    f.czlonkowie.forEach(dodajCzlonka);
    const dane = h('textarea', { style: 'min-height:320px' }, JSON.stringify(daneDoEdycji(f.dane, kat), null, 2));
    if (nowa) profil.addEventListener('change', () => { dane.value = pustyDlaProfilu(profil.value); });
    const info = h('div');
    const zapisz = async () => {
      try {
        await api('mg_firma_zapisz', {
          id: f.id, nazwa: nazwa.value, profil: profil.value,
          czlonkowie: wiersze.map((w) => ({ uid: w.kto.value, rola: w.rola.value })),
          dane: JSON.parse(dane.value),
        });
        await odswiez(`Zapisano firmę ${nazwa.value}.`);
      } catch (e) {
        wyczysc(info).append(msg(e instanceof SyntaxError ? 'Błąd w JSON: ' + e.message : e.message));
      }
    };
    return h('div.karta',
      h('h2', nowa ? 'Nowa firma' : f.nazwa),
      info,
      h('div.siatka', pole('Nazwa', nazwa), pole('Profil', profil)),
      h('label', 'Członkowie (właściciel i menedżer mogą planować kursy i zmieniać przydziały; pracownik tylko podgląda)'),
      czlonkowie,
      btn('+ Członek', () => dodajCzlonka()), h('br'), h('br'),
      h('label', 'Flota, załoga, magazyn, budynki — JSON. Planety, towary, statki, budynki i osoby wpisuj po nazwie. '
        + 'Budynek: nazwa, typ, planeta, wspolrzedne, powierzchnia (m²), pietra (nad ziemią), szyby (poziomy pod ziemią), pojemnosc, pracownicy, pensja, menedzer, opis; '
        + 'x i y (km) robią z niego lokację (typ hangar: jakosc 1–5, paliwo, cena_paliwa). '
        + 'Statek: hangar (nazwa lokacji, w której stoi) i paliwo (% w zbiorniku). Pojazdy (spidery itp.): nazwa, typ, predkosc (km/h), lokacja (gdzie stoi), kierowca (osoba z załogi, opcjonalnie). '
        + 'Stany statku: sprawny, uszkodzony, w naprawie. Stan osoby: zdrowy, ranny, spalony, zatrzymany. '
        + 'Agencja: „kryptonim” kontrahenta i „gracz” (login), jeśli to postać gracza — wtedy wypłaty idą na jego rachunek. '
        + 'Ukryte „statystyki” osób (1–10): ' + Object.entries(STATYSTYKI).map(([k, n]) => `${k} (${n})`).join(', ') + '. Gracze ich nie widzą — poznają je w przybliżeniu testem.', dane),
      h('br'),
      h('div.rzad',
        btn('Zapisz', zapisz, '.glowny'),
        btn('Wstaw przykład', () => { dane.value = JSON.stringify({ komorka: WZOR_KOMORKI, agencja: WZOR_AGENCJI,
          wydobycie: WZOR_WYDOBYCIA, produkcja: WZOR_PRODUKCJI, finanse: WZOR_FINANSOW }[profil.value] || WZOR_TRANSPORTU, null, 2); }),
        nowa || f.spolka_symbol ? null : btn('Usuń firmę', bezpiecznie(async () => {
          if (!confirm(`Usunąć firmę ${f.nazwa} razem z flotą i magazynami?`)) return;
          await api('mg_firma_usun', { id: f.id });
          await odswiez('Usunięto firmę.');
        }), '.zly')));
  };

  glowna.append(h('div.karta',
    h('h2', `Firmy (${lista.length})`),
    lista.length
      ? h('table', h('tr', h('th', 'Nazwa'), h('th', 'Profil'), h('th', 'NPC — menedżer'), h('th', 'Rachunek'), h('th', 'Członkowie'), h('th', 'Statki'), h('th', '')),
        lista.map((f) => {
          const kierownik = f.dane.zaloga?.find((z) => z.npc_id === f.menedzer_id);
          const konto = rachunki['f:' + f.id];
          return h('tr', h('td', h('b', f.nazwa), f.spolka_symbol ? h('div.slaby', f.spolka_symbol) : null), h('td', PROFILE_FIRM[f.profil] || f.profil),
          h('td', kierownik ? `${kierownik.imie} · ${kierownik.funkcja || 'menedżer'}` : '—'),
          h('td', konto ? `${Number(konto.saldo).toLocaleString('pl-PL')} kr` : '—'),
          h('td', f.czlonkowie.map((c) => `${postac[c.uid] || '?'} (${ROLE_FIRMY[c.rola]})`).join(', ') || '—'),
          h('td', f.dane.flota?.length ?? 0),
          h('td', btn('Edytuj', () => { const e = edytor(f); glowna.querySelector('#edytor-firmy').replaceChildren(e); e.scrollIntoView(); })));
        }))
      : h('p.slaby', 'Brak firm. Najpierw uzupełnij katalog (towary, planety), potem załóż firmę.')),
  h('div#edytor-firmy', edytor(null)));
}

function kartaMisji(f, m, kat, odswiez) {
  const pl = Object.fromEntries(kat.planety.map((p) => [p.id, p.nazwa]));
  const statki = f.dane.flota.filter((s) => m.statki.includes(s.id));
  const ludzie = f.dane.zaloga.filter((z) => m.zaloga.includes(z.id));
  const statystyki = (z) => Object.entries(z.statystyki || {}).map(([k, v]) => `${STATYSTYKI[k] || k} ${v}`).join(', ');
  const uwagi = h('input', { placeholder: 'uwagi dla graczy (np. powód odrzucenia)' });
  const zmienStatus = (status, pytanie) => bezpiecznie(async () => {
    if (pytanie && !confirm(pytanie)) return;
    await api('mg_misja_status', { firma: f.id, misja: m.id, status, uwagi: uwagi.value });
    await odswiez('Zmieniono status misji.');
  });

  const naglowek = h('div',
    h('div', h('b', `${f.nazwa}: ${m.nazwa}`), h('span.slaby', `  · ${m.status === 'zgloszona' ? 'CZEKA NA ZATWIERDZENIE' : 'ZATWIERDZONA — do rozliczenia po sesji'} · termin ${m.termin} · ${pl[m.planeta] || 'bez rejonu'} · zgłosił(a) ${m.autor || '?'}`)),
    m.przykrywka ? h('div.slaby', 'Legenda: ' + m.przykrywka) : null,
    h('div', { style: 'white-space:pre-wrap;margin:6px 0' }, m.cel));

  if (m.status === 'zgloszona') {
    return h('div', { style: 'border-top:1px solid var(--linia);padding:12px 0' }, naglowek,
      h('div.slaby', 'Statki: ' + (statki.map((s) => s.nazwa).join(', ') || '—')),
      h('div.slaby', 'Ludzie: ' + (ludzie.map((z) => z.imie + (z.statystyki && Object.keys(z.statystyki).length ? ` [${statystyki(z)}]` : '')).join(', ') || '—')),
      h('div.rzad', { style: 'margin-top:8px' }, h('div', { style: 'flex:1;min-width:220px' }, uwagi),
        btn('Zatwierdź', zmienStatus('zatwierdzona'), '.glowny'), btn('Odrzuć', zmienStatus('odrzucona'), '.zly')));
  }

  // Rozliczenie: wynik dla każdego statku i człowieka, zmiany w magazynach, raport.
  const wybor = (opcje, dom) => h('select', Object.entries(opcje).map(([k, n]) => h('option', { value: k, selected: k === dom }, n)));
  const wynStatkow = Object.fromEntries(statki.map((s) => [s.id, wybor({ sprawny: 'wrócił sprawny', uszkodzony: 'uszkodzony', zniszczony: 'ZNISZCZONY', przejety: 'PRZEJĘTY przez wroga' }, 'sprawny')]));
  const wynLudzi = Object.fromEntries(ludzie.map((z) => [z.id, wybor({ zdrowy: 'cały', ranny: 'ranny', zginal: 'ZGINĄŁ', spalony: 'spalony (zdemaskowany)', zatrzymany: 'zatrzymany' }, 'zdrowy')]));
  const wracaNa = h('select', h('option', { value: '' }, 'tam, skąd wyleciały'), kat.planety.map((p) => h('option', { value: p.id }, p.nazwa)));
  const lupy = h('div');
  const dodajLup = () => {
    const planeta = h('select', kat.planety.map((p) => h('option', { value: p.id }, p.nazwa)));
    const towar = h('select', kat.towary.map((t) => h('option', { value: t.id }, t.nazwa)));
    const ilosc = h('input', { type: 'number', step: 1, placeholder: '+ łup / − strata' });
    const wiersz = h('div.rzad', { style: 'margin-bottom:6px' }, h('div', { style: 'flex:1' }, planeta), h('div', { style: 'flex:1' }, towar), h('div', { style: 'width:140px' }, ilosc), btn('×', () => wiersz.remove(), '.zly'));
    wiersz._dane = () => ({ planeta: planeta.value, towar: towar.value, ilosc: Math.trunc(Number(ilosc.value) || 0) });
    lupy.append(wiersz);
  };
  const raport = h('textarea', { style: 'font-family:inherit', placeholder: 'Raport dla graczy: co się wydarzyło na sesji' });
  const rozlicz = bezpiecznie(async () => {
    const straty = [...Object.values(wynStatkow), ...Object.values(wynLudzi)].filter((s) => ['zniszczony', 'przejety', 'zginal'].includes(s.value)).length;
    if (!confirm(`Rozliczyć misję „${m.nazwa}”?${straty ? ` Trwałe straty: ${straty}.` : ''} Tego nie da się cofnąć.`)) return;
    await api('mg_misja_rozlicz', {
      firma: f.id, misja: m.id, raport: raport.value, wraca_na: wracaNa.value,
      statki: Object.fromEntries(Object.entries(wynStatkow).map(([k, s]) => [k, s.value])),
      zaloga: Object.fromEntries(Object.entries(wynLudzi).map(([k, s]) => [k, s.value])),
      lup: [...lupy.children].map((w) => w._dane()).filter((l) => l.ilosc),
    });
    await odswiez('Misja rozliczona.');
  });

  return h('div', { style: 'border-top:1px solid var(--linia);padding:12px 0' }, naglowek,
    h('table', h('tr', h('th', 'Siły'), h('th', 'Ukryte statystyki'), h('th', 'Wynik')),
      statki.map((s) => h('tr', h('td', s.nazwa, h('span.slaby', ` (${s.klasa || 'statek'})`)), h('td.slaby', '—'), h('td', wynStatkow[s.id]))),
      ludzie.map((z) => h('tr', h('td', z.kryptonim ? `${z.kryptonim} · ` : '', z.imie, h('span.slaby', ` (${z.funkcja || ''})`)), h('td.slaby', statystyki(z) || '—'), h('td', wynLudzi[z.id])))),
    h('br'),
    h('div.siatka', pole('Statki kończą na', wracaNa)),
    h('label', 'Łup i straty w magazynach'), lupy, btn('+ Pozycja', dodajLup), h('br'), h('br'),
    pole('Raport', raport), h('br'),
    h('div.rzad', btn('Rozlicz misję', rozlicz, '.glowny'), h('div', { style: 'flex:1;min-width:200px' }, uwagi), btn('Odwołaj misję', zmienStatus('odrzucona', 'Odwołać misję? Siły wrócą do gotowości.'), '.zly')));
}

// ---------- dokumenty dekodera ----------

async function dokumenty(edytowany = null) {
  const { dokumenty: lista } = await api('mg_dokumenty');
  const e = edytowany || {};
  const f = {
    sygnatura: h('input', { value: e.sygnatura || '', placeholder: 'np. XK-7741' }),
    tytul: h('input', { value: e.tytul || '' }),
    poziom: h('input', { type: 'number', min: 1, max: 9, value: e.poziom || 1 }),
    frakcja: h('select', h('option', { value: '' }, 'dowolna'), FRAKCJE.map((x) => h('option', { selected: e.frakcja === x }, x))),
    tresc: h('textarea', { style: 'min-height:220px;font-family:inherit' }, e.tresc || ''),
    slownik: h('textarea', { style: 'min-height:120px', placeholder: 'duży ptak | dużego ptaka = gwiezdny niszczyciel\ngniazdo | gnieździe = orbita' },
      (e.slownik || []).map((x) => `${x.kody.join(' | ')} = ${x.znaczenie}`).join('\n')),
  };
  const zapisz = bezpiecznie(async () => {
    await api('mg_dokument_zapisz', {
      sygnatura: f.sygnatura.value, tytul: f.tytul.value, poziom: Number(f.poziom.value),
      frakcja: f.frakcja.value, tresc: f.tresc.value, slownik: f.slownik.value, stara: e.sygnatura || '',
    });
    wyczysc(glowna);
    await dokumenty();
    glowna.prepend(msg('Zapisano. Podaj graczowi sygnaturę — wpisze ją w Dekoderze.', 'ok'));
  });
  glowna.append(
    h('div.karta', h('h2', e.sygnatura ? `Edycja: ${e.sygnatura}` : 'Nowy dokument'),
      h('div.siatka', pole('Sygnatura', f.sygnatura), pole('Tytuł', f.tytul), pole('Wymagany poziom', f.poziom), pole('Tylko dla frakcji', f.frakcja)),
      pole('Treść', f.tresc), h('br'),
      pole('Słownik deszyfrujący (opcjonalnie — robi z dokumentu plik deszyfrujący dla kanałów szyfrowanych). Linia: „kod | odmiana | odmiana = znaczenie”.', f.slownik), h('br'),
      h('div.rzad', btn('Zapisz', zapisz, '.glowny'), e.sygnatura ? btn('Anuluj', () => { wyczysc(glowna); dokumenty(); }) : null)),
    h('div.karta.przewijana', h('h2', `Dokumenty (${lista.length})`),
      h('table', h('tr', h('th', 'Sygnatura'), h('th', 'Tytuł'), h('th', 'Poziom'), h('th', 'Frakcja'), h('th', '')),
        lista.map((d) => h('tr', h('td', d.sygnatura), h('td', d.tytul), h('td', d.poziom), h('td', d.frakcja || '—'),
          h('td.rzad',
            btn('Edytuj', () => { wyczysc(glowna); dokumenty(d); }),
            btn('Usuń', bezpiecznie(async () => {
              if (!confirm(`Usunąć ${d.sygnatura}?`)) return;
              await api('mg_dokument_usun', { sygnatura: d.sygnatura });
              wyczysc(glowna); await dokumenty();
            }), '.zly')))))),
  );
}

// ---------- holonet ----------

async function holonet(edytowany = null) {
  const { komunikaty } = await api('holonet');
  const e = edytowany || {};
  const f = {
    tytul: h('input', { value: e.tytul || '' }),
    zrodlo: h('input', { value: e.zrodlo || '', placeholder: 'np. Imperialne Biuro Informacji' }),
    data: h('input', { type: 'date', value: e.data || new Date().toISOString().slice(0, 10) }),
    publiczny: h('input', { type: 'checkbox', checked: !!e.publiczny }),
    tresc: h('textarea', { style: 'font-family:inherit' }, e.tresc || ''),
  };
  const zapisz = bezpiecznie(async () => {
    await api('mg_holonet_zapisz', { id: e.id || '', tytul: f.tytul.value, zrodlo: f.zrodlo.value, data: f.data.value, tresc: f.tresc.value, publiczny: f.publiczny.checked });
    wyczysc(glowna); await holonet();
    glowna.prepend(msg('Opublikowano w holonecie.', 'ok'));
  });
  glowna.append(
    h('div.karta', h('h2', e.id ? 'Edycja komunikatu' : 'Nowy komunikat holonetu'),
      h('div.siatka', pole('Tytuł', f.tytul), pole('Źródło', f.zrodlo), pole('Data', f.data), pole('Dostępny publicznie', f.publiczny)),
      pole('Treść', f.tresc), h('br'),
      h('div.rzad', btn('Opublikuj', zapisz, '.glowny'), e.id ? btn('Anuluj', () => { wyczysc(glowna); holonet(); }) : null)),
    h('div.karta', h('h2', `Komunikaty (${komunikaty.length})`),
      h('table', komunikaty.map((k) => h('tr', h('td', k.data), h('td', k.tytul, h('div.slaby', k.zrodlo || '')),
        h('td.rzad',
          btn('Edytuj', () => { wyczysc(glowna); holonet(k); }),
          btn('Usuń', bezpiecznie(async () => {
            if (!confirm('Usunąć komunikat?')) return;
            await api('mg_holonet_usun', { id: k.id });
            wyczysc(glowna); await holonet();
          }), '.zly')))))),
  );
  await panelWydarzen(glowna, { tytul: 'Komunikaty z wydarzeń (publikują się same)', rodzaje: ['holonet'] });
}

// ---------- giełda i wydarzenia ----------

// Wykres podglądu: historia (szara), prognoza z wydarzeniami (kolor akcentu), bez wydarzeń (przerywana).
function wykresPodgladu(historia, prognoza, bez) {
  const ns = 'http://www.w3.org/2000/svg';
  const W = 600, H = 200;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.cssText = 'width:100%;height:220px;display:block';
  const wszystko = [...historia, ...prognoza, ...bez];
  const min = Math.min(...wszystko), max = Math.max(...wszystko), zakres = max - min || 1;
  const n = historia.length + prognoza.length;
  const x = (i) => (i / (n - 1)) * W;
  const y = (c) => H - 10 - ((c - min) / zakres) * (H - 20);
  const linia = (ceny, od, kolor, kreska = '') => {
    const p = document.createElementNS(ns, 'polyline');
    p.setAttribute('points', ceny.map((c, i) => `${x(od + i).toFixed(1)},${y(c).toFixed(1)}`).join(' '));
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', kolor);
    p.setAttribute('stroke-width', '2');
    if (kreska) p.setAttribute('stroke-dasharray', kreska);
    svg.append(p);
  };
  const dzis = document.createElementNS(ns, 'line');
  for (const [k, v] of Object.entries({ x1: x(historia.length - 1), x2: x(historia.length - 1), y1: 0, y2: H, stroke: 'currentColor', 'stroke-opacity': 0.25 })) dzis.setAttribute(k, v);
  svg.append(dzis);
  linia(historia, 0, 'var(--slaby)');
  linia([historia[historia.length - 1], ...bez], historia.length - 1, 'var(--slaby)', '5 5');
  linia([historia[historia.length - 1], ...prognoza], historia.length - 1, 'var(--akcent)');
  return h('div', svg, h('div.rzad.slaby', h('span', `min ${min.toFixed(2)}`), h('span', { style: 'flex:1;text-align:center' }, '▏dziś'), h('span', `max ${max.toFixed(2)}`)));
}

// Minibaza gospodarki: plik SQL (planety, tabele gosp_*, lokacje wybranych planet) do promptu kolejnej planety.
function kartaMinibazy() {
  const planety = h('input', { placeholder: 'np. Mattri, Foundry', style: 'min-width:260px' });
  const link = h('a.btn', { href: '#', onclick: (e) => { e.currentTarget.href = `../api/?a=mg_minibaza&planety=${encodeURIComponent(planety.value)}`; } }, 'Pobierz minibazę (SQL)');
  return h('div.karta', h('h2', 'Gospodarka: minibaza dla promptu planety'),
    h('p.slaby', 'Planety, tabele gospodarki (towary, produkcja, obiekty, zużycie, linie, rynek) i lokacje podanych planet — bez kont i postaci. Załącz plik razem z promptem narzedzia/gospodarka/PROMPT_PLANETA.md.'),
    h('div.rzad', pole('Planety szczegółowe (lokacje)', planety), link));
}

async function gielda() {
  glowna.append(kartaMinibazy());
  const { gielda: g, kursy, portfele } = await api('mg_gielda');
  const nazwyGield = Object.fromEntries(g.gieldy.map((x) => [x.id, x.nazwa]));
  const gieldy = h('textarea', { style: 'min-height:150px' }, JSON.stringify(g.gieldy, null, 2));
  const instrumenty = h('textarea', { style: 'min-height:320px' }, JSON.stringify(g.instrumenty, null, 2));
  const ust = Object.fromEntries(Object.entries(g.ustawienia).map(([k, v]) => [k, h('input', { type: 'number', step: 'any', value: v })]));
  const info = h('div');

  // Podgląd: wybrany instrument, historia i prognoza po skrypcie z wydarzeniami.
  const symbol = h('select', g.instrumenty.map((i) => h('option', { value: i.symbol }, `${i.symbol} — ${i.nazwa}`)));
  const dni = h('input', { type: 'number', min: 7, max: 180, value: 60, style: 'max-width:110px' });
  const podglad = h('div', h('p.slaby', 'Ładowanie…'));
  let szkic = null, zegar = null;
  const rysujPodglad = () => {
    clearTimeout(zegar);
    zegar = setTimeout(async () => {
      try {
        const p = await api('mg_gielda_podglad', { symbol: symbol.value, dni: Number(dni.value), szkic });
        const ost = p.prognoza[p.prognoza.length - 1], bez = p.bez_wydarzen[p.bez_wydarzen.length - 1];
        wyczysc(podglad).append(wykresPodgladu(p.historia, p.prognoza, p.bez_wydarzen),
          h('p.slaby', `Dziś ${p.historia[p.historia.length - 1]} kr → za ${dni.value} dni ${ost} kr z wydarzeniami${szkic ? ' (ze szkicem z formularza)' : ''}, ${bez} kr bez wydarzeń. `
            + 'Linia przerywana: zwykłe wahania. Losowość jest stała dla dnia i symbolu, więc prognoza się spełni, jeśli nie zmienisz wydarzeń.'));
      } catch (e) {
        wyczysc(podglad).append(msg(e.message));
      }
    }, 250);
  };
  symbol.addEventListener('change', rysujPodglad);
  dni.addEventListener('input', rysujPodglad);

  glowna.append(
    h('div.karta', h('h2', 'Podgląd kursu'),
      h('div.rzad', { style: 'margin-bottom:10px' }, h('div', { style: 'flex:1' }, symbol), dni, h('span.slaby', 'dni prognozy')),
      podglad),
    h('div.karta', h('h2', 'Kursy dnia'),
      h('div.przewijana', h('table',
        h('tr', h('th', 'Symbol'), h('th', 'Nazwa'), h('th', 'Kategoria'), h('th', 'Giełda'), h('th', 'Cena bazowa'), h('th', 'Kurs'), h('th', 'Od bazy')),
        g.instrumenty.map((i) => {
          const k = kursy[i.symbol] ?? i.cena;
          const r = (k / i.cena - 1) * 100;
          return h('tr', h('td', h('b', i.symbol)), h('td', i.nazwa, h('div.slaby', i.rodzaj === 'spolka'
            ? ((i.notowana ?? true) ? 'spółka · notowana' : 'spółka · poza giełdą') : `towar · ${i.jednostka}`)), h('td', i.kategoria),
            h('td', nazwyGield[i.gielda] || i.gielda), h('td', i.cena), h('td', k), h('td', { style: `color:${r >= 0 ? 'var(--akcent)' : 'var(--zly)'}` }, `${r >= 0 ? '+' : ''}${r.toFixed(1)}%`));
        })))),
    h('div.karta', h('h2', 'Portfele graczy'),
      portfele.length
        ? h('table', portfele.map((p) => h('tr', h('td', h('b', p.postac)), h('td', Object.entries(p.pozycje).map(([s, x]) => `${s} × ${x.ilosc}`).join(', ')), h('td', `${p.wartosc.toLocaleString('pl-PL')} kr`))))
        : h('p.slaby', 'Nikt jeszcze nic nie kupił.')),
    h('div.karta', h('h2', 'Edytor giełdy'),
      info,
      h('p.slaby', 'Giełda: id (2–12 małych liter), nazwa, planeta. Towary dodawaj w Katalogu — pojawią się tu automatycznie. Spółki i ich status notowania ustawiaj w Katalogu. Instrument: symbol (2–6 znaków), nazwa, rodzaj (spolka albo towar), kategoria (towary: te same co w katalogu, np. paliwo, surowce, żywność, medycyna, technika, broń, luksus, przyprawy; '
        + 'spółki: branża, np. stocznie, uzbrojenie, droidy), gielda (id), cena (bazowa — wokół niej błądzi kurs), jednostka, pochodzenie (planeta: wydarzenia na niej działają na ten instrument), '
        + 'zmiennosc (opcjonalnie, dzienna, np. 0.03). Kursy liczą się co dzień same; nowy instrument dostaje historię od razu.'),
      h('div.siatka', ...Object.entries({ powrot: 'Powrót do ceny bazowej (dziennie)', zmiennosc_spolka: 'Wahania spółek (dzienne)', zmiennosc_towar: 'Wahania towarów (dzienne)', prowizja: 'Prowizja (np. 0.005 = 0,5%)', historia_dni: 'Dni historii dla nowych' })
        .map(([k, n]) => pole(n, ust[k]))),
      pole('Giełdy', gieldy), h('br'),
      pole('Instrumenty', instrumenty), h('br'),
      h('div.rzad',
        btn('Zapisz giełdę', bezpiecznie(async () => {
          try {
            await api('mg_gielda_zapisz', { gieldy: JSON.parse(gieldy.value), instrumenty: JSON.parse(instrumenty.value), ustawienia: Object.fromEntries(Object.entries(ust).map(([k, el]) => [k, Number(el.value)])) });
          } catch (e) {
            wyczysc(info).append(msg(e instanceof SyntaxError ? 'Błąd w JSON: ' + e.message : e.message));
            return;
          }
          wyczysc(glowna); await gielda();
          glowna.prepend(msg('Zapisano giełdę.', 'ok'));
        }), '.glowny'),
        btn('Przelicz całą historię', bezpiecznie(async () => {
          if (!confirm('Wygenerować całą historię kursów od nowa? Portfele graczy zostaną, ale wykresy się zmienią.')) return;
          await api('mg_gielda_przelicz', {});
          wyczysc(glowna); await gielda();
          glowna.prepend(msg('Historia przeliczona.', 'ok'));
        }), '.zly'))),
  );
  await panelWydarzen(glowna, {
    tytul: 'Wydarzenia rynkowe',
    podglad: (s) => { szkic = s; rysujPodglad(); },
    poZapisie: rysujPodglad,
  });
  rysujPodglad();
}

async function wydarzenia() {
  await panelWydarzen(glowna, { tytul: 'Wydarzenia świata gry' });
}

// ---------- frakcje ----------

const WZOR_FRAKCJI = {
  planety: [{ nazwa: 'Zephyria', opis: 'Opis planety', instalacje: [{ nazwa: 'Kantyna', typ: 'punkt kontaktowy', stan: 'aktywna' }] }],
  zasoby: [{ nazwa: 'Ogniwa paliwowe', miejsce: 'Hangar 3', ilosc: 12, jednostka: 'szt.' }],
  kadry: [{ imie: 'Dowódca', ranga: 'Pułkownik', funkcja: 'Dowodzenie', przelozony: '' }, { imie: 'Zastępca', ranga: 'Major', przelozony: 'Dowódca' }],
};

async function frakcje() {
  const { frakcje: wszystkie } = await api('mg_frakcje');
  for (const nazwa of FRAKCJE) {
    const pole = h('textarea', { style: 'min-height:280px' }, JSON.stringify(wszystkie[nazwa], null, 2));
    const info = h('div');
    glowna.append(h('div.karta',
      h('h2', nazwa),
      h('p.slaby', 'Dane w formacie JSON: listy „planety", „zasoby" i „kadry". W kadrach „przelozony" to imię innej osoby z listy — z tego powstaje drzewo dowodzenia.'),
      info, pole, h('br'),
      h('div.rzad',
        btn('Zapisz', async () => {
          try {
            const dane = JSON.parse(pole.value);
            await api('mg_frakcja_zapisz', { frakcja: nazwa, dane });
            wyczysc(info).append(msg('Zapisano.', 'ok'));
          } catch (e) {
            wyczysc(info).append(msg(e instanceof SyntaxError ? 'Błąd w JSON: ' + e.message : e.message));
          }
        }, '.glowny'),
        btn('Wstaw przykład', () => { pole.value = JSON.stringify(WZOR_FRAKCJI, null, 2); }))));
  }
}

// ---------- harmonogram ----------

async function harmonogram() {
  const { wpisy } = await api('harmonogram');
  wpisy.sort((a, b) => a.data.localeCompare(b.data) || a.postac.localeCompare(b.postac));
  const csv = () => {
    const wiersze = [['data', 'postac', 'status', 'notatka'], ...wpisy.map((w) => [w.data, w.postac, w.status, w.notatka])];
    const tekst = '﻿' + wiersze.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([tekst], { type: 'text/csv' })), download: 'harmonogram.csv' });
    a.click();
  };
  glowna.append(h('div.karta.przewijana',
    h('div.rzad', h('h2', { style: 'flex:1' }, `Harmonogram (${wpisy.length})`), btn('Eksport do Excela (CSV)', csv)),
    h('table', h('tr', h('th', 'Data'), h('th', 'Postać'), h('th', 'Status'), h('th', 'Notatka'), h('th', '')),
      wpisy.map((w) => h('tr', h('td', w.data), h('td', w.postac), h('td', w.status), h('td', w.notatka || ''),
        h('td', btn('Usuń', bezpiecznie(async () => {
          await api('harmonogram_usun', { id: w.id });
          wyczysc(glowna); await harmonogram();
        }), '.zly')))))));
}

start();
