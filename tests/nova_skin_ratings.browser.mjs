import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture, browser, browserErrors, args } from './nova_skin_appearance.browser.mjs';

const selector = '[data-mobile-rating="imdb"] b';
let scenarios = 0;
async function capture(page) {
  await page.evaluate(() => {
    novaFixture.focus('item:1');
    window.ratingRefs = { hero: document.querySelector('.nm-hero'), image: document.querySelector('.nm-art img'), cards: [...document.querySelectorAll('.nova-card')], focus: novaFixture.currentFocus() };
  });
}
async function preserved(page) {
  assert.equal(await page.evaluate(() => ratingRefs.hero === document.querySelector('.nm-hero') && ratingRefs.image === document.querySelector('.nm-art img') && ratingRefs.cards.every((node, index) => node === document.querySelectorAll('.nova-card')[index]) && ratingRefs.focus === novaFixture.currentFocus()), true, 'rating response changes only the score, preserving artwork, cards and focus');
}
try {
  const page = await fixture('mobile', { nativeFilter: true, count: 2 }, 390, 844);
  try {
    await page.evaluate(() => {
      window.ratingCalls = [];
      Lampa.Api = { sources: { tmdb: { get(url, params, ok) {
        if (url.includes('/season/')) { ok({ episodes: [] }); return; }
        ratingCalls.push(['metadata', url]);
        setTimeout(() => ok({ id: 71769, vote_average: 8.3, external_ids: { imdb_id: 'tt4604612' } }), 30);
      } } } };
      Lampa.Reguest = function () {
        this.timeout = () => {};
        this.clear = () => {};
        this.silent = (url, ok) => { ratingCalls.push(['rating', url]); window.completeRating = ok; };
      };
      fixtureActivity.movie.id = 71769;
      delete fixtureActivity.movie.imdb_rating;
      delete fixtureActivity.movie.imdb_id;
      novaFixture.render();
    });
    await capture(page);
    await page.waitForFunction(() => !!window.completeRating);
    assert.equal(await page.locator(selector).textContent(), '…');
    assert.deepEqual(await page.evaluate(() => ratingCalls.map(call => call[0])), ['metadata', 'rating']);
    assert.match(await page.evaluate(() => ratingCalls[1][1]), /id=tt4604612$/);
    await page.evaluate(() => completeRating([{ imdbId: 'tt4604612', rating: 7.7, votes: 65493 }]));
    assert.equal(await page.locator(selector).textContent(), '7.7', 'no initial IMDb field and no manual redraw needed');
    await preserved(page);
    assert.equal(await page.locator('.nm-rating--quality b').textContent(), 'FHD');
    assert.equal(await page.locator('[data-mobile-rating="tmdb"] b').textContent(), '8.3');
    await page.evaluate(() => { fixtureActivity.movie.imdb_rating = 8.1; });
    await page.waitForFunction(() => document.querySelector('[data-mobile-rating="imdb"] b').textContent === '8.1');
    await preserved(page);
    await page.evaluate(() => novaFixture.render());
    assert.equal(await page.evaluate(() => ratingCalls.length), 2, 'repeat render uses the cached exact lookup');
    scenarios++;

    await page.evaluate(() => {
      fixtureActivity.movie.id = 278;
      fixtureActivity.movie.imdb_id = 'tt0111161';
      delete fixtureActivity.movie.imdb_rating;
      novaFixture.render();
    });
    await page.waitForFunction(() => ratingCalls.filter(call => call[0] === 'rating').length === 2);
    await page.evaluate(() => { window.delayedRating = completeRating; novaFixture.apply('nova'); });
    await page.evaluate(() => delayedRating([{ imdbId: 'tt0111161', rating: 9.3, votes: 3268305 }]));
    assert.equal(await page.locator('.nm-hero').count(), 0, 'late response does not restore a closed mobile layout');
    await page.evaluate(() => novaFixture.apply('mobile'));
    assert.equal(await page.locator(selector).textContent(), '9.3', 'return to Mobile uses the completed cache');
    assert.equal(await page.evaluate(() => ratingCalls.filter(call => call[0] === 'rating').length), 2);
    assert.deepEqual(browserErrors.get(page), []);
    scenarios++;
  } finally { await page.close(); }

  const late = await fixture('mobile', { nativeFilter: true, count: 2 }, 390, 844);
  try {
    await late.evaluate(() => {
      window.lateRatingRequests = 0;
      Lampa.Reguest = function () {
        this.timeout = () => {}; this.clear = () => {};
        this.silent = (url, ok, fail) => { lateRatingRequests++; window.lateRatingOk = ok; setTimeout(fail, 20); };
      };
      fixtureActivity.movie.id = 424242;
      delete fixtureActivity.movie.imdb_id;
      delete fixtureActivity.movie.imdb_rating;
      novaFixture.render();
      fixtureActivity.movie.imdb_id = 'tt4154796';
    });
    await late.waitForFunction(() => lateRatingRequests === 1, undefined, { timeout: 2500 });
    await late.waitForFunction(() => document.querySelector('[data-mobile-rating="imdb"] b').textContent === '—');
    assert.equal(await late.evaluate(() => lateRatingRequests), 1, 'late external ID starts an exact lookup without manual redraw');
    await late.evaluate(() => {
      const before = Date.now;
      Date.now = () => before() + 5 * 60000 + 1;
      novaFixture.render();
    });
    await late.waitForFunction(() => lateRatingRequests === 2, undefined, { timeout: 2000 });
    await late.evaluate(() => { fixtureActivity.movie.imdb_rating = 8.4; });
    await late.waitForFunction(() => document.querySelector('[data-mobile-rating="imdb"] b').textContent === '8.4');
    assert.deepEqual(browserErrors.get(late), []);
    scenarios++;
  } finally { await late.close(); }

  if (args['--live'] === 'true') {
    const lampa = readFileSync(args['--lampa'], 'utf8');
    const start = lampa.indexOf('\tfunction Request() {');
    const end = lampa.indexOf('\n\tvar network$a = new Request();', start);
    assert.ok(start > 0 && end > start, 'use the real Lampa Reguest implementation');
    const request = lampa.slice(start, end);
    // Use the same public TMDB client key as this real Lampa build, without
    // copying it into production or printing it in test output.
    const tmdbKey = lampa.match(/function key\$2\(\) \{\s*return '([a-f0-9]{32})';/)[1];
    for (const [name, id, tmdb, film] of [['film', 'tt0111161', 278, true], ['series', 'tt4604612', 71769, false]]) {
      const live = await fixture('mobile', { nativeFilter: true, film, count: 2 }, 390, 844);
      try {
        const fetchedIds = [];
        live.on('request', request => { const url = new URL(request.url()); if (url.hostname === 'api.agregarr.org') fetchedIds.push(url.searchParams.get('id')); });
        await live.route('https://api.agregarr.org/**', route => route.continue());
        await live.route('https://api.themoviedb.org/**', route => route.continue());
        await live.addScriptTag({ content: `(function(){
          function Subscribe$2(){return {send(){}};}
          const object$2={cub_mirrors:[],cub_domain:'fixture.invalid'};
          const Arrays={extend:(target,source)=>Object.assign(target,source),isObject:value=>value&&typeof value==='object'};
          const Storage={field:()=>false,get:(key,fallback)=>fallback};
          const Mirrors={connected:()=>true}, Lang=Lampa.Lang;
          ${request}
          Lampa.Reguest=Request;
        })();` });
        await live.evaluate(({ tmdb, tmdbKey }) => {
          Lampa.Api = { sources: { tmdb: { get(path, params, ok, fail) {
            const request = new Lampa.Reguest();
            request.timeout(8000);
            request.silent('https://api.themoviedb.org/3/' + path + (path.includes('?') ? '&' : '?') + 'api_key=' + tmdbKey, ok, fail);
          } } } };
          fixtureActivity.movie.id = tmdb;
          fixtureActivity.movie.vote_average = 0;
          delete fixtureActivity.movie.imdb_id;
          delete fixtureActivity.movie.imdb_rating;
          novaFixture.render();
        }, { tmdb, tmdbKey });
        await capture(live);
        await live.waitForFunction(() => Number(document.querySelector('[data-mobile-rating="imdb"] b').textContent) > 0, undefined, { timeout: 15000 });
        const actual = await live.locator(selector).textContent();
        const actualTmdb = await live.locator('[data-mobile-rating="tmdb"] b').textContent();
        assert.ok(Number(actual) > 0 && Number(actual) <= 10);
        assert.ok(Number(actualTmdb) > 0 && Number(actualTmdb) <= 10);
        assert.deepEqual(fetchedIds, [id], 'TMDB mapping selects the exact expected IMDb title');
        assert.equal(await live.evaluate(() => fixtureActivity.movie.vote_average), 0, 'TMDB score genuinely came from its API');
        assert.equal(await live.evaluate(() => fixtureActivity.movie.imdb_rating), undefined, 'score genuinely came from live IMDb lookup, not a prefilled card');
        await preserved(live);
        assert.deepEqual(browserErrors.get(live), []);
        await live.evaluate(() => { novaFixture.focus('hero'); });
        await live.screenshot({ path: join(args['--output'], `live-imdb-${name}.png`), fullPage: true });
        console.log(`${name} ${id}: live TMDB ${actualTmdb}, IMDb ${actual}, actual Lampa Reguest + browser CORS passed`);
        scenarios++;
      } finally { await live.close(); }
    }
  }
  console.log(`${scenarios} rating browser scenarios passed`);
} finally { await browser.close(); }
