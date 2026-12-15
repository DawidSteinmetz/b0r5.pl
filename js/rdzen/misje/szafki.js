'use strict';
// Szafki statku (narzedzia/misje/PROJEKT.md 24a): 12 szafek, każda należy do jednej osoby z załogi, w środku siatka 6 × 12 kratek.
// Rzecz leży na kratce: q.sz numer szafki, q.p kratka lewego górnego rogu (wiersz × 6 + kolumna), q.o = 1 rzecz dwukratkowa stoi pionowo.
// Części ubioru jednego zestawu leżą razem w pakunku 2 × 2 (ta sama szafka i kratka). Nic się nie stakuje: jeden pistolet, jedna kratka.
// Zamek: otwarta, klucz (tylko właściciel) albo szyfr (4 cyfry). MG otwiera każdą. Serwer: api/wyprawy.php, zdarzenia „uklad” i „zamek” (SQL 083).
globalThis.SZAFKI = (() => {
  const KOL = 6, WIER = 12, KRATKI = KOL * WIER, M = () => MISJA.stan, kody = {}, moje = new Set();
  const DLUGIE = new Set(['karabin_blastech', 'wydobywak', 'ladowarka_sloneczna']);
  const ubranie = (q) => !!UBIOR.opis(q), zestaw = (q) => UBIOR.opis(q)?.zestaw || 'isb';
  const rozmiar = (q, o = q.o) => (ubranie(q) ? [2, 2] : DLUGIE.has(q.t) ? (o ? [1, 2] : [2, 1]) : [1, 1]);      // [szerokość, wysokość]
  const wSzafce = (q) => !q.s && q.sz;

  // ---------- Kto ma którą szafkę ----------
  // Z serwera: stan.szafkiWl = [[nr, postać, zamek]]. W demo: kolejność załogi (gracze, potem kompani).
  function lista() {
    const s = M(), l = EKRANY.zalogaStatku(), osoba = (id) => l.find((z) => z.id === id) || s.zaloga.find((z) => z.id === id) || (s.inni || []).find((z) => z.id === id) || null;
    if (s.szafkiWl) return Array.from({ length: 12 }, (_, i) => { const w = s.szafkiWl.find((q) => q[0] === i + 1); return { nr: i + 1, kto: w ? osoba(w[1]) : null, id: w?.[1] || 0, zamek: w?.[2] || 'otwarta' }; });
    return Array.from({ length: 12 }, (_, i) => ({ nr: i + 1, kto: l[i] || null, id: l[i]?.id || 0, zamek: 'otwarta' }));
  }
  const szafka = (nr) => lista()[nr - 1];
  const moja = () => { const ja = M().postac?.id, l = lista(); return (l.find((q) => q.kto?.ja || (ja && q.id === ja)) || l[0]).nr; };
  const moge = (nr) => { const q = szafka(nr), ja = M().postac?.id; return !M().wyprawa || M().mg || q.zamek === 'otwarta' || (ja && q.id === ja) || q.kto?.ja || (q.zamek === 'szyfr' && kody[nr]); };
  const wlasciciel = (nr) => { const q = szafka(nr), ja = M().postac?.id; return !!(q.kto?.ja || (ja && q.id === ja)); };
  const dostepna = (q) => !wSzafce(q) || moge(q.sz);      // stojak i rzeczy jeszcze nie położone są wspólne

  // ---------- Siatka ----------
  // Kafelki szafki: rzeczy osobno, ubiór pakunkami. { p, w, h, l: [rzeczy] }
  function kafelki(nr) {
    const k = new Map();
    for (const q of M().szafki) if (!q.s && q.sz === nr) { const klucz = ubranie(q) ? `u${q.p}` : `r${q.r}`; if (!k.has(klucz)) { const [w, h] = rozmiar(q); k.set(klucz, { p: q.p, w, h, l: [] }); } k.get(klucz).l.push(q); }
    return [...k.values()];
  }
  function zajete(nr, bez = []) { const z = new Set(); for (const t of kafelki(nr)) if (!t.l.some((q) => bez.includes(q))) for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) z.add(t.p + y * KOL + x); return z; }
  function miesci(nr, p, w, h, bez = []) {
    const x0 = p % KOL, y0 = Math.floor(p / KOL); if (p < 0 || x0 + w > KOL || y0 + h > WIER) return false; const z = zajete(nr, bez);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (z.has(p + y * KOL + x)) return false; return true;
  }
  const wolne = (nr, w, h, bez) => { for (let p = 0; p < KRATKI; p++) if (miesci(nr, p, w, h, bez)) return p; return -1; };
  // Pakunek ubioru tego samego zestawu na kratce i, w którym nie ma jeszcze tego miejsca na ciele.
  const pakunekDla = (nr, i, q) => kafelki(nr).find((t) => ubranie(t.l[0]) && zestaw(t.l[0]) === zestaw(q) && i >= t.p && (i - t.p) % KOL < 2 && Math.floor((i - t.p) / KOL) < 2 && !t.l.some((w) => w.t === q.t));

  // ---------- Zmiany ----------
  const kod = () => (Object.keys(kody).length ? { kod: { ...kody } } : {});
  function wyslij(l) { if (l.length) GOSPODARZ.zdarzenie('uklad', { l: l.map((q) => [q.r, q.sz, q.p, q.o ? 1 : 0]), ...kod(), x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); }
  // Kładzie rzeczy (jedną albo cały pakunek) na kratce i szafki nr. Rzecz z plecaka najpierw trafia na statek. True: położone.
  function poloz(l, nr, i, o) {
    const q = l[0], p = M().postac; if (!q || !moge(nr)) return false; const z = p.rzeczy.includes(q);
    if (o === undefined) o = q.o; let cel = i; const pk = l.length === 1 && ubranie(q) && pakunekDla(nr, i, q);
    if (pk) cel = pk.p; else { const [w, h] = rozmiar(q, o); if (!miesci(nr, i, w, h, l)) return false; }
    if (z && !SPRZET.odloz(p, q, 'szafka')) return false; if (!z && !M().szafki.includes(q)) return false;
    for (const w of l) Object.assign(w, { sz: nr, p: cel, o: o ? 1 : 0 }); wyslij(l); return true;
  }
  function obroc(q) { if (!wSzafce(q) || !DLUGIE.has(q.t)) return false; const [w, h] = rozmiar(q, !q.o); if (!miesci(q.sz, q.p, w, h, [q])) return false; q.o = q.o ? 0 : 1; wyslij([q]); return true; }
  function zamek(nr, z, szyfr) { if (!wlasciciel(nr) && !M().mg) return false; const w = M().szafkiWl?.find((q) => q[0] === nr); if (w) w[2] = z; if (z === 'szyfr') kody[nr] = szyfr; GOSPODARZ.zdarzenie('zamek', { nr, zamek: z, ...(z === 'szyfr' ? { szyfr } : {}) }); return true; }
  const otworz = (nr, szyfr) => { kody[nr] = szyfr; };      // serwer sprawdzi szyfr przy pierwszej zmianie
  const odlozone = (q) => moje.add(q.r);                     // rzecz odłożona przez tę przeglądarkę: kładzie ją w otwartej szafce

  // Porządek: rzeczy bez kratki. Odłożone tutaj idą do otwartej szafki (albo mojej), a zapas statku sprzed szafek rozdaje jedna przeglądarka
  // (gracz z najniższym numerem postaci, w demo zawsze): każdemu po równo, zestawy ubioru w pakunkach, ale nie osobie w mundurze ISB.
  function porzadek(otwarta) {
    const s = M(), bez = s.szafki.filter((q) => !q.s && !q.sz); if (!bez.length) return; const zmiany = [];
    const dokad = otwarta && moge(otwarta) ? otwarta : moge(moja()) ? moja() : (lista().find((q) => moge(q.nr))?.nr || moja()), wstaw = (l, nr) => { const [w, h] = rozmiar(l[0], 0), p = wolne(nr, w, h, l); if (p < 0) return false; for (const q of l) Object.assign(q, { sz: nr, p, o: 0 }); zmiany.push(...l); return true; };
    for (const q of bez.filter((w) => moje.has(w.r))) { moje.delete(q.r); const pk = ubranie(q) && kafelki(dokad).find((t) => ubranie(t.l[0]) && zestaw(t.l[0]) === zestaw(q) && !t.l.some((w) => w.t === q.t)); if (pk) { Object.assign(q, { sz: dokad, p: pk.p, o: 0 }); zmiany.push(q); } else wstaw([q], dokad); }
    const reszta = s.szafki.filter((q) => !q.s && !q.sz), D = MISJA.dowodzenie?.(); if (!reszta.length || (s.wyprawa && D?.grajacy?.[0] && D.grajacy[0].id !== s.postac?.id)) { wyslij(zmiany); return; }
    const ludzie = lista().filter((q) => q.kto && moge(q.nr)), isb = (q) => !!q.kto && (q.kto.ja ? UBIOR.maIsb(s.postac) : UBIOR.maIsb(q.kto)); if (!ludzie.length) { wyslij(zmiany); return; }
    let k = 0; const kolej = (warunek) => { for (let n = 0; n < ludzie.length; n++) { const q = ludzie[(k + n) % ludzie.length]; if (warunek(q)) { k = (k + n + 1) % ludzie.length; return q.nr; } } return 0; };
    const ub = reszta.filter(ubranie), pak = new Map(); for (const q of ub) { const z = zestaw(q); if (!pak.has(z)) pak.set(z, []); pak.get(z).push(q); }
    for (const l of pak.values()) while (l.length) { const raz = []; for (const q of [...l]) if (!raz.some((w) => w.t === q.t)) { raz.push(q); l.splice(l.indexOf(q), 1); } for (let n = 0; n < ludzie.length; n++) { const nr = kolej((q) => !isb(q)); if (nr && wstaw(raz, nr)) break; } }
    for (const q of reszta.filter((w) => !ubranie(w)).sort((a, b) => a.t.localeCompare(b.t))) for (let n = 0; n < ludzie.length; n++) { const nr = kolej(() => true); if (wstaw([q], nr)) break; }
    wyslij(zmiany);
  }
  return { KOL, WIER, KRATKI, rozmiar, lista, szafka, moja, moge, wlasciciel, dostepna, kafelki, miesci, pakunekDla, poloz, obroc, zamek, otworz, odlozone, porzadek, kody, ubranie, DLUGIE };
})();
