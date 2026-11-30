import { useEffect, useRef } from 'react';

// Poll-hook die zuinig omgaat met de KV-limieten: hij vuurt alleen als het
// tabblad zichtbaar is. Gaat het tabblad naar de achtergrond (of vergeet
// iemand het scherm open te laten staan), dan stopt het pollen vanzelf en
// hervat het bij terugkeer. Scheelt honderden verzoeken bij een vergeten tab.
export function usePoll(fn, intervalMs, actief = true) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!actief) return undefined;
    let timer = null;

    const tick = () => { if (!document.hidden) fnRef.current(); };
    const start = () => {
      if (timer) return;
      tick(); // meteen één keer bij (her)start
      timer = setInterval(tick, intervalMs);
    };
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };

    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) start();

    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [intervalMs, actief]);
}

// Slimmer peilen (de zaal): snel vlak na een verandering, en zolang er niets
// verandert steeds wat trager, tot `traag`. KV kan niet zelf melden dat er
// iets veranderde, dus elk toestel vraagt het; bijna altijd is het antwoord
// "niets nieuws", en elke vraag is een verzoek aan de Worker plus een
// leesactie. Zo halveert een zaalavond ongeveer.
//   fn:     geeft false als er niets veranderde (dan trager), anders sneller
//   snel:   de wachttijd vlak na een verandering
//   traag:  de langste wachttijd
//   sleutel: verandert hij (een nieuwe fase of ronde), dan meteen en weer snel
// Een verborgen tabblad peilt niet; terug op het tabblad meteen, en weer snel.
export function useSlimPoll(fn, { snel, traag = snel, factor = 1.5, actief = true, sleutel = null }) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!actief) return undefined;
    let timer = null;
    let wacht = snel;
    let loopt = false;
    let nogEens = false; // gevraagd terwijl er een peiling liep: daarna meteen
    let weg = false;

    const plan = () => {
      clearTimeout(timer);
      timer = weg || document.hidden ? null : setTimeout(tick, wacht);
    };
    const tick = async () => {
      timer = null;
      if (weg || document.hidden) return;
      if (loopt) { nogEens = true; return; }
      loopt = true;
      let veranderd = true;
      try { veranderd = (await fnRef.current()) !== false; } catch { /* de volgende keer */ }
      loopt = false;
      if (nogEens) { nogEens = false; wacht = snel; tick(); return; }
      wacht = veranderd ? snel : Math.min(traag, Math.round(wacht * factor));
      plan();
    };
    const onVisibility = () => {
      if (document.hidden) { clearTimeout(timer); timer = null; return; }
      wacht = snel;
      tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) tick();

    return () => { weg = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [snel, traag, factor, actief, sleutel]);
}
