// Kokpit: stanowiska kokpitu myśliwca-transportowca Kom'rk (api/kokpit.php). Ikona jest na pulpicie, gdy postać jest
// na pokładzie Kom'rka; pulpity działają w kokpicie. Widok i przełączanie stanowisk strzałką: kokpit_stanowiska.js;
// Kokpit otwiera się na stanowisku 1 — konsoli osłon (kokpit_panel.js).

import { zegarSwiata } from '../rdzen/narzedzia.js';
import { uruchomKokpit } from './kokpit_stanowiska.js';

export { echaRadaru } from './kokpit_stanowiska.js';

const IKONA = '<path d="M6 30l8-16h20l8 16"/><path d="M14 14l6 16M34 14l-6 16"/><path d="M4 30h40v6H4z"/><path d="M12 40h6M30 40h6"/>';

export default {
  id: 'kokpit',
  nazwa: 'Kokpit',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.kokpit,
  uruchom: (w) => uruchomKokpit(w, 0),
};
