// Profile wizualne świata Star Wars. Nazwy bez rozróżnienia wielkości liter i znaków.
// Źródło listy i opisów https://en.wikipedia.org/wiki/List_of_Star_Wars_planets_and_moons
// Część opisów pochodzi z Wookieepedii (CC BY-SA 3.0). Profile są własną interpretacją graficzną.
const GRUPY = {
  miasto: ['Coruscant', 'Nar Shaddaa', 'Denon', 'Taris', 'Daiyu', 'Hosnian Prime'],
  przemysl: ['Corellia', 'Kuat', 'Fondor', 'Bracca', 'Lotho Minor', 'Bonadan'],
  pustynia: ['Tatooine', 'Tatooinee', 'Tatooine II', 'Arvala-7', 'Atollon', 'Cantonica',
    'Ferrix', 'Florrum', 'Geonosis', 'Jakku', 'Jedha', 'Mapuzo', 'Pasaana', 'Jabiim',
    'Lahmu', 'Ryloth', 'Ruusan', 'N’zoth', 'Abafar'],
  ocean: ['Mon Cala', 'Mon Calamari', 'Calamari', 'Ahch-To', 'Ando', 'Castilon',
    'Kamino', 'Manaan', 'Pabu', 'Pillio', 'Scarif', 'Selonia', 'Nur', 'Niamos'],
  magma: ['Mustafar', 'Sullust', 'Nevarro', 'Luunata'],
  lod: ['Hoth', 'Ilum', 'Ando Prime', 'Alzoc III', 'Barton IV', 'Scipio',
    'Kijimi', 'Vandor', 'Sienar TF73', 'Observatory Moon', 'Krownest'],
  las: ['Kashyyyk', 'Ajan Kloss', 'Akiva', 'Alaris Prime', 'Alderaan', 'Aldhani',
    'Felucia', 'Endor (moon)', 'Endor', 'Yavin 4', 'Yavin IV', 'Khofar', 'Numidian Prime',
    'Seatos', 'Takodana', 'Dromund Kaas', 'Ithor', 'Thyferra', 'Devaron', 'Onderon',
    'Ossus', 'Wayland', 'Dxun', 'Malastare'],
  bagno: ['Mimban', 'Myrkr', 'Rodia'],
  ziemia: ['Naboo', 'Chandrila', 'Batuu', 'Maridun',
    'Mina-Rau', 'Lothal', 'Dantooine', 'Savareen', 'Serenno', 'Shili', 'Vardos', 'Tanalorr'],
  skaly: ['Kessel', 'Agamar', 'Anoth', 'Eadu', 'Jelucan', 'Koboh', 'Peridea', 'Zeffo',
    'Utapau', 'Moraband', 'Korriban', 'Dathomir', 'Wobani', 'Crait',
    'Rattatak', 'Anaxes'],
  gaz: ['Bespin', 'Endor (planet)', 'Jestefad', 'Yavin'],
  krysztaly: ['Christophsis', 'Mygeeto'],
};
const normalizuj = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ł/gi, 'l').toLowerCase().replace(/[^a-z0-9]/g, '');
const profile = new Map(Object.entries(GRUPY).flatMap(([profil, nazwy]) =>
  nazwy.map((nazwa) => [normalizuj(nazwa), profil])));
export function profilPlanetyZNazwy(nazwa) { return profile.get(normalizuj(nazwa)) || null; }
