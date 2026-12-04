// PLIK GENEROWANY: python narzedzia/mostek/wydruk/szablony/strefy_z_tla.py <pulpit> <tło> — nie edytuj.
// Pulpity ISD na pełny ekran: tło (obraz z przezroczystymi otworami) i strefy elementów w pikselach tła.
// strefa — część obrazu widoczna na każdym ekranie (wspólna dla 16:10, 4:3, 21:9).
export const TLA_ISD = {
 "L1": {
  "nazwa": "Reaktor główny",
  "tlo": "assets/wnetrza/isd-pulpit-l1.webp",
  "W": 1376,
  "H": 768,
  "strefa": {
   "x": 172,
   "y": 91,
   "w": 1032,
   "h": 585
  },
  "elementy": [
   {
    "kod": "E1",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 535,
     "y": 141,
     "w": 306,
     "h": 304,
     "rx": 24
    },
    "opis": "rdzeń główny: 60 × 60 okrągłych lampek-żył, świeci tyle, ile Hz, równomiernie"
   },
   {
    "kod": "SL",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 460,
     "y": 138,
     "w": 31,
     "h": 306,
     "rx": 2
    },
    "opis": "Hz rdzenia (stopnie natywne)"
   },
   {
    "kod": "SP",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 885,
     "y": 138,
     "w": 31,
     "h": 306,
     "rx": 2
    },
    "opis": "wkład paliwa rdzenia"
   },
   {
    "kod": "F1",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 230,
     "y": 148,
     "w": 26,
     "h": 248,
     "rx": 2
    },
    "opis": "rozdział rdzenia: osłony"
   },
   {
    "kod": "F2",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 293,
     "y": 148,
     "w": 27,
     "h": 248,
     "rx": 2
    },
    "opis": "rozdział rdzenia: silniki"
   },
   {
    "kod": "F3",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 358,
     "y": 148,
     "w": 27,
     "h": 248,
     "rx": 2
    },
    "opis": "rozdział rdzenia: broń"
   },
   {
    "kod": "A1",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 263.5,
     "cy": 434.5,
     "r": 13.5
    },
    "opis": "ciepło rdzenia: zielona / żółta / czerwona"
   },
   {
    "kod": "A2",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 349.5,
     "cy": 435.0,
     "r": 13.5
    },
    "opis": "dławienie rdzenia (70% mocy)"
   },
   {
    "kod": "G1",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 992.0,
     "cy": 150.0,
     "r": 15.0
    },
    "opis": "żyła 1 · lewy generator osłon"
   },
   {
    "kod": "G2",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1060.5,
     "cy": 150.0,
     "r": 15.5
    },
    "opis": "żyła 1 · radar"
   },
   {
    "kod": "G3",
    "r": "lampa",
    "strefa": {
     "t": "rect",
     "x": 1113,
     "y": 135,
     "w": 29,
     "h": 30,
     "rx": 2
    },
    "opis": "żyła 1 · prawy generator osłon"
   },
   {
    "kod": "G4",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 992.0,
     "cy": 210.0,
     "r": 15.0
    },
    "opis": "żyła 2 · lewy silnik"
   },
   {
    "kod": "G5",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1060.0,
     "cy": 210.0,
     "r": 15.0
    },
    "opis": "żyła 2 · środkowy silnik"
   },
   {
    "kod": "G6",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1127.5,
     "cy": 211.0,
     "r": 14.5
    },
    "opis": "żyła 2 · prawy silnik"
   },
   {
    "kod": "G7",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 992.0,
     "cy": 271.0,
     "r": 15.0
    },
    "opis": "żyła 3 · lewe silniki manewrowe"
   },
   {
    "kod": "G8",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1059.5,
     "cy": 270.5,
     "r": 14.5
    },
    "opis": "żyła 3 · desynchronizacja silników manewrowych"
   },
   {
    "kod": "G9",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1127.5,
     "cy": 271.0,
     "r": 14.5
    },
    "opis": "żyła 3 · prawe silniki manewrowe"
   },
   {
    "kod": "G10",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 991.5,
     "cy": 330.5,
     "r": 14.5
    },
    "opis": "żyła 4 · lewa bateria turbolaserów"
   },
   {
    "kod": "G11",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1059.5,
     "cy": 331.0,
     "r": 14.5
    },
    "opis": "żyła 4 · bateria dział jonowych"
   },
   {
    "kod": "G12",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1127.5,
     "cy": 330.5,
     "r": 14.5
    },
    "opis": "żyła 4 · prawa bateria turbolaserów"
   },
   {
    "kod": "G13",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 991.5,
     "cy": 392.0,
     "r": 14.5
    },
    "opis": "żyła 5 · szybkie działka lewej burty"
   },
   {
    "kod": "G14",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1059.5,
     "cy": 392.0,
     "r": 14.5
    },
    "opis": "żyła 5 · szybkie działka dziobowe"
   },
   {
    "kod": "G15",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1127.5,
     "cy": 392.0,
     "r": 14.5
    },
    "opis": "żyła 5 · szybkie działka prawej burty"
   },
   {
    "kod": "K1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 220,
     "y": 502,
     "w": 376,
     "h": 41,
     "rx": 3
    },
    "opis": "AUTO-BALANS Hz (osłony i baterie na Hz rdzenia — szybsza regeneracja)"
   },
   {
    "kod": "K2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 218,
     "y": 555,
     "w": 84,
     "h": 42,
     "rx": 3
    },
    "opis": "wzmocnij generator mocy"
   },
   {
    "kod": "K3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 315,
     "y": 555,
     "w": 85,
     "h": 41,
     "rx": 3
    },
    "opis": "wzmocnij reaktor uzbrojenia"
   },
   {
    "kod": "K4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 413,
     "y": 555,
     "w": 85,
     "h": 42,
     "rx": 3
    },
    "opis": "wyrównaj dystrybucję mocy"
   },
   {
    "kod": "K5",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 512,
     "y": 555,
     "w": 83,
     "h": 42,
     "rx": 3
    },
    "opis": "wyrównaj zasilanie baterii"
   },
   {
    "kod": "K6",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 215,
     "y": 608,
     "w": 85,
     "h": 43,
     "rx": 3
    },
    "opis": "silniki na reaktor zapasowy"
   },
   {
    "kod": "K7",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 314,
     "y": 608,
     "w": 85,
     "h": 43,
     "rx": 3
    },
    "opis": "systemy na reaktor przedni"
   },
   {
    "kod": "K8",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 412,
     "y": 608,
     "w": 85,
     "h": 42,
     "rx": 3
    },
    "opis": "synchronizacja uzbrojenia z rdzeniem"
   },
   {
    "kod": "K9",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 509,
     "y": 608,
     "w": 86,
     "h": 43,
     "rx": 3
    },
    "opis": "synchronizacja generatora z osłonami"
   },
   {
    "kod": "E3",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 669,
     "y": 513,
     "w": 161,
     "h": 133,
     "rx": 11
    },
    "opis": "podgląd przegrzania rdzenia: ciepło, progi dławienia, przebieg"
   },
   {
    "kod": "R1",
    "r": "oslona",
    "strefa": {
     "t": "rect",
     "x": 889,
     "y": 505,
     "w": 58,
     "h": 74,
     "rx": 5
    },
    "opis": "osłonięty: WZMOCNIJ RDZEŃ"
   },
   {
    "kod": "R2",
    "r": "oslona",
    "strefa": {
     "t": "rect",
     "x": 960,
     "y": 505,
     "w": 57,
     "h": 74,
     "rx": 5
    },
    "opis": "osłonięty: awaryjny zrzut ciepła"
   },
   {
    "kod": "L",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1064.0,
     "cy": 524.5,
     "r": 14.0
    },
    "opis": "rdzeń gotowy"
   },
   {
    "kod": "T",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1113,
     "y": 510,
     "w": 28,
     "h": 59,
     "rx": 2
    },
    "opis": "strojenie: ręczne / AUTO"
   },
   {
    "kod": "B1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 889,
     "y": 601,
     "w": 59,
     "h": 43,
     "rx": 3
    },
    "opis": "wyrównaj reaktory"
   },
   {
    "kod": "B2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 961,
     "y": 601,
     "w": 58,
     "h": 43,
     "rx": 3
    },
    "opis": "Hz rdzenia: AUTO"
   }
  ]
 },
 "L3": {
  "nazwa": "Osłony",
  "tlo": "assets/wnetrza/isd-pulpit-l3.webp",
  "W": 1376,
  "H": 768,
  "strefa": {
   "x": 172,
   "y": 91,
   "w": 1032,
   "h": 585
  },
  "elementy": [
   {
    "kod": "SL",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 179,
     "y": 131,
     "w": 33,
     "h": 313,
     "rx": 3
    },
    "opis": "Hz lewego generatora (stopnie natywne, przestrojenie 12 s)"
   },
   {
    "kod": "E1",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 241,
     "y": 130,
     "w": 328,
     "h": 317,
     "rx": 25
    },
    "opis": "lewy generator: 60 × 60 okrągłych lampek-żył (świecące / martwe / temperatura)"
   },
   {
    "kod": "E3",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 615,
     "y": 130,
     "w": 146,
     "h": 179,
     "rx": 12
    },
    "opis": "kopuła z góry: 7 sektorów, pokrycie granic, wzmocnienia, obciążenie burt"
   },
   {
    "kod": "A1",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 647.0,
     "cy": 338.5,
     "r": 12.0
    },
    "opis": "obciążenie lewego generatora: zielona / żółta / czerwona (alarm > 90%)"
   },
   {
    "kod": "A2",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 729.0,
     "cy": 338.0,
     "r": 12.0
    },
    "opis": "obciążenie prawego generatora"
   },
   {
    "kod": "B1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 611,
     "y": 377,
     "w": 65,
     "h": 34,
     "rx": 3
    },
    "opis": "lewy generator: AUTO"
   },
   {
    "kod": "B2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 699,
     "y": 377,
     "w": 65,
     "h": 34,
     "rx": 3
    },
    "opis": "prawy generator: AUTO"
   },
   {
    "kod": "L",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 687.5,
     "cy": 441.0,
     "r": 10.5
    },
    "opis": "Hz generatorów zgodne z rdzeniem"
   },
   {
    "kod": "E2",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 807,
     "y": 129,
     "w": 328,
     "h": 318,
     "rx": 25
    },
    "opis": "prawy generator: 60 × 60 okrągłych lampek-żył"
   },
   {
    "kod": "SP",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 1163,
     "y": 131,
     "w": 33,
     "h": 313,
     "rx": 3
    },
    "opis": "Hz prawego generatora"
   },
   {
    "kod": "F1",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 177,
     "y": 522,
     "w": 21,
     "h": 121,
     "rx": 2
    },
    "opis": "pokrycie granic: osłona dolna lewej burty"
   },
   {
    "kod": "F2",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 228,
     "y": 522,
     "w": 21,
     "h": 121,
     "rx": 2
    },
    "opis": "pokrycie granic: osłona górna lewej burty"
   },
   {
    "kod": "F3",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 278,
     "y": 522,
     "w": 21,
     "h": 121,
     "rx": 2
    },
    "opis": "pokrycie granic: osłona dziobowa"
   },
   {
    "kod": "F4",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 329,
     "y": 522,
     "w": 21,
     "h": 121,
     "rx": 2
    },
    "opis": "pokrycie granic: osłona hangarów"
   },
   {
    "kod": "F5",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 379,
     "y": 522,
     "w": 21,
     "h": 121,
     "rx": 2
    },
    "opis": "pokrycie granic: osłona rufowa"
   },
   {
    "kod": "F6",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 430,
     "y": 522,
     "w": 21,
     "h": 121,
     "rx": 2
    },
    "opis": "pokrycie granic: osłona górna prawej burty"
   },
   {
    "kod": "F7",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 481,
     "y": 522,
     "w": 21,
     "h": 121,
     "rx": 2
    },
    "opis": "pokrycie granic: osłona dolna prawej burty"
   },
   {
    "kod": "K1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 554,
     "y": 509,
     "w": 76,
     "h": 36,
     "rx": 3
    },
    "opis": "wzmocnij osłonę dolna lewej burty"
   },
   {
    "kod": "K2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 649,
     "y": 509,
     "w": 77,
     "h": 37,
     "rx": 3
    },
    "opis": "wzmocnij osłonę górna lewej burty"
   },
   {
    "kod": "K3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 746,
     "y": 509,
     "w": 76,
     "h": 36,
     "rx": 3
    },
    "opis": "wzmocnij osłonę dziobowa"
   },
   {
    "kod": "K4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 841,
     "y": 509,
     "w": 77,
     "h": 36,
     "rx": 3
    },
    "opis": "wzmocnij osłonę hangarów"
   },
   {
    "kod": "K5",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 553,
     "y": 563,
     "w": 76,
     "h": 36,
     "rx": 3
    },
    "opis": "wzmocnij osłonę rufowa"
   },
   {
    "kod": "K6",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 650,
     "y": 563,
     "w": 76,
     "h": 36,
     "rx": 3
    },
    "opis": "wzmocnij osłonę górna prawej burty"
   },
   {
    "kod": "K7",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 745,
     "y": 563,
     "w": 78,
     "h": 36,
     "rx": 3
    },
    "opis": "wzmocnij osłonę dolna prawej burty"
   },
   {
    "kod": "K8",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 842,
     "y": 563,
     "w": 77,
     "h": 36,
     "rx": 3
    },
    "opis": "wyrównaj osłony (oba generatory na AUTO)"
   },
   {
    "kod": "K9",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 552,
     "y": 617,
     "w": 368,
     "h": 37,
     "rx": 3
    },
    "opis": "równaj Hz z reaktorem (oba generatory na Hz rdzenia)"
   },
   {
    "kod": "T1",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 966,
     "y": 513,
     "w": 25,
     "h": 55,
     "rx": 2
    },
    "opis": "synchronizacja osłon z lewą baterią TL"
   },
   {
    "kod": "T2",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1032,
     "y": 513,
     "w": 25,
     "h": 56,
     "rx": 2
    },
    "opis": "synchronizacja osłon z prawą baterią TL"
   },
   {
    "kod": "T3",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1097,
     "y": 513,
     "w": 25,
     "h": 55,
     "rx": 2
    },
    "opis": "synchronizacja osłon z lewym promieniem ściągającym"
   },
   {
    "kod": "T4",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1162,
     "y": 513,
     "w": 25,
     "h": 55,
     "rx": 2
    },
    "opis": "synchronizacja osłon z prawym promieniem ściągającym"
   },
   {
    "kod": "T5",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 968,
     "y": 596,
     "w": 25,
     "h": 55,
     "rx": 2
    },
    "opis": "synchronizacja osłon rufa z lewym silnikiem głównym"
   },
   {
    "kod": "T6",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1033,
     "y": 596,
     "w": 26,
     "h": 55,
     "rx": 2
    },
    "opis": "synchronizacja osłon rufa z prawym silnikiem głównym"
   },
   {
    "kod": "T7",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1100,
     "y": 596,
     "w": 25,
     "h": 55,
     "rx": 2
    },
    "opis": "synchronizacja osłon rufa z lewymi manewrowymi"
   },
   {
    "kod": "T8",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1164,
     "y": 596,
     "w": 26,
     "h": 55,
     "rx": 2
    },
    "opis": "synchronizacja osłon rufa z prawymi manewrowymi"
   }
  ]
 },
 "L5": {
  "nazwa": "Silniki",
  "tlo": "assets/wnetrza/isd-pulpit-l5.webp",
  "W": 1376,
  "H": 768,
  "strefa": {
   "x": 172,
   "y": 91,
   "w": 1032,
   "h": 585
  },
  "elementy": [
   {
    "kod": "EL",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 282,
     "y": 131,
     "w": 223,
     "h": 227,
     "rx": 18
    },
    "opis": "silnik lewy: ciąg bieżący / zadany, maksimum, zasilanie, wzmocnienie"
   },
   {
    "kod": "LG1",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 340.5,
     "cy": 396.0,
     "r": 11.5
    },
    "opis": "synchronizacja manewrowych lewych"
   },
   {
    "kod": "LG2",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 394.0,
     "cy": 395.5,
     "r": 12.0
    },
    "opis": "zasilanie silników"
   },
   {
    "kod": "LG3",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 447.5,
     "cy": 396.0,
     "r": 11.5
    },
    "opis": "wzmocnienie lewyego"
   },
   {
    "kod": "LA1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 271,
     "y": 501,
     "w": 52,
     "h": 38,
     "rx": 3
    },
    "opis": "ciąg silnika lewyego 100%"
   },
   {
    "kod": "LA2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 336,
     "y": 502,
     "w": 52,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika lewyego 75%"
   },
   {
    "kod": "LA3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 401,
     "y": 501,
     "w": 52,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika lewyego 50%"
   },
   {
    "kod": "LA4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 466,
     "y": 501,
     "w": 52,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika lewyego 0%"
   },
   {
    "kod": "LB1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 271,
     "y": 551,
     "w": 73,
     "h": 37,
     "rx": 3
    },
    "opis": "wzmocnij lewy górny manewrowy"
   },
   {
    "kod": "LB2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 358,
     "y": 551,
     "w": 72,
     "h": 37,
     "rx": 3
    },
    "opis": "wzmocnij lewy dolny manewrowy"
   },
   {
    "kod": "LB3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 444,
     "y": 551,
     "w": 73,
     "h": 37,
     "rx": 3
    },
    "opis": "manewrowe lewe: prosto (ciąg i dysze 50%)"
   },
   {
    "kod": "LR",
    "r": "oslona",
    "strefa": {
     "t": "rect",
     "x": 278,
     "y": 599,
     "w": 23,
     "h": 56,
     "rx": 2
    },
    "opis": "osłonięty: wzmocnij lewy silnik główny"
   },
   {
    "kod": "LT1",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 342,
     "y": 599,
     "w": 22,
     "h": 56,
     "rx": 2
    },
    "opis": "sync manewrowe ↔ lewy główny"
   },
   {
    "kod": "LT2",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 407,
     "y": 599,
     "w": 22,
     "h": 56,
     "rx": 2
    },
    "opis": "sync lewy główny ↔ środkowy"
   },
   {
    "kod": "LT3",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 471,
     "y": 599,
     "w": 22,
     "h": 56,
     "rx": 2
    },
    "opis": "sync lewy główny ↔ osłona rufowa"
   },
   {
    "kod": "ES",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 577,
     "y": 131,
     "w": 222,
     "h": 227,
     "rx": 18
    },
    "opis": "silnik środkowy: ciąg bieżący / zadany, maksimum, zasilanie, wzmocnienie"
   },
   {
    "kod": "SG1",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 634.5,
     "cy": 395.5,
     "r": 11.5
    },
    "opis": "skręt / łuk (różnica burt)"
   },
   {
    "kod": "SG2",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 688.0,
     "cy": 396.0,
     "r": 12.0
    },
    "opis": "zasilanie silników"
   },
   {
    "kod": "SG3",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 741.5,
     "cy": 396.0,
     "r": 11.5
    },
    "opis": "wzmocnienie środkowego"
   },
   {
    "kod": "SA1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 564,
     "y": 501,
     "w": 52,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika środkowyego 100%"
   },
   {
    "kod": "SA2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 630,
     "y": 501,
     "w": 51,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika środkowyego 75%"
   },
   {
    "kod": "SA3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 695,
     "y": 501,
     "w": 52,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika środkowyego 50%"
   },
   {
    "kod": "SA4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 760,
     "y": 501,
     "w": 52,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika środkowyego 0%"
   },
   {
    "kod": "SB1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 565,
     "y": 551,
     "w": 73,
     "h": 37,
     "rx": 3
    },
    "opis": "wyrównaj ciąg silników"
   },
   {
    "kod": "SB2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 652,
     "y": 551,
     "w": 72,
     "h": 37,
     "rx": 3
    },
    "opis": "równaj ciąg z mocą reaktora"
   },
   {
    "kod": "SB3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 738,
     "y": 551,
     "w": 73,
     "h": 37,
     "rx": 3
    },
    "opis": "wzmocnij wszystkie manewrowe"
   },
   {
    "kod": "SR",
    "r": "oslona",
    "strefa": {
     "t": "rect",
     "x": 572,
     "y": 597,
     "w": 23,
     "h": 59,
     "rx": 2
    },
    "opis": "osłonięty: wzmocnij środkowy silnik"
   },
   {
    "kod": "SC",
    "r": "czerwony",
    "strefa": {
     "t": "rect",
     "x": 667,
     "y": 605,
     "w": 42,
     "h": 43,
     "rx": 3
    },
    "opis": "STOP (ciąg trzech silników 0, koniec skrętu)"
   },
   {
    "kod": "SB4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 738,
     "y": 609,
     "w": 74,
     "h": 36,
     "rx": 3
    },
    "opis": "trzymaj kurs (koniec skrętu)"
   },
   {
    "kod": "EP",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 872,
     "y": 131,
     "w": 223,
     "h": 227,
     "rx": 18
    },
    "opis": "silnik prawy: ciąg bieżący / zadany, maksimum, zasilanie, wzmocnienie"
   },
   {
    "kod": "PG1",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 928.5,
     "cy": 396.0,
     "r": 11.5
    },
    "opis": "synchronizacja manewrowych prawych"
   },
   {
    "kod": "PG2",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 982.0,
     "cy": 396.0,
     "r": 12.0
    },
    "opis": "zasilanie silników"
   },
   {
    "kod": "PG3",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1036.0,
     "cy": 396.0,
     "r": 12.0
    },
    "opis": "wzmocnienie prawyego"
   },
   {
    "kod": "PA1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 858,
     "y": 501,
     "w": 52,
     "h": 38,
     "rx": 3
    },
    "opis": "ciąg silnika prawyego 100%"
   },
   {
    "kod": "PA2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 924,
     "y": 501,
     "w": 51,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika prawyego 75%"
   },
   {
    "kod": "PA3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 988,
     "y": 501,
     "w": 52,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika prawyego 50%"
   },
   {
    "kod": "PA4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 1054,
     "y": 501,
     "w": 51,
     "h": 37,
     "rx": 3
    },
    "opis": "ciąg silnika prawyego 0%"
   },
   {
    "kod": "PB1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 1032,
     "y": 551,
     "w": 73,
     "h": 37,
     "rx": 3
    },
    "opis": "wzmocnij prawy górny manewrowy"
   },
   {
    "kod": "PB2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 946,
     "y": 551,
     "w": 73,
     "h": 37,
     "rx": 3
    },
    "opis": "wzmocnij prawy dolny manewrowy"
   },
   {
    "kod": "PB3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 859,
     "y": 551,
     "w": 73,
     "h": 37,
     "rx": 3
    },
    "opis": "manewrowe prawe: prosto (ciąg i dysze 50%)"
   },
   {
    "kod": "PR",
    "r": "oslona",
    "strefa": {
     "t": "rect",
     "x": 1075,
     "y": 599,
     "w": 23,
     "h": 57,
     "rx": 2
    },
    "opis": "osłonięty: wzmocnij prawy silnik główny"
   },
   {
    "kod": "PT1",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1012,
     "y": 599,
     "w": 22,
     "h": 57,
     "rx": 2
    },
    "opis": "sync manewrowe ↔ prawy główny"
   },
   {
    "kod": "PT2",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 947,
     "y": 599,
     "w": 23,
     "h": 56,
     "rx": 2
    },
    "opis": "sync prawy główny ↔ środkowy"
   },
   {
    "kod": "PT3",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 883,
     "y": 599,
     "w": 23,
     "h": 56,
     "rx": 2
    },
    "opis": "sync prawy główny ↔ osłona rufowa"
   }
  ]
 },
 "L6": {
  "nazwa": "Nawigacja",
  "tlo": "assets/wnetrza/isd-pulpit-l6.webp",
  "W": 1376,
  "H": 768,
  "strefa": {
   "x": 172,
   "y": 91,
   "w": 1032,
   "h": 585
  },
  "elementy": [
   {
    "kod": "SL",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 178,
     "y": 130,
     "w": 36,
     "h": 315,
     "rx": 3
    },
    "opis": "skręt w lewo — silniki manewrowe (man_skret_l, domyślnie 0)"
   },
   {
    "kod": "E2",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 239,
     "y": 128,
     "w": 242,
     "h": 224,
     "rx": 18
    },
    "opis": "kompas: kurs, kurs zadany, prędkość i prędkość zadana, skręt"
   },
   {
    "kod": "A1",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 279.5,
     "cy": 399.0,
     "r": 12.5
    },
    "opis": "kurs osiągnięty"
   },
   {
    "kod": "A2",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 356.5,
     "cy": 399.0,
     "r": 12.5
    },
    "opis": "ostrzeżenie o kolizji (ciało albo jednostka na kursie)"
   },
   {
    "kod": "A3",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 433.0,
     "cy": 399.0,
     "r": 13.0
    },
    "opis": "w studni grawitacyjnej (skok niemożliwy)"
   },
   {
    "kod": "E1",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 524,
     "y": 128,
     "w": 328,
     "h": 319,
     "rx": 26
    },
    "opis": "układ wokół okrętu: planety, trasa autopilota, wektor ruchu, cel, inne jednostki (dotyk — wskaż cel)"
   },
   {
    "kod": "E3",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 895,
     "y": 128,
     "w": 242,
     "h": 224,
     "rx": 18
    },
    "opis": "cel i autopilot: lista celów (dotyk), odległość, czas dolotu, kurs ręczny z klawiatury"
   },
   {
    "kod": "G1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 898,
     "y": 385,
     "w": 68,
     "h": 36,
     "rx": 3
    },
    "opis": "ekran układu — skala: blisko"
   },
   {
    "kod": "G2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 984,
     "y": 385,
     "w": 69,
     "h": 36,
     "rx": 3
    },
    "opis": "ekran układu — skala: układ"
   },
   {
    "kod": "G3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 1070,
     "y": 385,
     "w": 68,
     "h": 36,
     "rx": 3
    },
    "opis": "ekran układu — skala: cały układ"
   },
   {
    "kod": "SP",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 1162,
     "y": 129,
     "w": 36,
     "h": 316,
     "rx": 3
    },
    "opis": "skręt w prawo — silniki manewrowe (man_skret_p, domyślnie 0)"
   },
   {
    "kod": "F1",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 177,
     "y": 528,
     "w": 20,
     "h": 111,
     "rx": 2
    },
    "opis": "moc manewrowych lewych (nav_man_l)"
   },
   {
    "kod": "F2",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 228,
     "y": 529,
     "w": 20,
     "h": 110,
     "rx": 2
    },
    "opis": "moc manewrowych prawych (nav_man_p)"
   },
   {
    "kod": "F3",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 279,
     "y": 528,
     "w": 20,
     "h": 111,
     "rx": 2
    },
    "opis": "kąt dysz lewych (katdysz_l)"
   },
   {
    "kod": "F4",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 329,
     "y": 528,
     "w": 20,
     "h": 111,
     "rx": 2
    },
    "opis": "kąt dysz prawych (katdysz_p)"
   },
   {
    "kod": "F5",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 380,
     "y": 527,
     "w": 20,
     "h": 113,
     "rx": 2
    },
    "opis": "przechył (przechyl)"
   },
   {
    "kod": "F6",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 430,
     "y": 528,
     "w": 20,
     "h": 111,
     "rx": 2
    },
    "opis": "trym pochylenia (trym_poch)"
   },
   {
    "kod": "F7",
    "r": "fader",
    "strefa": {
     "t": "rect",
     "x": 481,
     "y": 528,
     "w": 20,
     "h": 111,
     "rx": 2
    },
    "opis": "trym odchylenia (trym_odch)"
   },
   {
    "kod": "K1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 552,
     "y": 508,
     "w": 80,
     "h": 38,
     "rx": 3
    },
    "opis": "kurs na cel"
   },
   {
    "kod": "K2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 649,
     "y": 508,
     "w": 79,
     "h": 38,
     "rx": 3
    },
    "opis": "wejdź na orbitę celu"
   },
   {
    "kod": "K3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 745,
     "y": 508,
     "w": 79,
     "h": 38,
     "rx": 3
    },
    "opis": "zatrzymaj (hamuj do zera)"
   },
   {
    "kod": "K4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 841,
     "y": 508,
     "w": 79,
     "h": 38,
     "rx": 3
    },
    "opis": "trzymaj kurs"
   },
   {
    "kod": "K5",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 552,
     "y": 561,
     "w": 79,
     "h": 39,
     "rx": 3
    },
    "opis": "zawróć (kurs przeciwny)"
   },
   {
    "kod": "K6",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 649,
     "y": 561,
     "w": 79,
     "h": 39,
     "rx": 3
    },
    "opis": "oznacz punkt na ekranie"
   },
   {
    "kod": "K7",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 745,
     "y": 561,
     "w": 79,
     "h": 38,
     "rx": 3
    },
    "opis": "wyczyść cel"
   },
   {
    "kod": "K8",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 841,
     "y": 561,
     "w": 80,
     "h": 39,
     "rx": 3
    },
    "opis": "wyrównaj nawigację"
   },
   {
    "kod": "K9",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 551,
     "y": 615,
     "w": 371,
     "h": 39,
     "rx": 3
    },
    "opis": "AUTOPILOT DO CELU (lot na fizyce silników, ciąg ustawia komputer)"
   },
   {
    "kod": "T1",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 966,
     "y": 512,
     "w": 27,
     "h": 57,
     "rx": 2
    },
    "opis": "synchronizacja: nawigacja ↔ manewrowe lewe"
   },
   {
    "kod": "T2",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1031,
     "y": 512,
     "w": 27,
     "h": 57,
     "rx": 2
    },
    "opis": "synchronizacja: nawigacja ↔ manewrowe prawe"
   },
   {
    "kod": "T3",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1096,
     "y": 512,
     "w": 27,
     "h": 57,
     "rx": 2
    },
    "opis": "synchronizacja: nawigacja ↔ sensory"
   },
   {
    "kod": "T4",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1161,
     "y": 512,
     "w": 28,
     "h": 58,
     "rx": 2
    },
    "opis": "synchronizacja: nawigacja ↔ grawitacja"
   },
   {
    "kod": "R1",
    "r": "oslona",
    "strefa": {
     "t": "rect",
     "x": 967,
     "y": 594,
     "w": 27,
     "h": 58,
     "rx": 2
    },
    "opis": "osłonięty: UNIK AWARYJNY (pełny skręt i wzmocnienie manewrowych)"
   },
   {
    "kod": "SC",
    "r": "czerwony",
    "strefa": {
     "t": "rect",
     "x": 1024,
     "y": 601,
     "w": 46,
     "h": 45,
     "rx": 4
    },
    "opis": "STOP NAWIGACJI (autopilot wył., ciąg 0, koniec skrętu)"
   },
   {
    "kod": "T5",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1099,
     "y": 594,
     "w": 27,
     "h": 59,
     "rx": 2
    },
    "opis": "ster: ręczny / autopilot"
   },
   {
    "kod": "L",
    "r": "lampa",
    "strefa": {
     "t": "circle",
     "cx": 1177.5,
     "cy": 623.0,
     "r": 18.5
    },
    "opis": "autopilot prowadzi"
   }
  ]
 },
 "P3": {
  "nazwa": "Kontrola ognia",
  "tlo": "assets/wnetrza/isd-pulpit-p3.webp",
  "W": 1376,
  "H": 768,
  "strefa": {
   "x": 172,
   "y": 91,
   "w": 1032,
   "h": 585
  },
  "elementy": [
   {
    "kod": "SL",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 208,
     "y": 134,
     "w": 38,
     "h": 314,
     "rx": 3
    },
    "opis": "tempo ognia lewej baterii (maks.)"
   },
   {
    "kod": "E2",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 285,
     "y": 153,
     "w": 184,
     "h": 184,
     "rx": 15
    },
    "opis": "stan baterii i dział jonowych"
   },
   {
    "kod": "E1",
    "r": "ekran",
    "strefa": {
     "t": "rect",
     "x": 541,
     "y": 144,
     "w": 294,
     "h": 293,
     "rx": 23
    },
    "opis": "siatka taktyczna: wskazanie celu"
   },
   {
    "kod": "SP",
    "r": "suwak",
    "strefa": {
     "t": "rect",
     "x": 1130,
     "y": 134,
     "w": 38,
     "h": 314,
     "rx": 3
    },
    "opis": "tempo ognia prawej baterii (maks.)"
   },
   {
    "kod": "K1",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 231,
     "y": 504,
     "w": 134,
     "h": 39,
     "rx": 3
    },
    "opis": "przydziel cel lewej baterii"
   },
   {
    "kod": "K2",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 378,
     "y": 504,
     "w": 134,
     "h": 39,
     "rx": 3
    },
    "opis": "BLOKADA LEWEJ"
   },
   {
    "kod": "K3",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 524,
     "y": 504,
     "w": 135,
     "h": 39,
     "rx": 3
    },
    "opis": "SALWA LEWA"
   },
   {
    "kod": "K4",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 672,
     "y": 504,
     "w": 134,
     "h": 39,
     "rx": 3
    },
    "opis": "ZAPOROWY LEWA"
   },
   {
    "kod": "K5",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 818,
     "y": 504,
     "w": 135,
     "h": 38,
     "rx": 3
    },
    "opis": "WYRÓWNAJ NA CEL"
   },
   {
    "kod": "K6",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 231,
     "y": 553,
     "w": 134,
     "h": 39,
     "rx": 3
    },
    "opis": "przydziel cel prawej baterii"
   },
   {
    "kod": "K7",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 378,
     "y": 554,
     "w": 134,
     "h": 38,
     "rx": 3
    },
    "opis": "BLOKADA PRAWEJ"
   },
   {
    "kod": "K8",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 524,
     "y": 554,
     "w": 135,
     "h": 38,
     "rx": 3
    },
    "opis": "SALWA PRAWA"
   },
   {
    "kod": "K9",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 672,
     "y": 554,
     "w": 133,
     "h": 38,
     "rx": 3
    },
    "opis": "ZAPOROWY PRAWA"
   },
   {
    "kod": "K10",
    "r": "klawisz",
    "strefa": {
     "t": "rect",
     "x": 818,
     "y": 554,
     "w": 134,
     "h": 38,
     "rx": 3
    },
    "opis": "TEMPO = REAKTOR"
   },
   {
    "kod": "T1",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1050,
     "y": 505,
     "w": 26,
     "h": 60,
     "rx": 2
    },
    "opis": "synchronizacja z konsolą sensorów"
   },
   {
    "kod": "T2",
    "r": "przelacznik",
    "strefa": {
     "t": "rect",
     "x": 1111,
     "y": 505,
     "w": 26,
     "h": 60,
     "rx": 2
    },
    "opis": "synchronizacja IFF z myśliwcami"
   },
   {
    "kod": "R1",
    "r": "oslona",
    "strefa": {
     "t": "rect",
     "x": 1050,
     "y": 585,
     "w": 26,
     "h": 61,
     "rx": 2
    },
    "opis": "osłonięty: WZMOCNIJ SALWĘ"
   }
  ]
 }
};
