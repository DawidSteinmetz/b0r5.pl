// Sylwetka Kom'rka (Gauntlet) z góry, ze zdjęcia modelu od użytkownika: środkowy kadłub z ostrym dziobem i dwa skośne
// skrzydła, spięte z tyłu piastą; między kadłubem a skrzydłami wąskie szczeliny do przodu (trójząb dziobu).
// Współrzędne [przód, bok] w połówkach długości: dziób = +1, rufa = −1; rozpiętość ±1,08. Jeden zamknięty obrys
// (mapa: sylwetkaKomrk / sylwetkaOkretu, pulpit osłon, przekrój maszynowni).
const POL = [
  [0.722, 0.104], [0.443, 0.198], [-0.252, 0.219], [-0.217, 0.268], [0.913, 0.289], [1, 0.348], [0.548, 0.477], [-0.304, 0.72],
  [-0.461, 1.068], [-0.67, 1.078], [-0.861, 0.974], [-0.983, 0.765], [-1, 0.435], [-0.913, 0.243], [-0.861, 0.191],
];
export const KOMRK = [[0.861, 0], ...POL.map(([f, s]) => [f, -s]), ...POL.slice().reverse()];
