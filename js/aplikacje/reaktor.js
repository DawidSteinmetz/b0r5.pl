// Reaktor: skrót do stanowiska 2 kokpitu Kom'rka — pulpitu głównego reaktora (reaktor_panel.js; serwer: api/kokpit.php,
// kokpit_stan → `reaktor`, zapis kokpit_reaktor). Ten sam widok co Kokpit (kokpit_stanowiska.js), strzałka przełącza dalej.

import { zegarSwiata } from '../rdzen/narzedzia.js';
import { uruchomKokpit } from './kokpit_stanowiska.js';

const IKONA = '<circle cx="24" cy="24" r="8"/><circle cx="24" cy="24" r="17"/><path d="M24 7v9M24 32v9M7 24h9M32 24h9"/>';

export default {
  id: 'reaktor',
  nazwa: 'Reaktor',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.kokpit,
  uruchom: (w) => uruchomKokpit(w, 1),
};
