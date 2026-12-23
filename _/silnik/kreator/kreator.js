/* Kreator myśloodsiewni: cztery kartki (kim jesteś, pismo, umiejętności, adres i hasło), potem silnik/api/kreator.php
   zakłada folder postaci i loguje właściciela, a gracz przechodzi przez mgłę do swojej myśloodsiewni.
   Katalog umiejętności, nazw pokoi i pism: silnik/szablony/kreator.json. */
(function () {
  'use strict';
  const SILNIK = new URL('../', document.currentScript.src).href;          // silnik/kreator/kreator.js -> silnik/
  const API = SILNIK + 'api/kreator.php';
  const STRONA = new URL('../', location.href).href;                        // <strona>/kreator/ -> <strona>/
  const body = document.body;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  body.insertAdjacentHTML('afterbegin',
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="kr-rough" x="-5%" y="-5%" width="110%" height="110%">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="7"/></filter></svg>' +
    '<div class="fog a"></div><div class="fog b"></div>' +
    '<a class="kr-wroc" href="' + STRONA + '">wróć do mgły</a>' +
    '<div class="kr-scena"><form class="kr-perg" autocomplete="off" novalidate></form></div>');
  const form = document.querySelector('.kr-perg');

  /* Odmiana imienia (zgadywana; gracz może poprawić): kogo? (Henryka, Artemidy) i komu? (Henrykowi, Artemidzie). */
  function odmiana(imie) {
    const t = imie.trim(), l = t.toLowerCase(), bez = n => t.slice(0, t.length - n);
    if (!t) return ['', ''];
    if (/a$/.test(l)) {                                            // Artemida, Anna, Olga, Basia, Maria (i męskie: Kuba)
      if (/[szcn]ia$/.test(l)) return [bez(1), bez(1)];            // Basia: Basi, Basi
      if (/ia$/.test(l)) return [bez(1) + 'i', bez(1) + 'i'];      // Maria: Marii, Marii
      if (/ja$/.test(l)) return [bez(2) + 'i', bez(2) + 'i'];      // Maja: Mai
      if (/la$/.test(l)) return [bez(1) + 'i', bez(1) + 'i'];      // Ola: Oli
      if (/(sz|cz|rz|ż|c)a$/.test(l)) return [bez(1) + 'y', bez(1) + 'y'];
      const C = [['cha', 'sze'], ['ka', 'ce'], ['ga', 'dze'], ['da', 'dzie'], ['ta', 'cie'], ['ra', 'rze'], ['ła', 'le']];
      const kogo = bez(1) + (/[kg]a$/.test(l) ? 'i' : 'y');
      for (const [k, z] of C) if (l.endsWith(k)) return [kogo, bez(k.length) + z];
      return [kogo, bez(1) + 'ie'];                                // Anna: Annie, Ewa: Ewie
    }
    if (/y$/.test(l)) return [bez(1) + 'ego', bez(1) + 'emu'];     // Jerzy: Jerzego, Jerzemu
    if (/i$/.test(l)) return [t + 'ego', t + 'emu'];               // Antoni: Antoniego
    if (/[eou]$/.test(l)) return [t, t];
    let r = t;
    if (/ek$/.test(l) && l.length > 4) r = bez(2) + 'k';           // Marek: Marka
    else if (/eł$/.test(l)) r = bez(2) + 'ł';                       // Paweł: Pawła
    else if (/ec$/.test(l) && l.length > 4) r = bez(2) + 'c';      // Wawrzyniec: Wawrzyńca (prawie)
    return [r + 'a', r + 'owi'];                                   // Henryk: Henryka, Henrykowi
  }
  function slug(t) {
    const P = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z' };
    return t.toLowerCase().replace(/[ąćęłńóśźż]/g, c => P[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^[^a-z]+/, '').slice(0, 24).replace(/-+$/, '');
  }

  let K = null, krok = 0, adresSprawdzony = '', adresWolny = false;
  const d = { imie: '', kogo: '', komu: '', nazwisko: '', plec: 'on', rok: 1914, miasto: '', pismo: '', umiejetnosci: {}, podstawa: 0,
              adres: '', nazwa: '', haslo: '', haslo2: '', www: '', reczne: {} };

  const KROKI = [
    {
      tytul: 'Kim jesteś?',
      html: () =>
        '<p>Myśloodsiewnia należy do jednej postaci. Wymyśl ją: kim jest, kiedy i gdzie żyje.</p>' +
        '<div class="kr-rzad"><label class="kr-pole"><span>Imię</span><input type="text" name="imie" maxlength="40" value="' + esc(d.imie) + '"></label>' +
        '<label class="kr-pole"><span>Nazwisko</span><input type="text" name="nazwisko" maxlength="40" value="' + esc(d.nazwisko) + '"></label></div>' +
        '<div class="kr-rzad"><label class="kr-pole"><span>Myśloodsiewnia kogo?</span><input type="text" name="kogo" maxlength="40" value="' + esc(d.kogo) + '"></label>' +
        '<label class="kr-pole"><span>Przyglądam się komu?</span><input type="text" name="komu" maxlength="40" value="' + esc(d.komu) + '"></label></div>' +
        '<p class="rada">Odmianę imienia zgadujemy; popraw ją, jeśli jest zła. Przydaje się w zdaniach typu „nikt Henrykowi nie przyniesie”.</p>' +
        '<div class="kr-pole"><span>Postać mówi o sobie</span><div class="kr-wybor">' +
        '<label><input type="radio" name="plec" value="on"' + (d.plec === 'on' ? ' checked' : '') + '> kupiłem</label>' +
        '<label><input type="radio" name="plec" value="ona"' + (d.plec === 'ona' ? ' checked' : '') + '> kupiłam</label></div></div>' +
        '<div class="kr-rzad"><label class="kr-pole"><span>Rok</span><input type="number" name="rok" min="1000" max="2100" value="' + esc(d.rok) + '"><small>Ten rok pokazuje kalendarz.</small></label>' +
        '<label class="kr-pole"><span>Miasto</span><input type="text" name="miasto" maxlength="40" value="' + esc(d.miasto) + '"></label></div>',
      sprawdz: () => !d.imie.trim() ? ['imie', 'Jak ma na imię Twoja postać?'] : (d.rok < 1000 || d.rok > 2100) ? ['rok', 'Rok: od 1000 do 2100.'] : null
    },
    {
      tytul: 'Charakter pisma',
      html: () => '<p>Tym pismem będą zapisane wszystkie kartki, nagłówki i notatki odręczne.</p><div class="kr-pisma">' +
        K.pisma.map(p => '<button type="button" class="kr-pismo' + (d.pismo === p.id ? ' wybrane' : '') + '" data-pismo="' + esc(p.id) + '">' +
          '<b style="font-family:\'' + esc(p.tytul) + '\';font-weight:' + p.waga + '">Myśloodsiewnia</b>' +
          '<i style="font-family:\'' + esc(p.reka) + '\';font-style:normal;font-size:' + (17 * p.skala).toFixed(1) + 'px">' + esc((d.kogo || d.imie || 'Henryka') + ' zapiski') + '</i>' +
          '<span style="font-family:\'' + esc(p.tekst) + '\'">Zażółć gęślą jaźń. Kociołek pyrka.</span>' +
          '<small>' + esc(p.nazwa) + '. ' + esc(p.przyklad) + '</small></button>').join('') + '</div>'
    },
    {
      tytul: 'Umiejętności',
      html: () => {
        const opcje = (nazwy, wyb) => nazwy.map((n, i) => '<option value="' + i + '"' + (i === wyb ? ' selected' : '') + '>' + esc(n.nazwa) + '</option>').join('');
        return '<p>Każda umiejętność to pokój z własną mechaniką. Nazwij go po swojemu.</p>' +
          '<div class="kr-um wybrane"><label class="glowa"><input type="checkbox" checked disabled> Zapiski</label>' +
          '<p>Pokój na kartki i myśli. Dostaje go każdy.</p><div class="nazwa"><select name="podstawa">' + opcje(K.podstawa.nazwy, d.podstawa) + '</select></div></div>' +
          K.umiejetnosci.map(u => {
            const on = Object.prototype.hasOwnProperty.call(d.umiejetnosci, u.id);
            return '<div class="kr-um' + (on ? ' wybrane' : '') + '" data-um="' + esc(u.id) + '"><label class="glowa"><input type="checkbox" name="um"' + (on ? ' checked' : '') + '> ' + esc(u.nazwa) + '</label>' +
              '<p>' + esc(u.opis) + '</p><div class="nazwa"><select name="un">' + opcje(u.nazwy, on ? d.umiejetnosci[u.id] : 0) + '</select></div></div>';
          }).join('') +
          '<p class="rada">Kolejne pokoje bez mechaniki dodasz później piórem właściciela.</p>';
      }
    },
    {
      tytul: 'Adres i hasło',
      html: () =>
        '<label class="kr-pole"><span>Nazwa myśloodsiewni</span><input type="text" name="nazwa" maxlength="80" value="' + esc(d.nazwa) + '"></label>' +
        '<label class="kr-pole"><span>Adres</span><span class="kr-adres"><em>' + esc(STRONA.replace(/^https?:\/\//, '')) + '</em><input type="text" name="adres" maxlength="24" value="' + esc(d.adres) + '"><em>/</em></span>' +
        '<small id="kr-wolny">Małe litery bez ogonków, cyfry i myślnik.</small></label>' +
        '<div class="kr-rzad"><label class="kr-pole"><span>Hasło właściciela</span><input type="password" name="haslo" autocomplete="new-password" value="' + esc(d.haslo) + '"></label>' +
        '<label class="kr-pole"><span>Jeszcze raz</span><input type="password" name="haslo2" autocomplete="new-password" value="' + esc(d.haslo2) + '"></label></div>' +
        '<p class="rada">Hasło daje pióro: dopisywanie kartek, pokoi i opisów. Zapisz je, bo nie da się go odzyskać. Goście wchodzą bez hasła: czytają, gotują i sadzą.</p>' +
        '<label class="kr-ukryte" aria-hidden="true">Strona www <input type="text" name="www" tabindex="-1" value=""></label>',
      sprawdz: () => !adresWolny ? ['adres', document.getElementById('kr-wolny').textContent] :
        d.haslo.length < 6 ? ['haslo', 'Hasło musi mieć co najmniej 6 znaków.'] : d.haslo !== d.haslo2 ? ['haslo2', 'Hasła się różnią.'] : null
    }
  ];

  function rysuj() {
    const k = KROKI[krok];
    form.innerHTML = '<h1>Nowa myśloodsiewnia</h1><p class="kr-krok">' + (krok + 1) + ' z ' + KROKI.length + ': ' + esc(k.tytul) + '</p>' + k.html() +
      '<div class="kr-kom" role="alert"></div><div class="kr-dol">' +
      '<button type="button" id="kr-wstecz"' + (krok ? '' : ' style="visibility:hidden"') + '>Wstecz</button>' +
      '<span class="kr-kropki">' + KROKI.map((_, i) => '<i' + (i <= krok ? ' class="on"' : '') + '></i>').join('') + '</span>' +
      '<button type="submit" class="glowny">' + (krok === KROKI.length - 1 ? 'Stwórz' : 'Dalej') + '</button></div>';
    document.getElementById('kr-wstecz').onclick = () => { krok--; rysuj(); };
    form.querySelectorAll('.kr-pismo').forEach(b => b.onclick = () => { d.pismo = b.dataset.pismo; form.querySelectorAll('.kr-pismo').forEach(x => x.classList.toggle('wybrane', x === b)); });
    form.querySelectorAll('.kr-um[data-um]').forEach(el => {
      const cb = el.querySelector('input'), sel = el.querySelector('select'), id = el.dataset.um;
      const zmien = () => { if (cb.checked) d.umiejetnosci[id] = +sel.value; else delete d.umiejetnosci[id]; el.classList.toggle('wybrane', cb.checked); };
      cb.onchange = zmien; sel.onchange = zmien;
    });
    if (krok === 3) sprawdzAdres();
    const pierwsze = form.querySelector('input[type=text],input[type=password]');
    if (pierwsze && matchMedia('(pointer:fine)').matches) pierwsze.focus();
  }

  let tAdres = 0;
  function sprawdzAdres() {
    clearTimeout(tAdres);
    const a = d.adres, info = document.getElementById('kr-wolny');
    if (!info) return;
    if (a === adresSprawdzony) return;
    adresWolny = false;
    if (!a) { info.textContent = 'Wpisz adres.'; return; }
    info.textContent = 'Sprawdzam…';
    tAdres = setTimeout(async () => {
      try {
        const r = await (await fetch(API + '?adres=' + encodeURIComponent(a), { cache: 'no-store' })).json();
        if (d.adres !== a) return;
        adresSprawdzony = a; adresWolny = r.wolny;
        info.textContent = r.wolny ? 'Wolny: ' + STRONA.replace(/^https?:\/\//, '') + a + '/' : r.tekst;
      } catch (e) { info.textContent = 'Nie udało się sprawdzić adresu.'; }
    }, 350);
  }

  form.addEventListener('input', e => {
    const t = e.target, n = t.name;
    if (!n || n === 'um' || n === 'un') return;
    if (n === 'podstawa') { d.podstawa = +t.value; return; }
    d[n] = t.type === 'number' ? +t.value : t.value;
    if (t.type === 'text' && n !== 'www') d.reczne[n] = true;
    t.classList.remove('zle');
    if (n === 'imie') {
      const [kogo, komu] = odmiana(d.imie);
      if (!d.reczne.kogo || !d.kogo) { d.kogo = kogo; form.elements.kogo.value = kogo; d.reczne.kogo = false; }
      if (!d.reczne.komu || !d.komu) { d.komu = komu; form.elements.komu.value = komu; d.reczne.komu = false; }
      if (!d.reczne.plec) { d.plec = /a$/i.test(d.imie.trim()) ? 'ona' : 'on'; form.querySelector('input[name=plec][value=' + d.plec + ']').checked = true; }
    }
    if (n === 'plec') d.reczne.plec = true;
    if (n === 'adres') { const s = t.value.toLowerCase(); if (s !== t.value) t.value = d.adres = s; sprawdzAdres(); }
  });
  form.addEventListener('change', e => { if (e.target.name === 'plec') { d.plec = e.target.value; d.reczne.plec = true; } });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const kom = form.querySelector('.kr-kom'), k = KROKI[krok];
    const bl = k.sprawdz && k.sprawdz();
    if (bl) { kom.textContent = bl[1]; const el = form.elements[bl[0]]; if (el) { el.classList.add('zle'); el.focus(); } return; }
    kom.textContent = '';
    if (krok < KROKI.length - 1) {
      krok++;
      if (krok === 3) {                                  // podpowiedzi adresu i nazwy z imienia
        if (!d.reczne.nazwa) d.nazwa = 'Myśloodsiewnia ' + (d.kogo || d.imie).trim();
        if (!d.reczne.adres) d.adres = slug(d.imie) || '';
      }
      rysuj();
      if (krok === 2 && !Object.keys(d.umiejetnosci).length) { /* bez wymuszania: zapiski wystarczą */ }
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(d.umiejetnosci, 'alchemia') && Object.prototype.hasOwnProperty.call(d.umiejetnosci, 'zielarstwo') && !kom.dataset.ostrzegl) {
      kom.dataset.ostrzegl = '1';
      kom.textContent = 'Ogród bez alchemii nie ma księgi rachunkowej, więc nie kupi nasion. Kliknij „Stwórz” jeszcze raz, jeśli tak ma być.';
      return;
    }
    const przycisk = form.querySelector('button[type=submit]');
    przycisk.disabled = true; przycisk.textContent = 'Mgła się zbiera…';
    const wy = Object.assign({}, d, { www: form.elements.www ? form.elements.www.value : '' });
    delete wy.reczne; delete wy.haslo2;
    let r;
    try {
      r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wy) })).json();
    } catch (err) { r = { ok: false, tekst: 'Mgła nie odpowiada. Spróbuj za chwilę.' }; }
    if (!r.ok) {
      przycisk.disabled = false; przycisk.textContent = 'Stwórz';
      kom.textContent = r.tekst || 'Coś poszło nie tak.';
      if (r.pole === 'adres') adresSprawdzony = '';
      if (r.pole && r.pole !== 'adres' && r.pole !== 'haslo') { krok = 0; rysuj(); form.querySelector('.kr-kom').textContent = r.tekst; }
      return;
    }
    przejdz(STRONA + r.adres + '/', d.nazwa);
  });

  /* przejście przez mgłę do nowej myśloodsiewni (rdzen.js po drugiej stronie wie o nim z sessionStorage) */
  function przejdz(url, napis) {
    try { sessionStorage.setItem('mprzejscie', JSON.stringify({ t: Date.now(), napis })); } catch (e) { /* tryb prywatny */ }
    const m = document.createElement('div');
    m.id = 'przejscie';
    m.innerHTML = [[-60, -45, 11], [55, -50, 13], [-55, 50, 12], [60, 45, 14], [0, -70, 15], [0, 70, 10], [-75, 0, 16], [75, 5, 12]]
      .map(([x, y, t], i) => '<div class="kleb" style="--x:' + x + 'vmax;--y:' + y + 'vmax;--dryf:' + t + 's;--opozn:-' + (i * 1.7) + 's"></div>').join('') + '<span class="cel"></span>';
    m.querySelector('.cel').textContent = napis;
    body.appendChild(m);
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 500 : 2600;
    m.style.setProperty('--ms', ms + 'ms'); void m.offsetWidth; m.classList.add('gesta');
    setTimeout(() => { location.href = url; }, ms + 150);
  }

  // przybycie przez mgłę ze strony głównej: mgła, która tam zgęstniała, tu rzednie
  try {
    const pr = JSON.parse(sessionStorage.getItem('mprzejscie') || 'null'); sessionStorage.removeItem('mprzejscie');
    if (pr && Date.now() - pr.t < 20000) {
      const m = document.createElement('div'); m.id = 'przejscie'; m.className = 'gesta od-razu';
      m.innerHTML = [[-60, -45, 11], [55, -50, 13], [-55, 50, 12], [60, 45, 14], [0, -70, 15], [0, 70, 10]]
        .map(([x, y, t], i) => '<div class="kleb" style="--x:' + x + 'vmax;--y:' + y + 'vmax;--dryf:' + t + 's;--opozn:-' + (i * 1.7) + 's"></div>').join('');
      body.appendChild(m);
      const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 500 : 3600;
      setTimeout(() => { m.style.setProperty('--ms', ms + 'ms'); m.classList.remove('od-razu'); void m.offsetWidth; m.classList.remove('gesta'); m.classList.add('rzednie');
        setTimeout(() => m.remove(), ms + 200); }, 350);
    }
  } catch (e) { /* tryb prywatny */ }

  fetch(API, { cache: 'no-store' }).then(r => r.json()).then(k => {
    K = k; d.pismo = K.pisma[0].id;
    // podgląd pism: wszystkie zestawy krojów naraz
    K.pisma.forEach(p => document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?' + esc(p.import) + '&display=swap">'));
    rysuj();
  }).catch(() => { form.innerHTML = '<h1>Nowa myśloodsiewnia</h1><p class="kr-krok">Mgła nie odpowiada. Strona wymaga serwera z PHP.</p>'; });
})();
