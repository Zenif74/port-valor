'use strict';
// Traffic soak: 45 s of free roam downtown with the player standing still; counts how cars got unstuck
// (go-round vs the old ghost pass), how long the worst car sat stuck, and the most cars driving at once.
// Usage: node tests/traffic.js
const { open, free } = require('./lib');
(async () => {
  const { b, p, errs } = await open({ wait: 500 });
  await free(p);
  const r = await p.evaluate(async () => {
    const st = { rounds: 0, ghosts: 0, worstStuck: 0, cars: 0 };
    player.x = XS[5] + PO; player.y = YS[6] + PO; cam.x = player.x; cam.y = player.y;
    const seen = new WeakMap(); const t0 = performance.now();
    while (performance.now() - t0 < 45000) {
      await new Promise(r => setTimeout(r, 100));
      for (const c of activeCars) { if (!c.ai || !c.driver) continue; const s = seen.get(c) || {}; 
        if (c.ai.revT > 0 && !s.rev) st.rounds++; if (c.ai.ghost > 0 && !s.gh) st.ghosts++;
        seen.set(c, { rev: c.ai.revT > 0, gh: c.ai.ghost > 0 }); st.worstStuck = Math.max(st.worstStuck, c.ai.stuckT || 0); }
      st.cars = Math.max(st.cars, activeCars.filter(c => c.ai && c.driver).length);
    }
    st.worstStuck = +st.worstStuck.toFixed(1); return st;
  });
  r.errors = errs; console.log(JSON.stringify(r)); await b.close();
})();
