// Jednostka handlowa. Śmigacz zajmuje w modelu 1 t ładowni.
export const jednostkaTowaru = (kod) => kod === 'smigacze' ? 'szt.' : 't';
export const cenaJednostki = (kod) => 'kr/' + (kod === 'smigacze' ? 'szt.' : 't');
export const iloscTowaru = (n, kod, miejsca = 1) =>
  Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca }) + ' ' + jednostkaTowaru(kod);
