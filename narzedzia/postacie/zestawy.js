// Zestawy ubrań do mieszania: każdy daje górę (<nazwa>_gora) i dół (<nazwa>_dol), a gra łączy dowolną górę z dowolnym dołem.
// Z tych opisów manekin rysuje szablony dla generatora (assets/postacie/szablony/zestawy) i tymczasowe ubrania w grze.
// kroj: kurtka (rozpięta, koszula pod spodem) | koszula | kamizelka (rękawy koszuli) | liberia (zapięta, guziki, poły).
// buty: wysokie | niskie. plec k: węższe barki i talia, szersze biodra. dla: kto to nosi (puste: zwykły gość).
// Kolor: [r, g, b, połysk]. Bez różu i fioletu (tło) i bez jaskrawej zieleni (kula głowy). en: opis do polecenia.
const SKORA = [198, 156, 120, 0.1];
export const ZESTAWY = {
  ciemna: { nazwa: 'Ciemna kurtka, jasne spodnie', plec: 'm', kroj: 'kurtka', buty: 'wysokie', kurtka: [44, 50, 64, 0.12], klapa: [34, 39, 51, 0.12], koszula: [132, 138, 146, 0.05], spodnie: [206, 190, 156, 0.05], obuwie: [92, 62, 40, 0.3], pas: [72, 48, 32, 0.25], skora: SKORA,
    en: 'an adult man, short dark navy jacket worn open over a grey shirt, light sand-beige trousers, brown leather belt, tall brown boots' },
  jasna: { nazwa: 'Jasna koszula, ciemne spodnie', plec: 'm', kroj: 'koszula', buty: 'niskie', kurtka: [224, 216, 198, 0.05], klapa: [204, 194, 172, 0.05], koszula: [224, 216, 198, 0.05], spodnie: [50, 54, 62, 0.05], obuwie: [28, 28, 32, 0.45], pas: [112, 74, 44, 0.25], skora: SKORA,
    en: 'an adult man, cream long-sleeved shirt with a small stand-up collar, tan leather belt, dark charcoal trousers, black low shoes' },
  liberia: { nazwa: 'Liberia obsługi, szare spodnie', plec: 'm', dla: 'obsluga', kroj: 'liberia', buty: 'niskie', kurtka: [132, 32, 38, 0.1], klapa: [210, 168, 82, 0.35], koszula: [226, 222, 212, 0.05], spodnie: [128, 132, 140, 0.05], lampas: [210, 168, 82, 0.2], obuwie: [24, 22, 24, 0.6], pas: [40, 34, 34, 0.35], skora: SKORA,
    en: 'a male hotel bellhop, buttoned burgundy red livery jacket with gold trim and two rows of gold buttons, light grey trousers with a thin gold side stripe, polished black shoes' },
  robocza: { nazwa: 'Pomarańczowa kamizelka, niebieskie spodnie', plec: 'm', dla: 'sprzatacz', kroj: 'kamizelka', buty: 'wysokie', kurtka: [222, 116, 34, 0.08], klapa: [232, 224, 180, 0.3], koszula: [150, 154, 158, 0.05], spodnie: [58, 88, 128, 0.05], obuwie: [62, 58, 56, 0.2], pas: [46, 44, 46, 0.2], skora: SKORA,
    en: 'a male cleaner, orange work vest with pale reflective stripes over a grey long-sleeved shirt, blue work trousers, dark belt, heavy dark grey boots' },
  blekitna: { nazwa: 'Błękitna bluzka, jasne spodnie', plec: 'k', kroj: 'koszula', buty: 'wysokie', kurtka: [112, 160, 190, 0.06], klapa: [88, 134, 164, 0.06], koszula: [112, 160, 190, 0.06], spodnie: [212, 206, 194, 0.05], obuwie: [66, 48, 40, 0.35], pas: [96, 66, 44, 0.25], skora: SKORA,
    en: 'an adult woman, light blue long-sleeved blouse with a small collar, brown leather belt, off-white trousers, tall dark brown boots' },
  recepcja: { nazwa: 'Granatowy mundur obsługi, kobieta', plec: 'k', dla: 'obsluga', kroj: 'liberia', buty: 'niskie', kurtka: [38, 58, 98, 0.1], klapa: [206, 210, 216, 0.45], koszula: [236, 234, 228, 0.05], spodnie: [54, 58, 70, 0.05], obuwie: [22, 22, 26, 0.6], pas: [176, 180, 188, 0.4], skora: SKORA,
    en: 'a female hotel receptionist, buttoned navy blue uniform jacket with silver trim and two rows of silver buttons, narrow silver belt, dark grey trousers, polished black shoes' },
};
