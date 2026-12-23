/* Mechanika ogrodu: pogoda, grządki z czarami i skrzynka z nasionami u trzech dostawców.
   Plik należy do pokoju (pokoj.json: "skrypt"), a z rdzenia korzysta tylko przez window.Mysl. Serwer: api/ogrod.php. */
(function () {
  'use strict';
  const { $, esc, w, modal, gracz, arkusz, zamknij, tresc, odswiez, api: adresApi, slowa: S } = window.Mysl;
  let okno = null, ostatni = null;
  async function api(akcja, d) {
    const r = await fetch(adresApi('ogrod.php'), {
      method: akcja ? 'POST' : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
      body: akcja ? JSON.stringify(Object.assign({ akcja, gracz }, d || {})) : undefined
    });
    const j = await r.json();
    if (j.blad === 'zbyt szybko') j.tekst = j.tekst || 'Spokojnie, w ogrodzie nic nie dzieje się tak szybko.';
    return j;
  }
  const liczba = (x, d = 1) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',').replace('-', '−');
  const st = x => liczba(x, 0) + '°C';

  /* Komunikat nad numerem strony (taki sam jak w alchemii) */
  let czasTostu = 0;
  function kom(t) {
    let e = $('#tost');
    if (!e) { e = document.createElement('div'); e.id = 'tost'; e.setAttribute('role', 'status'); $('#sheet').appendChild(e); }
    e.textContent = t || '';
    e.classList.toggle('on', !!t);
    clearTimeout(czasTostu);
    czasTostu = setTimeout(() => e.classList.remove('on'), 6000);
  }

  /* Niebo nad ogrodem: deszcz, śnieg, mgła albo noc na całej stronie pokoju */
  function niebo(p) {
    if (!p || !p.teraz) return;
    const t = p.teraz, b = document.body;
    b.classList.toggle('o-deszcz', /deszcz|mżawka|burza/.test(t.pada));
    b.classList.toggle('o-mzawka', t.pada === 'mżawka');
    b.classList.toggle('o-snieg', /snieg|śniegiem/.test(t.pada));
    b.classList.toggle('o-mgla', !!t.mgla);
    b.classList.toggle('o-noc', !!t.noc);
  }

  /* Wspólny szkielet okna: tytuł, opis i miejsce na treść; rysuj() odświeża się sam i tylko przy zmianie stanu */
  function okienko(o, rysujStan, wybierzSig) {
    okno = o; arkusz('ks'); kom('');
    w.innerHTML = '<h2>' + esc(o.e.tytul) + '</h2><div class="tekst"></div><div id="tr"></div><button id="x">Zamknij</button>';
    $('#x').onclick = zamknij; modal.classList.add('on');
    tresc(o.e, w.querySelector('.tekst'));
    let ost = '';
    const rysuj = async force => {
      let s;
      try { s = await api(); } catch (err) { kom('Wiatr porwał kartkę.'); return; }
      if (!s || !s.grzadki || okno !== o) return;
      ostatni = s; niebo(s.pogoda);
      const sig = JSON.stringify(wybierzSig(s));
      if (!force && sig === ost) return;
      ost = sig;
      rysujStan(s, $('#tr'), akcja);
    };
    const akcja = async (a, d) => {
      try {
        const r = await api(a, d); kom(r.tekst || '');
        if (r.stan) { ostatni = r.stan; ost = JSON.stringify(wybierzSig(r.stan)); rysujStan(r.stan, $('#tr'), akcja); }
      } catch (err) { kom('Wiatr porwał kartkę.'); }
      odswiez();
    };
    rysuj(true);
    // kartka obrócona na poziom albo z powrotem: przerysuj od razu (plan w stylu "sad" zmienia ułożenie)
    const obrot = () => { if (modal.classList.contains('on') && okno === o && ostatni) { ost = JSON.stringify(wybierzSig(ostatni)); rysujStan(ostatni, $('#tr'), akcja); } };
    document.addEventListener('mysl:obrot', obrot);
    const id = setInterval(() => {
      if (!modal.classList.contains('on') || okno !== o) { document.removeEventListener('mysl:obrot', obrot); return clearInterval(id); }
      rysuj(false);
    }, 4000);
  }

  /* --- Termometr i barometr ----------------------------------------------------------------- */
  function otworzPogode(o) {
    okienko(o, (s, el) => {
      const p = s.pogoda, t = p.teraz, d = p.dzis;
      el.innerHTML = '<div class="termo"><b>' + esc(t.temp_t) + '</b><span>' + esc(t.opis) + '</span></div>' +
        '<p class="dim">' + esc(t.wiatr_t) + '</p>' +
        '<p>Dziś od ' + st(d.tmin) + ' do ' + st(d.tmax) + ': ' + esc(d.opis) + '.<br>Słońce wschodzi o ' + esc(d.wschod) + ', zachodzi o ' + esc(d.zachod) + '.</p>' +
        '<p>Ziemia: <b>' + esc(d.ziemia) + '</b>' + (d.snieg_cm > 0 ? ', śniegu ' + d.snieg_cm + ' cm' : '') + '.</p>' +
        '<p class="baro"><i>' + esc(p.zapowiedz) + '</i></p>' +
        (s.oslona_do ? '<p class="dim">Nad grządkami wisi osłona przed przymrozkiem.</p>' : '') +
        S('<p class="grupa">Ostatnie dni (zapiski Henryka)</p><table class="dni">') + p.ostatnie.map(x =>
          '<tr><td>' + new Date(x.data + 'T12:00').toLocaleDateString('pl', { weekday: 'short', day: 'numeric', month: 'short' }) + '</td><td>' + st(x.tmin) + ' / ' + st(x.tmax) + '</td><td>' + esc(x.opis) + '</td></tr>').join('') + '</table>';
    }, s => [s.pogoda, s.oslona_do]);
  }

  /* --- Grządki ------------------------------------------------------------------------------ */
  let wybor = null;            // {g: id grządki} albo {m: numer wolnego miejsca}
  /* Plan działki rysowany piórem po pergaminie. Jednostką jest metr. Każda kreska ma własne ziarno
     (z numeru miejsca, nazwy domu, drzewa…), więc żadna grządka nie jest idealnie prosta, ale ta sama
     zawsze wygląda tak samo, także po odświeżeniu. Akwarelowa plama pod obrysem mówi, co się dzieje na grządce.
     Otoczenie działki ma kilka stylów (ogrod.json: "plan"); grządki we wszystkich rysuje się tak samo:
       "ulica" (domyślny, Henryk): ulica i furtka w zachodnim płocie, ścieżka wzdłuż domu, trawa wszędzie dookoła;
       "sad" (Artemida): furtka od północy, żywopłot wokół obszaru grządek, drzewa na trawniku; plan obraca się
              razem z kartką położoną na poziom. */
  const WODA = { pusta: ['#8a5a2b', .22], rosnie: ['#55792a', .3], do_zbioru: ['#c08a1e', .5], martwa: ['#6d6458', .32], czar: ['#7d5aa8', .45] };
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rnd(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const ziarnoZ = pre => k => rnd(hash(pre + k));   // każdy styl planu ma własne ziarno
  const n2 = x => Math.round(x * 100) / 100;
  // Kreska od A do B (bez "M"): co ok. 2,5 m punkt lekko zbaczający w bok, połączony łukiem.
  function kreska(q, x0, y0, x1, y1, amp) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const n = Math.max(1, Math.min(8, Math.round(L / 2.5)));
    let d = '', px = x0, py = y0;
    for (let i = 1; i <= n; i++) {
      const t = i / n, bok = i < n ? (q() - .5) * amp : 0, luk = (q() - .5) * 2 * amp;
      const x = x0 + dx * t + nx * bok, y = y0 + dy * t + ny * bok;
      d += 'Q' + n2((px + x) / 2 + nx * luk) + ' ' + n2((py + y) / 2 + ny * luk) + ' ' + n2(x) + ' ' + n2(y);
      px = x; py = y;
    }
    return d;
  }
  const kres = (q, x0, y0, x1, y1, amp) => 'M' + n2(x0) + ' ' + n2(y0) + kreska(q, x0, y0, x1, y1, amp);
  function czworokat(q, x, y, w, h, amp) {
    const j = () => (q() - .5) * amp * 1.4;
    const p = [[x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()]];
    let d = 'M' + n2(p[0][0]) + ' ' + n2(p[0][1]);
    for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; d += kreska(q, a[0], a[1], b[0], b[1], amp); }
    return d + 'Z';
  }
  // Obrys z czterech osobnych pociągnięć, które wychodzą trochę za narożniki, jak przy rysowaniu pod linijkę.
  function obrys(q, x, y, w, h, amp, wyjscie) {
    const o = () => wyjscie * (.4 + q() * .8), j = () => (q() - .5) * amp;
    return kres(q, x - o(), y + j(), x + w + o(), y + j(), amp) + kres(q, x + w + j(), y - o(), x + w + j(), y + h + o(), amp) +
      kres(q, x + w + o(), y + h + j(), x - o(), y + h + j(), amp) + kres(q, x + j(), y + h + o(), x + j(), y - o(), amp);
  }
  function petla(q, cx, cy, rx, ry, obroty, drzenie) {
    const a0 = q() * 6.283, n = Math.round(18 * obroty), pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + i / n * obroty * 6.283, k = 1 + (q() - .5) * drzenie;
      pts.push(n2(cx + Math.cos(a) * rx * k) + ' ' + n2(cy + Math.sin(a) * ry * k));
    }
    return 'M' + pts.join('L');
  }
  function roslinka(q, x, y, s, kwiat) {
    const b = (q() - .5) * s * .3, t = n2(y - s);
    const d = 'M' + n2(x) + ' ' + n2(y) + 'Q' + n2(x + b) + ' ' + n2(y - s / 2) + ' ' + n2(x + b / 2) + ' ' + t +
      'M' + n2(x + b / 3) + ' ' + n2(y - s * .35) + 'q' + n2(-s * .45) + ' ' + n2(-s * .05) + ' ' + n2(-s * .5) + ' ' + n2(-s * .4) +
      'M' + n2(x + b / 2) + ' ' + n2(y - s * .55) + 'q' + n2(s * .45) + ' ' + n2(-s * .02) + ' ' + n2(s * .45) + ' ' + n2(-s * .38);
    return [d, kwiat ? [n2(x + b / 2), t] : null];
  }
  /* Każdy gatunek ma swój pokrój i kolor: [kolor łodyg i liści, kolor kwiatu, funkcja rysująca kępkę]. */
  const L = (x1, y1, x2, y2) => 'M' + n2(x1) + ' ' + n2(y1) + 'L' + n2(x2) + ' ' + n2(y2);
  const Q = (x1, y1, cx, cy, x2, y2) => 'M' + n2(x1) + ' ' + n2(y1) + 'Q' + n2(cx) + ' ' + n2(cy) + ' ' + n2(x2) + ' ' + n2(y2);
  const PIERZASTA = (q, x, y, s, n, dl) => {           // łodyga z krótkimi listkami na zmianę (bylica, koper)
    const b = (q() - .5) * s * .2; let d = Q(x, y, x + b, y - s / 2, x + b / 2, y - s);
    for (let i = 1; i <= n; i++) { const t = i / (n + 1), sx = x + b * t * .7, sy = y - s * t, st = i % 2 ? 1 : -1; d += L(sx, sy, sx + st * dl * s * (1 - t * .5), sy - dl * s * .5); }
    return d;
  };
  const POKROJ = {
    bylica: ['#6c7660', '#b8a650', (q, x, y, s) => PIERZASTA(q, x, y, s * 1.15, 7, .22) + PIERZASTA(q, x + .12, y, s * .8, 5, .18)],
    ruta: ['#4d7468', '#c9b23a', (q, x, y, s) => { let d = ''; for (let i = 0; i < 5; i++) { const a = -2.5 + i * .5, r = s * .32; d += 'M' + n2(x) + ' ' + n2(y) + 'q' + n2(Math.cos(a) * r * 1.3) + ' ' + n2(Math.sin(a) * r * 1.3) + ' ' + n2(Math.cos(a) * r * 1.6) + ' ' + n2(Math.sin(a) * r * 1.6) + 'a' + n2(r * .25) + ' ' + n2(r * .25) + ' 0 1 1 .001 0'; } return d; }],
    kozlek: ['#3f5a2c', '#d8a0b4', (q, x, y, s) => { const t = y - s * 1.2; let d = L(x, y, x, t); for (let i = 0; i < 3; i++) { const yy = y - s * (.25 + i * .2); d += L(x, yy, x - s * .28, yy - s * .08) + L(x, yy, x + s * .28, yy - s * .08); } for (let i = -2; i <= 2; i++) d += L(x, t, x + i * s * .09, t - s * .12); return d; }],
    mak: ['#7b8a6c', '#b3261a', (q, x, y, s) => { const b = (q() - .5) * s * .4; return Q(x, y, x + b, y - s * .6, x + b * .6, y - s * 1.1) + Q(x, y - s * .1, x - s * .3, y - s * .2, x - s * .35, y - s * .45) + Q(x, y - s * .15, x + s * .3, y - s * .25, x + s * .3, y - s * .5); }],
    koper: ['#5d7d2c', '#d1aa2a', (q, x, y, s) => { const t = y - s * 1.25; let d = PIERZASTA(q, x, y, s * 1.25, 4, .3); for (let i = -3; i <= 3; i++) d += L(x, t, x + i * s * .1, t - s * .18 + Math.abs(i) * s * .03); return d; }],
    czosnek: ['#557552', '#e0d8c8', (q, x, y, s) => { let d = ''; for (let i = -2; i <= 2; i++) d += Q(x, y, x + i * s * .12, y - s * .5, x + i * s * .3, y - s * .9); return d; }],
    cebula: ['#6a8c62', '#e8e0c8', (q, x, y, s) => { let d = 'M' + n2(x - s * .14) + ' ' + n2(y) + 'a' + n2(s * .14) + ' ' + n2(s * .11) + ' 0 1 0 ' + n2(s * .28) + ' 0a' + n2(s * .14) + ' ' + n2(s * .11) + ' 0 1 0 ' + n2(-s * .28) + ' 0'; for (let i = -1; i <= 1; i++) d += L(x + i * s * .05, y - s * .1, x + i * s * .16, y - s * 1.05); return d; }],
    burak: ['#3e5c22', '#8a1f33', (q, x, y, s) => { let d = ''; for (let i = -2; i <= 2; i++) { const a = -1.57 + i * .45, ex = x + Math.cos(a) * s * .75, ey = y + Math.sin(a) * s * .75; d += Q(x, y, (x + ex) / 2 + s * .12, (y + ey) / 2, ex, ey) + Q(x, y, (x + ex) / 2 - s * .12, (y + ey) / 2, ex, ey); } return d; }],
  };
  const OGONKI_BURAKA = (x, y, s) => { let d = ''; for (let i = -2; i <= 2; i++) { const a = -1.57 + i * .45; d += L(x, y, x + Math.cos(a) * s * .5, y + Math.sin(a) * s * .5); } return d; };
  function kepka(q, x, y, r) {      // kępka trawy; r: [odstęp źdźbeł, wychylenie, rozrzut, wysokość, zmienność wysokości]
    let d = '';
    for (let i = 0; i < 3; i++) { const bx = x + i * r[0]; d += 'M' + n2(bx) + ' ' + n2(y) + 'q' + n2((q() - .3) * r[1]) + ' ' + n2(-r[1]) + ' ' + n2((q() - .5) * r[2]) + ' ' + n2(-r[3] - q() * r[4]); }
    return d;
  }
  function planUlica(s) {
    const ziarno = ziarnoZ('ogrod-h:'), trawa = (q, x, y) => kepka(q, x, y, [.2, .18, .25, .3, .2]);
    const D = s.dzialka, zaj = {}, dom = D.zabudowa[0];
    s.grzadki.forEach(g => { zaj[g.miejsce] = g; });
    // furtka: z ogrod.json ("furtka": {"bok": "zachod", "y": …}); bez ustawienia od zachodu, tuż pod domem
    const F = D.furtka || { bok: 'zachod', y: dom ? dom.y + dom.szer + 1.2 : D.szer / 2 };
    const fy = Number(F.y), fs = .9;                             // środek i pół szerokości furtki
    const napis = (x, y, k, t, obrot) => '<text x="' + n2(x) + '" y="' + n2(y) + '" class="' + k + '"' + (obrot ? ' transform="rotate(' + obrot + ' ' + n2(x) + ' ' + n2(y) + ')"' : '') + '>' + esc(t) + '</text>';
    const vb = [-3.4, -1.3, D.dl + 4.8, D.szer + 6];
    let tlo = '', tusz = '', cienki = '', grz = '', napisy = '', zazn = '';
    // ulica za zachodnim płotem: krawężnik i kocie łby
    let q = ziarno('ulica');
    cienki += kres(q, -1.9, -1, -1.9, D.szer + 1, .1);
    for (let i = 0; i < 70; i++) { const x = -3.1 + q() * 1, y = -.8 + q() * (D.szer + 1.6); cienki += petla(q, x, y, .13, .1, 1, .3); }
    napisy += '<rect class="tlo-napisu" x="-3.05" y="' + n2(D.szer * .72 - 1.3) + '" width=".85" height="2.6" rx=".25"/>' + napis(-2.4, D.szer * .72, 'maly', 'ulica', -90);
    // płot z przerwą na furtkę i sztachety co półtora metra (od zewnątrz)
    q = ziarno('plot');
    tusz += kres(q, -.3, 0, D.dl + .4, 0, .12) + kres(q, D.dl, -.4, D.dl, D.szer + .3, .12) + kres(q, D.dl + .3, D.szer, -.4, D.szer, .12) +
      kres(q, 0, D.szer + .4, 0, fy + fs, .12) + kres(q, 0, fy - fs, 0, -.3, .12);
    for (let x = 1.5; x < D.dl; x += 1.5) cienki += kres(q, x, 0, x + (q() - .5) * .1, -.4, .02) + kres(q, x, D.szer, x + (q() - .5) * .1, D.szer + .4, .02);
    for (let y = 1.5; y < D.szer; y += 1.5) { if (Math.abs(y - fy) < fs + .4) continue; cienki += kres(q, 0, y, -.4, y + (q() - .5) * .1, .02) + kres(q, D.dl, y, D.dl + .4, y + (q() - .5) * .1, .02); }
    tusz += 'M0 ' + n2(fy - fs) + 'a' + n2(fs * 2) + ' ' + n2(fs * 2) + ' 0 0 1 ' + n2(fs * 2 * .7) + ' ' + n2(fs * 2 * .7);   // skrzydło furtki otwarte do środka
    cienki += 'M0 ' + n2(fy - fs) + 'l' + n2(fs * 2 * .7) + ' ' + n2(fs * 2 * .7);
    napisy += '<rect class="tlo-napisu" x="-1.75" y="' + n2(fy - 1.35) + '" width=".8" height="2.7" rx=".25"/>' + napis(-1.15, fy, 'maly', 'furtka', -90);
    // dom: kreskowany, z liniami dachu i drzwiami od południa
    D.zabudowa.forEach(z => {
      q = ziarno('dom:' + z.nazwa);
      tlo += '<path d="' + czworokat(q, z.x, z.y, z.dl, z.szer, .15) + '" fill="url(#ogrh-kreski)" stroke="none"/>';
      tusz += obrys(q, z.x, z.y, z.dl, z.szer, .12, .35) + obrys(q, z.x + .08, z.y + .06, z.dl - .1, z.szer - .1, .1, .1);
      const r = Math.min(z.dl, z.szer) * .3, cx = z.x + z.dl / 2, cy = z.y + z.szer / 2;
      cienki += kres(q, z.x, z.y, cx - (z.dl / 2 - r), cy, .08) + kres(q, z.x, z.y + z.szer, cx - (z.dl / 2 - r), cy, .08) +
        kres(q, z.x + z.dl, z.y, cx + (z.dl / 2 - r), cy, .08) + kres(q, z.x + z.dl, z.y + z.szer, cx + (z.dl / 2 - r), cy, .08) +
        kres(q, cx - (z.dl / 2 - r), cy, cx + (z.dl / 2 - r), cy, .06);
      napisy += '<rect class="tlo-napisu" x="' + n2(cx - 1.4) + '" y="' + n2(cy - .85) + '" width="2.8" height="1.25" rx=".3"/>' + napis(cx, cy + .1, 'sredni', z.nazwa.toLowerCase());
    });
    // ścieżka od furtki wzdłuż południowej ściany domu do grządek, z drzwiami po drodze
    const sx = dom ? dom.x + dom.dl + .4 : 6, dz = dom ? dom.x + dom.dl * .6 : 4;
    q = ziarno('sciezki');
    cienki += kres(q, .3, fy - .6, sx, fy - .6, .1) + kres(q, .3, fy + .6, sx, fy + .6, .1);
    if (dom && fy - .6 > dom.y + dom.szer) cienki += kres(q, dz - .5, dom.y + dom.szer, dz - .5, fy - .6, .05) + kres(q, dz + .5, dom.y + dom.szer, dz + .5, fy - .6, .05);
    for (let x = .9; x < sx - .3; x += .9) cienki += 'M' + n2(x + (q() - .5) * .2) + ' ' + n2(fy + (q() - .5) * .5) + 'h.01';   // żwir
    // trawa wszędzie tam, gdzie nie ma grządki, domu ani ścieżki
    const zajete = (x, y) => D.miejsca.some(m => x > m.x - .25 && x < m.x + m.dl + .1 && y > m.y - .1 && y < m.y + m.szer + .45) ||
      D.zabudowa.some(z => x > z.x - .3 && x < z.x + z.dl + .2 && y > z.y - .2 && y < z.y + z.szer + .5) || (x < sx + .3 && Math.abs(y - fy) < .9);
    q = ziarno('trawa');
    for (let i = 0; i < 520; i++) { const x = .3 + q() * (D.dl - .9), y = .7 + q() * (D.szer - 1); if (!zajete(x, y)) cienki += trawa(q, x, y); }
    // grządki i wolne miejsca
    D.miejsca.forEach((m, i) => {
      const g = zaj[i], wyb = wybor && ((g && wybor.g === g.id) || (!g && wybor.m === i));
      q = ziarno('m' + i + (g ? ':' + g.id : ''));
      const traf = '<rect x="' + n2(m.x - .25) + '" y="' + n2(m.y - .3) + '" width="' + n2(m.dl + .5) + '" height="' + n2(m.szer + .6) + '" fill="transparent"/>';
      if (wyb) { const qz = ziarno('wyb' + i); zazn += petla(qz, m.x + m.dl / 2, m.y + m.szer / 2, m.dl / 2 + .6, m.szer / 2 + .6, 1.25, .1); }
      if (!g) {
        grz += '<g class="miejsce" data-m="' + i + '"><title>wolne miejsce</title>' + traf + '<path class="olowek" d="' + obrys(q, m.x, m.y, m.dl, m.szer, .08, .05) + '"/></g>';
        return;
      }
      const stan = g.czar ? 'czar' : g.stan, r = g.roslina, [kol, op0] = WODA[stan] || WODA.pusta;
      const op = stan === 'rosnie' ? op0 + .3 * (r.postep || 0) : op0;
      let d = '', kropki = '', nasiona = '', ros = '', ogonki = '';
      const pk = r && POKROJ[r.gatunek];
      if (stan === 'pusta' || (r && r.faza === 'posiane')) for (let k = 1; k < 4; k++) d += kres(q, m.x + m.dl * k / 4, m.y + .4, m.x + m.dl * k / 4, m.y + m.szer - .4, .05);
      if (r && r.faza === 'posiane') for (let y = m.y + .6; y < m.y + m.szer - .4; y += .45) nasiona += 'M' + n2(m.x + m.dl / 2 + (q() - .5) * .1) + ' ' + n2(y) + 'h.01';
      if (r && !r.martwa && r.faza !== 'posiane') {
        const sz = .45 + .5 * Math.min(1, r.postep || 0);
        for (let k = 0; k < 3; k++) {
          const px = m.x + m.dl / 2 + (q() - .5) * .3, py = m.y + m.szer * (k + .85) / 3.1;
          if (pk) {                                                        // gatunek znany: własny pokrój, kolor i kwiat
            ros += pk[2](q, px, py, sz);
            if (r.gatunek === 'burak') ogonki += OGONKI_BURAKA(px, py, sz);
            if (stan === 'do_zbioru') kropki += 'M' + n2(px) + ' ' + n2(py - sz * (r.gatunek === 'cebula' || r.gatunek === 'burak' ? .1 : 1.2)) + 'h.01';
            continue;
          }
          const [p, kw] = roslinka(q, px, py, sz, stan === 'do_zbioru');
          d += p; if (kw) kropki += 'M' + kw[0] + ' ' + kw[1] + 'h.01';
        }
      }
      if (r && r.martwa) d += kres(q, m.x + .1, m.y + 1, m.x + m.dl - .1, m.y + m.szer - 1, .1) + kres(q, m.x + m.dl - .1, m.y + 1, m.x + .1, m.y + m.szer - 1, .1);
      if (g.chwasty > 0.3) for (let k = 0; k < Math.round(g.chwasty * 7); k++) {
        const x = m.x + .15 + q() * (m.dl - .4), y = m.y + .3 + q() * (m.szer - .5);
        d += 'M' + n2(x) + ' ' + n2(y) + 'c.1 -.25 .3 -.25 .25 0s-.15 .15 -.05 .1';
      }
      const dq = ziarno('plama' + i);
      grz += '<g class="grz ' + stan + '" data-g="' + esc(g.id) + '"><title>' + esc(r ? r.nazwa + ': ' + r.faza_t : (g.czar ? g.stan : 'pusta grządka')) + '</title>' + traf +
        '<path class="plama" d="' + czworokat(dq, m.x + (dq() - .5) * .2, m.y + (dq() - .5) * .3, m.dl, m.szer, .12) + '" fill="' + kol + '" fill-opacity="' + n2(op) + '"/>' +
        '<path class="obrys" d="' + obrys(q, m.x, m.y, m.dl, m.szer, .08, .12) + '"/>' +
        (d ? '<path class="detal" d="' + d + '"/>' : '') +
        (ros ? '<path class="ros" d="' + ros + '" style="stroke:' + pk[0] + '"/>' : '') + (ogonki ? '<path class="ros ogonki" d="' + ogonki + '" style="stroke:' + pk[1] + '"/>' : '') +
        (kropki ? '<path class="kropki" d="' + kropki + '"' + (pk ? ' style="stroke:' + pk[1] + '"' : '') + '/>' : '') + (nasiona ? '<path class="nasiona" d="' + nasiona + '"/>' : '') + '</g>';
    });
    // pod płotem: tytuł, podziałka 10 m i strzałka północy
    const ly = D.szer + 2.4;
    napisy += napis(D.dl / 2, ly + .2, 'duzy', 'Ogród') + napis(D.dl / 2, ly + 1.5, 'maly', D.dl + ' × ' + D.szer + ' m');
    q = ziarno('podzialka');
    const px = D.dl - 14;
    tusz += kres(q, px, ly, px + 10, ly, .04);
    for (let k = 0; k <= 10; k += 5) cienki += kres(q, px + k, ly - .35, px + k, ly + .35, .02);
    napisy += napis(px + 5, ly + 1.3, 'maly', '10 m');
    const nx = D.dl - 1.5;
    tusz += kres(q, nx, ly + 1.4, nx, ly - 1.2, .05) + 'M' + n2(nx - .45) + ' ' + n2(ly - .4) + 'L' + n2(nx) + ' ' + n2(ly - 1.4) + 'L' + n2(nx + .45) + ' ' + n2(ly - .4);
    napisy += napis(nx - 1, ly - .5, 'sredni', 'N');
    if (s.oslona_do) napisy += napis(D.dl / 2 + 5, -.4, 'maly', 'nad grządkami osłona przed przymrozkiem');
    return '<svg class="plan" viewBox="' + vb.join(' ') + '" style="aspect-ratio:' + n2(vb[2]) + '/' + n2(vb[3]) + '" role="img" aria-label="Plan działki">' +
      '<defs><filter id="ogrh-pioro" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="' + (hash('pioro-h') % 97) + '" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale=".12" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      '<pattern id="ogrh-kreski" width=".5" height=".5" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 .25h.5" stroke="#2b1d10" stroke-width=".05" stroke-opacity=".55"/></pattern></defs>' +
      '<g filter="url(#ogrh-pioro)">' + tlo + '<path class="cienki" d="' + cienki + '"/><path class="tusz" d="' + tusz + '"/>' + grz +
      (zazn ? '<path class="zazn" d="' + zazn + '"/>' : '') + '</g>' + napisy + '</svg>';
  }
  function planSad(s) {
    const ziarno = ziarnoZ('ogrod:'), trawa = (q, x, y) => kepka(q, x, y, [.22, .2, .3, .35, .25]);
    const D = s.dzialka, zaj = {}, ob = D.obszar || { x: 0, y: 0, dl: D.dl, szer: D.szer };
    s.grzadki.forEach(g => { zaj[g.miejsce] = g; });
    const dom = D.zabudowa[0], furtkaX = dom ? dom.x + dom.dl / 2 : D.dl / 2;
    // Kartka obrócona na poziom (przycisk w rogu kartki na komputerze): plan obraca się o ćwierć obrotu w lewo,
    // napisy zostają proste. P() przelicza punkt planu na miejsce na obróconej kartce.
    const poziom = !!(window.Mysl.poziom && window.Mysl.poziom());
    const P = (x, y) => poziom ? [y, D.dl - x] : [x, y];
    const napis = (x, y, k, t, wzdluz) => {
      const [X, Y] = P(x, y);
      return '<text x="' + n2(X) + '" y="' + n2(Y) + '" class="' + k + '"' + (poziom && wzdluz ? ' transform="rotate(-90 ' + n2(X) + ' ' + n2(Y) + ')"' : '') + '>' + esc(t) + '</text>';
    };
    const vb = poziom ? [-3, -2.2, D.szer + 5, D.dl + 4.4] : [-2.2, -3, D.dl + 4.4, D.szer + 5];
    let tlo = '', tusz = '', cienki = '', grz = '', napisy = '', zazn = '';
    // płot z furtką: obrys w czterech pociągnięciach, z przerwą na furtkę, i sztachety co półtora metra
    let q = ziarno('plot');
    tusz += kres(q, -.3, 0, furtkaX - 1.1, 0, .12) + kres(q, furtkaX + 1.1, 0, D.dl + .4, 0, .12) +
      kres(q, D.dl, -.4, D.dl, D.szer + .3, .12) + kres(q, D.dl + .3, D.szer, -.4, D.szer, .12) + kres(q, 0, D.szer + .4, 0, -.3, .12);
    for (let x = 1.5; x < D.dl; x += 1.5) { if (Math.abs(x - furtkaX) < 1.3) continue; cienki += kres(q, x, 0, x + (q() - .5) * .1, -.4, .02) + kres(q, x, D.szer, x + (q() - .5) * .1, D.szer + .4, .02); }
    for (let y = 1.5; y < D.szer; y += 1.5) cienki += kres(q, 0, y, -.4, y + (q() - .5) * .1, .02) + kres(q, D.dl, y, D.dl + .4, y + (q() - .5) * .1, .02);
    tusz += 'M' + n2(furtkaX - 1.1) + ' 0' + 'a2.2 2.2 0 0 1 2.2 0';     // skrzydło furtki
    cienki += 'M' + n2(furtkaX - 1.1) + ' 0q1.1 1.4 2.2 0';
    napisy += napis(furtkaX, -1.1, 'maly', 'furtka', true);
    // dom: kreskowany, z liniami dachu
    D.zabudowa.forEach(z => {
      q = ziarno('dom:' + z.nazwa);
      tlo += '<path d="' + czworokat(q, z.x, z.y, z.dl, z.szer, .15) + '" fill="url(#ogr-kreski)" stroke="none"/>';
      tusz += obrys(q, z.x, z.y, z.dl, z.szer, .12, .35) + obrys(q, z.x + .08, z.y + .06, z.dl - .1, z.szer - .1, .1, .1);
      const r = Math.min(z.dl, z.szer) * .3, cx = z.x + z.dl / 2, cy = z.y + z.szer / 2;
      cienki += kres(q, z.x, z.y, cx - (z.dl / 2 - r), cy, .08) + kres(q, z.x, z.y + z.szer, cx - (z.dl / 2 - r), cy, .08) +
        kres(q, z.x + z.dl, z.y, cx + (z.dl / 2 - r), cy, .08) + kres(q, z.x + z.dl, z.y + z.szer, cx + (z.dl / 2 - r), cy, .08) +
        kres(q, cx - (z.dl / 2 - r), cy, cx + (z.dl / 2 - r), cy, .06);
      napisy += napis(cx, z.y - .8, 'sredni', z.nazwa, true);
      // ścieżki: od furtki do domu i od domu do grządek
      q = ziarno('sciezki');
      cienki += kres(q, furtkaX - .7, .3, furtkaX - .7, z.y - .2, .12) + kres(q, furtkaX + .7, .3, furtkaX + .7, z.y - .2, .12);
      if (ob.x > z.x + z.dl) cienki += kres(q, z.x + z.dl + .2, cy - .7, ob.x, cy - .7, .12) + kres(q, z.x + z.dl + .2, cy + .7, ob.x, cy + .7, .12);
    });
    // granica obszaru grządek: rządek kropek jak niski żywopłot z bukszpanu
    if (ob.x > 0) { q = ziarno('zywoplot'); for (let y = 1; y < D.szer - .5; y += 1.1) if (!(dom && Math.abs(y - (dom.y + dom.szer / 2)) < 1)) cienki += petla(q, ob.x + (q() - .5) * .2, y, .35, .4, 1.1, .35); }
    // trawnik i drzewa poza obszarem grządek
    const wolne = (x, y, r) => !(x + r > ob.x - .8 && x - r < ob.x + ob.dl && y + r > ob.y && y - r < ob.y + ob.szer) &&
      !D.zabudowa.some(z => x + r > z.x - 1.5 && x - r < z.x + z.dl + 1.5 && y + r > z.y - 1.5 && y - r < z.y + z.szer + 1.5) &&
      Math.abs(x - furtkaX) > r + 1 && !(y > D.szer - 16 && x < 20);
    q = ziarno('drzewa'); const drzewa = [];
    for (let i = 0; i < 80 && drzewa.length < 7; i++) {
      const r = 1.4 + q() * 1.2, x = 1 + r + q() * (D.dl - 2 - 2 * r), y = 1 + r + q() * (D.szer - 2 - 2 * r);
      if (!wolne(x, y, r) || drzewa.some(t => Math.hypot(t[0] - x, t[1] - y) < t[2] + r + 2.5)) continue;
      drzewa.push([x, y, r]);
      tlo += '<path d="' + petla(q, x + .2, y + .2, r, r * .95, 1, .18) + 'Z" fill="#55792a" fill-opacity=".18" stroke="none"/>';
      tusz += petla(q, x, y, r, r * .95, 1.6, .22);
      cienki += 'M' + n2(x - .15) + ' ' + n2(y) + 'l.3 0M' + n2(x) + ' ' + n2(y - .15) + 'l0 .3';
    }
    q = ziarno('trawa');
    for (let i = 0; i < 260; i++) { const x = .6 + q() * (D.dl - 1.4), y = 1 + q() * (D.szer - 1.6); if (wolne(x, y, .3)) cienki += trawa(q, x, y); }
    // grządki i wolne miejsca
    D.miejsca.forEach((m, i) => {
      const g = zaj[i], wyb = wybor && ((g && wybor.g === g.id) || (!g && wybor.m === i));
      q = ziarno('m' + i + (g ? ':' + g.id : ''));
      const traf = '<rect x="' + n2(m.x - .25) + '" y="' + n2(m.y - .4) + '" width="' + n2(m.dl + .5) + '" height="' + n2(m.szer + .8) + '" fill="transparent"/>';
      if (wyb) { const qz = ziarno('wyb' + i); zazn += petla(qz, m.x + m.dl / 2, m.y + m.szer / 2, m.dl / 2 + .9, m.szer / 2 + .9, 1.25, .12); }
      if (!g) {
        grz += '<g class="miejsce" data-m="' + i + '"><title>wolne miejsce</title>' + traf +
          '<path class="olowek" d="' + obrys(q, m.x, m.y, m.dl, m.szer, .08, .05) + '"/></g>';
        return;
      }
      const stan = g.czar ? 'czar' : g.stan, r = g.roslina, [kol, op0] = WODA[stan] || WODA.pusta;
      const op = stan === 'rosnie' ? op0 + .3 * (r.postep || 0) : op0;
      let d = '', kropki = '', nasiona = '', ros = '', ogonki = '';
      const pk = r && POKROJ[r.gatunek];
      // bruzdy na pustej albo świeżo obsianej ziemi
      if (stan === 'pusta' || (r && r.faza === 'posiane')) for (let k = 1; k < 4; k++) d += kres(q, m.x + m.dl * k / 4, m.y + .4, m.x + m.dl * k / 4, m.y + m.szer - .4, .05);
      if (r && r.faza === 'posiane') for (let y = m.y + .6; y < m.y + m.szer - .4; y += .45) nasiona += 'M' + n2(m.x + m.dl / 2 + (q() - .5) * .1) + ' ' + n2(y) + 'h.01';
      if (r && !r.martwa && r.faza !== 'posiane') {
        const sz = .45 + .5 * Math.min(1, r.postep || 0);
        for (let k = 0; k < 3; k++) {
          const px = m.x + m.dl / 2 + (q() - .5) * .3, py = m.y + m.szer * (k + .85) / 3.1;
          if (pk) {                                                        // gatunek znany: własny pokrój, kolor i kwiat
            ros += pk[2](q, px, py, sz);
            if (r.gatunek === 'burak') ogonki += OGONKI_BURAKA(px, py, sz);
            if (stan === 'do_zbioru') kropki += 'M' + n2(px) + ' ' + n2(py - sz * (r.gatunek === 'cebula' || r.gatunek === 'burak' ? .1 : 1.2)) + 'h.01';
            continue;
          }
          const [p, kw] = roslinka(q, px, py, sz, stan === 'do_zbioru');
          d += p; if (kw) kropki += 'M' + kw[0] + ' ' + kw[1] + 'h.01';
        }
      }
      if (r && r.martwa) d += kres(q, m.x + .1, m.y + 1, m.x + m.dl - .1, m.y + m.szer - 1, .1) + kres(q, m.x + m.dl - .1, m.y + 1, m.x + .1, m.y + m.szer - 1, .1);
      // chwasty: zawijasy, tym więcej, im bardziej zarosło
      if (g.chwasty > 0.3) for (let k = 0; k < Math.round(g.chwasty * 7); k++) {
        const x = m.x + .15 + q() * (m.dl - .4), y = m.y + .3 + q() * (m.szer - .5);
        d += 'M' + n2(x) + ' ' + n2(y) + 'c.1 -.25 .3 -.25 .25 0s-.15 .15 -.05 .1';
      }
      const dq = ziarno('plama' + i);
      grz += '<g class="grz ' + stan + '" data-g="' + esc(g.id) + '"><title>' + esc(r ? r.nazwa + ': ' + r.faza_t : (g.czar ? g.stan : 'pusta grządka')) + '</title>' + traf +
        '<path class="plama" d="' + czworokat(dq, m.x + (dq() - .5) * .2, m.y + (dq() - .5) * .3, m.dl, m.szer, .12) + '" fill="' + kol + '" fill-opacity="' + n2(op) + '"/>' +
        '<path class="obrys" d="' + obrys(q, m.x, m.y, m.dl, m.szer, .08, .12) + '"/>' +
        (d ? '<path class="detal" d="' + d + '"/>' : '') +
        (ros ? '<path class="ros" d="' + ros + '" style="stroke:' + pk[0] + '"/>' : '') + (ogonki ? '<path class="ros ogonki" d="' + ogonki + '" style="stroke:' + pk[1] + '"/>' : '') +
        (kropki ? '<path class="kropki" d="' + kropki + '"' + (pk ? ' style="stroke:' + pk[1] + '"' : '') + '/>' : '') + (nasiona ? '<path class="nasiona" d="' + nasiona + '"/>' : '') + '</g>';
    });
    // tytuł, podziałka i róża wiatrów w pustym rogu przy płocie
    const tx = Math.min(10, ob.x > 0 ? ob.x / 2 : D.dl / 2), ty = D.szer - 11;
    napisy += napis(tx, ty, 'duzy', 'Ogród') + napis(tx, ty + 1.9, 'maly', D.dl + ' × ' + D.szer + ' m') +
      napis(tx - 5, ty + 7.2, 'maly', '10 m') + napis(tx + 5.5, ty + 3.9, 'sredni', 'N');
    q = ziarno('podzialka');
    tusz += kres(q, tx - 10 + 0, ty + 5.3, tx, ty + 5.3, .04);
    for (let k = 0; k <= 10; k += 5) cienki += kres(q, tx - 10 + k, ty + 4.9, tx - 10 + k, ty + 5.7, .02);
    tusz += kres(q, tx + 5.5, ty + 9, tx + 5.5, ty + 4.6, .05) + 'M' + n2(tx + 5) + ' ' + n2(ty + 5.4) + 'L' + n2(tx + 5.5) + ' ' + n2(ty + 4.4) + 'L' + n2(tx + 6) + ' ' + n2(ty + 5.4);
    if (s.oslona_do) napisy += napis(ob.x + ob.dl / 2, -1.1, 'maly', 'nad grządkami osłona przed przymrozkiem', true);
    return '<svg class="plan" viewBox="' + vb.join(' ') + '" style="aspect-ratio:' + vb[2] + '/' + vb[3] + '" role="img" aria-label="Plan działki">' +
      '<defs><filter id="ogr-pioro" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="' + (hash('pioro') % 97) + '" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale=".14" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      '<pattern id="ogr-kreski" width=".55" height=".55" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 .27h.55" stroke="#2b1d10" stroke-width=".05" stroke-opacity=".55"/></pattern></defs>' +
      (poziom ? '<g transform="matrix(0 -1 1 0 0 ' + D.dl + ')">' : '<g>') + '<g filter="url(#ogr-pioro)">' + tlo + '<path class="cienki" d="' + cienki + '"/><path class="tusz" d="' + tusz + '"/>' + grz +
      (zazn ? '<path class="zazn" d="' + zazn + '"/>' : '') + '</g></g>' + napisy + '</svg>';
  }
  // styl planu: [rysunek, część strony, od której plan zostaje pod tekstem, najmniejsza wysokość, margines, najszerszy plan w px]
  const PLANY = { ulica: [planUlica, .45, 100, 14, 640], sad: [planSad, .55, 120, 12, 0] };
  let stylPlanu = PLANY.ulica;
  function plan(s) { stylPlanu = PLANY[s.dzialka.plan] || PLANY.ulica; return stylPlanu[0](s); }
  const przycisk = (a, t, d, wyl) => '<button type="button" data-a="' + a + '"' + (d ? " data-d='" + esc(JSON.stringify(d)) + "'" : '') + (wyl ? ' disabled' : '') + '>' + t + '</button>';
  function szczegoly(s) {
    const czar = ef => s.czary.find(c => c.efekt === ef);
    if (wybor && wybor.m !== undefined) {
      const c = czar('nowa_grzadka'), m2 = liczba(s.dzialka.m2_grzadki, 1);
      return '<p class="grupa">Wolne miejsce ' + (wybor.m + 1) + '</p>' +
        (c ? '<p>Tu zmieści się grządka ' + m2 + ' m².</p>' + przycisk('czar', c.nazwa + ' <small>(' + esc(c.pl) + ')</small>', { czar: c.id, miejsce: wybor.m }, !!s.zmarznieta)
          : S('<p><i>Henryk nie zna czaru, który przygotowałby tu grządkę.</i></p>')) +
        (s.zmarznieta ? '<p class="dim">' + esc(s.zmarznieta) + '</p>' : '');
    }
    const g = wybor && s.grzadki.find(x => x.id === wybor.g);
    if (!g) return '<p class="dim">Wskaż grządkę albo wolne miejsce na planie.</p>';
    let h = '<p class="grupa">Grządka ' + (g.miejsce + 1) + '</p>';
    if (g.czar) return h + '<p><i>' + esc(g.stan) + ', gotowa ' + esc(g.za) + '.</i></p>';
    const r = g.roslina;
    if (r) {
      h += '<p><b>' + esc(r.nazwa) + '</b>' + (r.wieloletnia ? ' <small>(bylina' + (r.wiek ? ', ' + r.wiek + '. rok' : ', pierwszy rok') + ')</small>' : '') + '<br>' + esc(r.faza_t);
      if (!r.martwa) h += ' · ' + esc(r.zdrowie_t) + (r.faza === 'rosnie' && !r.do_zbioru && r.postep < 1 ? ' · do zbioru ' + Math.round(r.postep * 100) + '%' : '');
      h += '</p>';
      if (!r.martwa && r.powod && !r.do_zbioru && r.postep >= 1) h += '<p class="dim">' + esc(r.powod) + '</p>';
      if (r.siew) h += '<p class="dim">' + esc(r.siew) + '</p>';
    } else h += '<p>Pusta grządka.' + (g.notatka ? ' <i>' + esc(g.notatka) + '</i>' : '') + '</p>';
    h += '<p>Ziemia: ' + esc(g.wilgoc_t) + ' · ' + esc(g.chwasty_t) + '</p><div class="akcje">';
    if (r && !r.martwa) h += przycisk('zbierz', 'Zbierz', { id: g.id }, !r.do_zbioru);
    h += przycisk('podlej', 'Podlej', { id: g.id }, !!s.zmarznieta) + przycisk('plej', 'Pleć', { id: g.id }, !!s.zmarznieta || g.chwasty < 0.1);
    if (r) h += przycisk('wyrwij', r.martwa ? 'Uprzątnij' : 'Wyrwij', { id: g.id });
    h += '</div>';
    if (!r) {
      const pacz = s.skrzynka.filter(p => p.n > 0);
      h += pacz.length ? '<p class="grupa">Posadź ze skrzynki</p>' + pacz.map(p =>
        '<div class="rzad"><span>' + esc(p.nazwa) + ' <small>×' + p.n + ' · ' + esc(p.jakosc_t) + '</small></span><span>' +
        przycisk('posadz', p.forma === 'sadzonki' ? 'Posadź' : 'Posiej', { id: g.id, paczka: p.klucz }, !!s.zmarznieta) + '</span></div>').join('')
        : '<p class="dim">Skrzynka z nasionami jest pusta.</p>';
      const c = czar('likwidacja');
      if (c) h += '<p>' + przycisk('czar', c.nazwa + ' <small>(' + esc(c.pl) + ')</small>', { czar: c.id, id: g.id }) + '</p>';
    }
    return h;
  }
  /* Rozmiar planu liczy się z miejsca na kartce: jeśli pod tekstem zostało co najmniej 45% strony (styl "sad": 55%),
     plan wypełnia resztę pierwszej strony, a jeśli nie, dostaje całą następną. Nigdy nie jest szerszy niż kolumna
     (styl "ulica": ani niż 640 px na pojedynczej stronie). */
  function dopasujPlan() {
    const svg = w.querySelector('svg.plan'); if (!svg) return;
    const vb = (svg.getAttribute('viewBox') || '').split(' ').map(Number);
    const [, dol, najmn, marg, maxW] = stylPlanu;
    if (maxW) svg.style.width = 'auto';
    svg.style.height = '8px';
    const H = w.clientHeight, cs = getComputedStyle(w), n = parseInt(cs.columnCount, 10) || 1, g = parseFloat(cs.columnGap) || 0;
    const cw = (w.clientWidth - g * (n - 1)) / n;                // szerokość jednej szpalty (w rozłożonym zeszycie są dwie)
    if (!H || !cw || vb.length < 4) { if (maxW) svg.style.width = ''; svg.style.height = ''; return; }
    // offsetTop akapitu nad planem, a nie getBoundingClientRect: podczas animacji obrotu kartka jest przekręcona i pomniejszona
    // (sam element SVG nie ma offsetTop)
    const nad = svg.previousElementSibling;
    const gora = nad ? nad.offsetTop + nad.offsetHeight + 8 : 0;
    const reszta = H - gora - marg;
    let h = reszta >= dol * H ? reszta : H - marg;
    h = Math.min(h, ((maxW ? Math.min(cw, n > 1 ? 1400 : maxW) : cw) - 2) * vb[3] / vb[2]);
    svg.style.height = Math.max(najmn, Math.floor(h)) + 'px';
  }
  addEventListener('resize', () => requestAnimationFrame(dopasujPlan));
  document.addEventListener('mysl:obrot', () => requestAnimationFrame(dopasujPlan));
  function otworzGrzadki(o) {
    const rysuj = (s, el, akcja) => {
      const D = s.dzialka, t = s.pogoda.teraz, zajete = D.grzadek * D.m2_grzadki;
      const zbiorcze = s.czary.filter(c => ['podlewa', 'pleje', 'oslona'].includes(c.efekt));
      el.innerHTML = '<p class="dim">' + esc(t.temp_t) + ', ' + esc(t.opis) + ' · ziemia ' + esc(s.pogoda.dzis.ziemia) + '</p>' + plan(s) +
        '<p class="dim">Grządek ' + D.grzadek + ' z ' + D.miejsc + ' możliwych (' + liczba(zajete, 0) + ' m²). Działka ' + D.dl + '×' + D.szer + ' m, dom ' +
        D.zabudowa.map(z => z.dl + '×' + z.szer).join(', ') + ' m.</p>' +
        '<div id="szcz">' + szczegoly(s) + '</div>' +
        (zbiorcze.length ? '<p class="grupa">Czary na cały ogród</p><div class="akcje">' + zbiorcze.map(c => przycisk('czar', c.nazwa + ' <small>(' + esc(c.pl) + ')</small>', { czar: c.id })).join('') + '</div>' : '') +
        (s.suszy_sie.length ? S('<p class="grupa">Schnie na strychu</p>') + s.suszy_sie.map(x => '<div class="dim">' + esc(x.nazwa) + ' ×' + x.n + S(', do Składu ') + esc(x.za) + '</div>').join('') : '');
      dopasujPlan();
      el.querySelector('.plan').onclick = e => {
        const r = e.target.closest('[data-g],[data-m]'); if (!r) return;
        wybor = r.dataset.g ? { g: r.dataset.g } : { m: Number(r.dataset.m) };
        rysuj(s, el, akcja);
      };
      el.querySelectorAll('button[data-a]').forEach(b => {
        b.onclick = () => {
          const d = b.dataset.d ? JSON.parse(b.dataset.d) : {};
          if (b.dataset.a === 'czar' && d.miejsce !== undefined) wybor = { nowe: d.miejsce };
          akcja(b.dataset.a, d);
        };
      });
    };
    okienko(o, (s, el, akcja) => {
      if (wybor && wybor.nowe !== undefined) {         // świeżo zaczarowane miejsce staje się grządką: zaznacz ją
        const g = s.grzadki.find(x => x.miejsce === wybor.nowe);
        wybor = g ? { g: g.id } : { m: wybor.nowe };
      }
      if (wybor && wybor.g && !s.grzadki.some(g => g.id === wybor.g)) wybor = null;
      if (!wybor) { const g = s.grzadki.find(x => x.stan === 'do_zbioru') || s.grzadki[0]; if (g) wybor = { g: g.id }; }
      rysuj(s, el, akcja);
    }, s => [s.grzadki, s.skrzynka, s.zmarznieta, s.suszy_sie.length, s.pogoda.teraz.temp_t, s.pogoda.teraz.opis]);
    const opis = w.querySelector('.tekst');                 // opis wczytuje się osobno i przesuwa plan w dół
    if (opis) new MutationObserver(dopasujPlan).observe(opis, { childList: true });
  }

  /* --- Skrzynka z nasionami i zakupy ------------------------------------------------------- */
  const zam = {};              // dostawca -> {towar: liczba porcji}
  function otworzSkrzynke(o) {
    okienko(o, (s, el, akcja) => {
      const sk = s.sklep, lim = sk.limity;
      let h = s.skrzynka.length ? '<p class="grupa">W skrzynce</p>' + s.skrzynka.map(p =>
        '<div class="rzad"><span><b>' + esc(p.nazwa) + '</b> ×' + p.n + '<br><small>' + esc(p.forma) + ' · ' + esc(p.jakosc_t) + (p.siew ? ' · ' + esc(p.siew) : '') + '</small></span></div>').join('')
        : '<p><i>Skrzynka jest pusta.</i></p>';
      if (s.w_drodze.length) h += '<p class="grupa">W drodze</p>' + s.w_drodze.map(x => '<div class="dim">' + esc(x.opis) + ', ' + esc(x.za) + '</div>').join('');
      if (!sk.kasa) h += '<p class="dim">Nie ma z czego płacić: księga rachunkowa jest gdzie indziej.</p>';
      else h += '<p class="kasa">W kasie: <b>' + esc(sk.saldo_t) + '</b></p>';
      sk.dostawcy.forEach(d => {
        const z = zam[d.id] = zam[d.id] || {};
        h += '<div class="dostawca" data-d="' + esc(d.id) + '"><p class="grupa">' + esc(d.nazwa) + '</p><p class="dim">' + esc(d.opis) + '</p>';
        if (!d.otwarte) h += '<p><i>' + esc(d.powod) + '</i></p>';
        const jest = d.towary.filter(t => t.jest), nie = d.towary.filter(t => !t.jest);
        if (jest.length) h += '<table class="cennik">' + jest.map(t =>
          '<tr class="poz" data-id="' + esc(t.id) + '"><td class="naz">' + esc(t.nazwa) + ' <i>(' + esc(t.forma) + ')</i></td><td class="cena">' + esc(t.cena_t) + '</td>' +
          '<td class="krok"><button type="button" data-z="-1" aria-label="Mniej: ' + esc(t.nazwa) + '">−</button><output>' + (z[t.id] || 0) + '</output>' +
          '<button type="button" data-z="1" aria-label="Więcej: ' + esc(t.nazwa) + '">+</button></td></tr>').join('') + '</table>' +
          '<div class="zamow"><span class="ile"></span><button type="button" class="kup">Zamów (' + esc(d.dostawa) + ')</button></div>';
        else h += '<p class="dim">O tej porze roku nic tu nie ma.</p>';
        if (nie.length) h += '<p class="dim">Kiedy indziej: ' + nie.map(t => esc(t.nazwa.toLowerCase())).join(', ') + '.</p>';
        h += '</div>';
      });
      el.innerHTML = h;
      el.querySelectorAll('.dostawca').forEach(box => {
        const id = box.dataset.d, d = sk.dostawcy.find(x => x.id === id), z = zam[id];
        const kup = box.querySelector('.kup'); if (!kup) return;
        const liczniki = () => {
          const razem = Object.values(z).reduce((a, b) => a + b, 0);
          box.querySelectorAll('.poz').forEach(p => {
            const n = z[p.dataset.id] || 0;
            p.classList.toggle('wybrany', n > 0);
            p.querySelector('output').textContent = n;
            p.querySelector('[data-z="-1"]').disabled = n < 1;
            p.querySelector('[data-z="1"]').disabled = n >= lim.max_pozycja || razem >= lim.max_razem;
          });
          box.querySelector('.ile').textContent = razem ? 'Na liście: ' + razem : '';
          kup.disabled = razem < 1 || !d.otwarte || !sk.kasa;
        };
        box.onclick = e => {
          const b = e.target.closest('button[data-z]'); if (!b) return;
          const t = b.closest('.poz').dataset.id;
          z[t] = Math.max(0, (z[t] || 0) + Number(b.dataset.z));
          liczniki();
        };
        kup.onclick = async () => {
          const tow = {}; Object.keys(z).forEach(t => { if (z[t] > 0) tow[t] = z[t]; });
          Object.keys(z).forEach(t => { delete z[t]; });
          await akcja('kup', { dostawca: id, towary: tow });
        };
        liczniki();
      });
    }, s => [s.skrzynka, s.w_drodze, s.sklep]);
  }

  /* Rejestracja rodzajów tego pokoju (nazwy są używane w pokoj.json, w polu "rodzaj" folderu) */
  const R = window.Mysl.rodzaj;
  const IKONA_GRZADKI = '<path d="M12 70h76M18 70l6-22h52l6 22M30 48v-8M30 40c-6-2-8-8-6-12 6 0 8 6 6 12M50 48v-12M50 36c-7-2-9-10-6-14 7 1 9 8 6 14M70 48v-8M70 40c6-2 8-8 6-12-6 0-8 6-6 12M24 82h52"/>';
  const IKONA_SKRZYNKA = '<path d="M16 42h68v40H16zM16 42l8-14h52l8 14M16 58h68M42 50h16"/><circle cx="30" cy="70" r="2"/><circle cx="70" cy="70" r="2"/>';
  const IKONA_POGODA = '<path d="M30 70h44a14 14 0 0 0 0-28 20 20 0 0 0-38-4 12 12 0 0 0-6 32z"/><path d="M38 78l-4 8M52 78l-4 8M66 78l-4 8"/>';
  R('grzadki', { v: .2, bob: .2, klasa: 'p kot', ikona: IKONA_GRZADKI, etykieta: 'ogród', otworz: otworzGrzadki });
  R('skrzynka', { v: .2, bob: .2, klasa: 'p kot', ikona: IKONA_SKRZYNKA, etykieta: 'skrzynka', otworz: otworzSkrzynke });
  R('pogoda', { v: .25, bob: .25, klasa: 'p kot', ikona: IKONA_POGODA, etykieta: 'pogoda', otworz: otworzPogode });

  /* Pogoda widoczna od razu po wejściu do ogrodu i odświeżana co kilka minut */
  const niebo_ = () => api().then(s => { ostatni = s; niebo(s.pogoda); }).catch(() => { });
  niebo_(); setInterval(niebo_, 300000);
})();
