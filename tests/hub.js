'use strict';
// The game hub at the domain root. Its files live in their own repository, Zenif74/zenif74.github.io.
// Usage:  node tests/hub.js                    checks https://zenif74.github.io/
//         node tests/hub.js <folder>           checks a local copy of the hub (its links to games lead nowhere, so that step is skipped)
const path = require('path'); const { chromium, suite, serve } = require('./lib');
const T = suite('hub');
(async () => {
  const dir = process.argv[2], S = dir ? await serve(path.resolve(dir)) : { url: 'https://zenif74.github.io/', close() {} };
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(), errs = [], tag = w + 'x' + h; p.setDefaultTimeout(20000);
    p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !dir) errs.push(m.text()); }); p.on('response', r => { if (r.status() >= 400 && !(dir && /port-valor/.test(r.url()))) errs.push(r.status() + ' ' + r.url()); });
    try {
      await p.goto(S.url); const g = await p.evaluate(() => ({ n: GAMES.length, links: [...document.querySelectorAll('#games a')].map(a => [a.getAttribute('href'), a.textContent]), wide: document.documentElement.scrollWidth, ext: performance.getEntriesByType('resource').filter(r => !r.name.startsWith(location.origin)).length }));
      T.ok(`${tag}: one link per entry in games.js, Port Valor first, as port-valor/`, g.n >= 1 && g.links.length === g.n && g.links[0][0] === 'port-valor/' && /Port Valor/.test(g.links[0][1]), g);
      T.ok(`${tag}: fits the screen and needs nothing from other sites`, g.wide <= w && g.ext === 0, g);
      const box = await p.locator('#games a').first().boundingBox(); T.ok(`${tag}: the first game is on screen without scrolling`, box.y + 120 < h, box);
      const add = await p.evaluate(() => { showGames([...GAMES, { title: '<b>Next</b> game', category: 'Puzzle', path: 'next-game/' }]); const a = [...document.querySelectorAll('#games a')].pop(); const r = { n: document.querySelectorAll('#games a').length, href: a.getAttribute('href'), t: a.textContent, tag: !!a.querySelector('b'), wide: document.documentElement.scrollWidth }; showGames(GAMES); return r; });
      T.ok(`${tag}: a new game needs only title, category and path`, add.href === 'next-game/' && add.t.includes('<b>Next</b> game') && !add.tag && add.wide <= w, add);
      if (!dir) { await p.locator('#games a').first().click(); await p.waitForURL('**/port-valor/'); await p.waitForSelector('#nav button'); T.ok(`${tag}: the link opens the game at /port-valor/`, new URL(p.url()).pathname === '/port-valor/', p.url()); }
    } catch (e) { T.ok(tag + ' (threw)', false, String(e).slice(0, 250)); }
    T.ok(`${tag}: no 404 and no console error`, errs.length === 0, errs); await ctx.close();
  }
  await b.close(); S.close(); T.done();
})();
