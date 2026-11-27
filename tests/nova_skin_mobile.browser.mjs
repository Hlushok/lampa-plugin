import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fixture, browser, browserErrors, args } from './nova_skin_appearance.browser.mjs';

const statuses = [
  { source: 'empty', title: 'Без результату', ghost: true },
  { source: 'found', title: 'Знайдено', selected: true, ghost: false },
  { source: 'unknown', title: 'Ще перевіряється' },
  { source: 'other', title: 'Інше джерело', ghost: false }
];
let count = 0;
async function activate(page, selector) {
  if (await page.evaluate(() => 'ontouchstart' in window)) await page.locator(selector).tap();
  else await page.locator(selector).click();
  // The real Lampa Controller dispatches hover:enter 20ms after a click.
  await page.waitForTimeout(50);
}
try {
  for (const [width, height] of [[320, 740], [390, 844], [430, 932], [844, 390], [1024, 768]]) {
    const page = await fixture('mobile', { count: 24, sourceStates: statuses.map(s => ({ ...s })), nativeFilter: true,
      input: 'mouse', touch: true, nativeScroll: true, longText: width === 320, art: width !== 430 }, width, height);
    try {
      assert.equal(await page.locator('.nova-layout--mobile').count(), 1);
      assert.ok(await page.locator('.nm-title').textContent());
      assert.equal(await page.locator('.nm-play:visible').count(), 1);
      assert.equal(await page.locator('.nm-hero .selector[data-nova-focus="hero"]').count(), 1);
      assert.equal(await page.locator('.nm-rating--score').count(), 2, 'both rating slots remain present while metadata loads');
      assert.deepEqual(await page.locator('.nm-rating--score small').allTextContents(), ['TMDB', 'IMDb']);
      assert.equal(await page.locator('.nm-rating--score b').first().textContent(), '8.3');
      assert.equal(await page.locator('[data-mobile-rating="imdb"] b').textContent(), '—', 'no numeric score is invented when the source is unavailable');
      assert.equal(await page.locator('.nm-rating--quality small').textContent(), 'Якість');
      assert.equal(await page.locator('.nm-rating--quality b').textContent(), 'FHD', 'quality comes from the native Online result');
      assert.equal(await page.locator('.nm-cover .nm-play').count(), 1, 'playback stays over the poster as in the reference');
      assert.equal(await page.locator('.nm-favorite,.nm-section').count(), 0, 'no invented favorite block or episode heading');
      assert.equal(await page.locator('.nm-episode').count(), 24, 'all collected episodes remain accessible without a hidden page selector');
      assert.equal(await page.locator('[data-nova-focus="jump"]').count(), 0);
      assert.equal(await page.locator('.nm-art:visible').count(), width === 430 ? 0 : 1);
      const geometry = await page.evaluate(() => {
        const root = document.querySelector('.nova-layout--mobile');
        const title = root.querySelector('.nm-title').getBoundingClientRect();
        return { viewport: innerWidth, right: root.getBoundingClientRect().right, title: title.right,
          overflow: document.documentElement.scrollWidth > innerWidth + 2 };
      });
      assert.equal(geometry.overflow, false, JSON.stringify(geometry));
      assert.ok(geometry.title <= width + 1);
      const cover = await page.locator('.nm-cover').boundingBox();
      if (width !== 430) assert.ok(Math.abs(cover.height / cover.width - .64) < .015, 'reference poster proportions');
      const originalHero = await page.locator('.nm-hero').evaluate(node => { window.referenceHero = node; return !!node; });
      assert.ok(originalHero);
      await activate(page, '[data-nova-focus="mobile:view"]');
      assert.equal(await page.locator('.nm-compact').count(), 1);
      await activate(page, '[data-nova-focus="mobile:view"]');
      assert.equal(await page.locator('.nm-compact').count(), 0);
      assert.equal(await page.locator('.nm-hero').evaluate(node => node === referenceHero), true);
      await activate(page, '.nm-play');
      assert.equal(await page.evaluate(() => fixtureActions.filter(a => a[0] === 'play').length), 1, 'one click delegates one native playback');
      await activate(page, '[data-nova-focus="appearance:details"]');
      assert.equal(await page.locator('.nm-summary--expanded').count(), 1);
      await activate(page, '[data-nova-focus="appearance:details"]');
      assert.equal(await page.locator('.nm-summary--expanded').count(), 0);
      await activate(page, '[data-nova-focus="source"]');
      assert.equal(await page.locator('.nm-panel:visible').count(), 1);
      assert.equal(await page.locator('dialog.nm-sheet[open]').count(), 1, 'source selection is a bottom sheet, not another content block');
      await page.screenshot({ path: join(args['--output'], `mobile-sources-${width}.png`) });
      const keys = await page.locator('.nm-panel [data-nova-src]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-nova-src')));
      assert.deepEqual(keys, ['found', 'other']);
      await activate(page, '[data-nova-focus="src:more"]');
      assert.equal(await page.locator('.nm-panel [data-nova-src]').count(), 4);
      await activate(page, '[data-nova-focus="mobile:close"]');
      assert.equal(await page.locator('.nm-panel').count(), 0);
      await activate(page, '[data-nova-focus="season"]');
      await activate(page, '.nm-panel [data-nova-focus="season:1"]');
      await page.waitForTimeout(60);
      assert.ok((await page.evaluate(() => fixtureActions)).some(a => a[0] === 'filter' && a[1] === 'filter'));
      await activate(page, '[data-nova-focus="voice"]');
      await activate(page, '.nm-panel [data-nova-focus="voice:1"]');
      assert.match(await page.locator('[data-nova-focus="voice"]').textContent(), /Original/);
      await page.evaluate(() => { novaFixture.enter('appearance:details'); novaFixture.enter('source'); novaFixture.key('back'); });
      assert.equal(await page.locator('.nm-panel').count(), 0, 'Back closes the most recently opened panel first');
      assert.equal(await page.locator('.nm-summary--expanded').count(), 1);
      await page.evaluate(() => novaFixture.key('back'));
      assert.equal(await page.locator('.nm-summary--expanded').count(), 0);
      assert.equal(await page.locator('[data-nova-focus="appearance:details"]').getAttribute('aria-expanded'), 'false');
      await page.evaluate(() => novaFixture.refreshProgress(0, 96));
      assert.equal(await page.locator('[data-nova-focus="item:0"] .bwa-ep__mark').textContent(), '✓');
      await page.evaluate(() => novaFixture.focus('item:23'));
      const bottom = await page.locator('[data-nova-focus="item:23"]').boundingBox();
      assert.ok(bottom.y < height - 20 && bottom.y + bottom.height > 80, 'native scroll reaches the last episode: ' + JSON.stringify({width,height,bottom}));
      assert.deepEqual(await page.evaluate(() => fixtureNetworkRequests), [], 'mobile never probes providers');
      assert.deepEqual(browserErrors.get(page), []);
      await page.evaluate(() => { novaFixture.focus('hero'); fixtureScroll.reset(); });
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(args['--output'], `mobile-${width}x${height}.png`), fullPage: true });
      count++;
    } finally { await page.close(); }
  }
  for (const [name, options] of [['film', { film: true, count: 2 }], ['loading', { loading: true }], ['error', { error: true }]]) {
    const page = await fixture('mobile', { ...options, input: 'remote', nativeKeypad: true, nativeFilter: true, sourceStates: statuses.map(s => ({ ...s })) }, 390, 844);
    try {
      if (name === 'loading') {
        assert.equal(await page.locator('.nova-loading:visible').count(), 1);
        assert.equal(await page.locator('.nm-play:visible').count(), 0);
        await page.evaluate(() => { window.savedMobileArt = document.querySelector('.nm-art img'); window.savedMobileHero = document.querySelector('.nm-hero'); });
        await page.evaluate(() => novaFixture.finishLoading());
        assert.equal(await page.locator('.nova-loading').count(), 0);
        assert.equal(await page.locator('.nm-play:visible').count(), 1, 'loading completion restores the single playback action');
        assert.equal(await page.evaluate(() => savedMobileArt === document.querySelector('.nm-art img') && savedMobileHero === document.querySelector('.nm-hero')), true, 'search completion keeps artwork and hero DOM');
      } else if (name === 'error') assert.equal(await page.locator('.nova-note:visible').count(), 1);
      else {
        await page.evaluate(() => novaFixture.focus('item:0'));
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => fixtureActions.filter(a => a[0] === 'play').length), 1);
      }
      assert.deepEqual(browserErrors.get(page), []);
      count++;
    } finally { await page.close(); }
  }
  const switching = await fixture('mobile', {}, 390, 844);
  try {
    await switching.evaluate(() => novaFixture.apply('nova'));
    assert.equal(await switching.locator('.nova-mobile-scope,.nova-layout--mobile').count(), 0, 'switching to Nova clears mobile layout');
    await switching.evaluate(() => novaFixture.apply('mobile'));
    assert.equal(await switching.locator('.nm-play:visible').count(), 1);
    await switching.evaluate(() => novaFixture.apply('native'));
    assert.equal(await switching.locator('.nova-mobile-scope,.nova-layout--mobile').count(), 0, 'native Online restored without mobile styles');
    assert.deepEqual(browserErrors.get(switching), []);
    count++;
  } finally { await switching.close(); }
  const keyboard = await fixture('mobile', { nativeKeypad: true, input: 'remote' }, 390, 844);
  try {
    await keyboard.locator('.nm-play').focus();
    await keyboard.keyboard.press('Enter');
    await keyboard.waitForTimeout(60);
    assert.equal(await keyboard.evaluate(() => fixtureActions.filter(a => a[0] === 'play').length), 1, 'browser focus plus Keypad starts only one playback');
    await keyboard.locator('[data-nova-focus="source"]').focus();
    await keyboard.keyboard.press('Enter');
    assert.equal(await keyboard.evaluate(() => novaFixture.state().open), 'source', 'Tab-focused source opens its own control');
    await keyboard.evaluate(() => novaFixture.key('back'));
    await keyboard.locator('[data-nova-focus="season"]').focus();
    await keyboard.keyboard.press('Space');
    assert.equal(await keyboard.evaluate(() => novaFixture.state().open), 'season', 'Space activates semantic controls');
    await keyboard.evaluate(() => novaFixture.key('back'));
    await keyboard.locator('[data-nova-focus="source"]').focus();
    await keyboard.keyboard.press('ArrowDown');
    assert.equal(await keyboard.evaluate(() => novaFixture.currentFocus()), 'season', 'Down reaches the matching season control below source');
    await keyboard.keyboard.press('ArrowDown');
    assert.match(await keyboard.evaluate(() => novaFixture.currentFocus()), /^item:/, 'repeated arrows reach episodes instead of restoring stale browser focus');
    await keyboard.keyboard.press('Enter');
    assert.equal(await keyboard.evaluate(() => novaFixture.state().open), '', 'Enter does not reopen the old browser-focused source');
    assert.deepEqual(browserErrors.get(keyboard), []);
    count++;
  } finally { await keyboard.close(); }
  const detailed = await fixture('mobile', { mobileMetadata: true, logo: true, count: 24, nativeFilter: true, nativeScroll: true, touch: true, input: 'mouse' }, 390, 1038);
  try {
    await detailed.waitForFunction(() => document.querySelector('.nm-episode-description').textContent.length > 0);
    assert.deepEqual(await detailed.locator('.nm-rating small').allTextContents(), ['TMDB', 'IMDb', 'Якість'], 'LampaUA ratings plus actual quality, even when legacy KP/RT data is present');
    assert.deepEqual(await detailed.locator('.nm-rating--score b').allTextContents(), ['8.3', '8.9'], 'TMDB and IMDb remain separate ratings');
    assert.equal(await detailed.locator('.nm-rating--quality b').textContent(), 'FHD');
    assert.equal(await detailed.locator('.nm-logo img').count(), 1, 'existing title-logo pipeline is used on the poster');
    assert.match(await detailed.locator('.nm-episode-title').first().textContent(), /Справжня назва/);
    assert.equal(await detailed.locator('.nm-episode-rating').first().textContent(), '7.9');
    await detailed.evaluate(() => { window.hydratedEpisode = document.querySelector('.nm-episode'); novaFixture.focus('hero'); fixtureScroll.reset(); });
    await detailed.screenshot({ path: join(args['--output'], 'mobile-reference-large.png'), fullPage: true });
    await activate(detailed, '[data-nova-focus="mobile:view"]');
    assert.equal(await detailed.locator('.nm-episode').first().evaluate(node => node === hydratedEpisode), true, 'view switch preserves hydrated cards');
    await detailed.evaluate(() => { novaFixture.focus('hero'); fixtureScroll.reset(); });
    await detailed.screenshot({ path: join(args['--output'], 'mobile-reference-compact.png'), fullPage: true });
    assert.equal(await detailed.evaluate(() => fixtureActions.filter(action => action[0] === 'metadata').length), 1, 'one cached metadata request per season');
    assert.deepEqual(await detailed.evaluate(() => fixtureNetworkRequests), [], 'episode metadata never probes balancers');
    assert.deepEqual(browserErrors.get(detailed), []);
    count++;
  } finally { await detailed.close(); }
  const sheet = await fixture('mobile', { count: 24, sources: 40, nativeFilter: true, nativeScroll: true, nativeKeypad: true, input: 'mouse_pc' }, 390, 844);
  try {
    await sheet.evaluate(() => { novaFixture.focus('source'); window.sheetBackground = document.querySelector('.scroll__body').style.transform; });
    await sheet.keyboard.press('Enter');
    await sheet.locator('.nm-panel').hover();
    await sheet.mouse.wheel(0, 1800);
    await sheet.waitForTimeout(80);
    assert.ok(await sheet.locator('.nm-panel').evaluate(node => node.scrollTop > 0), 'wheel scrolls the source sheet');
    assert.equal(await sheet.evaluate(() => document.querySelector('.scroll__body').style.transform), await sheet.evaluate(() => sheetBackground), 'sheet never scrolls the background');
    await sheet.evaluate(() => novaFixture.focus('src:source0'));
    await sheet.keyboard.press('ArrowUp');
    await sheet.keyboard.press('ArrowUp');
    assert.equal(await sheet.evaluate(() => {
      const focus = document.querySelector('.nm-sheet .selector.focus');
      return focus && focus.getAttribute('data-nova-focus') === novaFixture.currentFocus();
    }), true, 'top-edge arrows keep modal and controller focus synchronized');
    await sheet.keyboard.press('Escape');
    assert.equal(await sheet.locator('.nm-sheet').count(), 0, 'Escape closes the sheet through Back');
    assert.equal(await sheet.evaluate(() => novaFixture.state().open), '');
    assert.deepEqual(browserErrors.get(sheet), []);
    count++;
  } finally { await sheet.close(); }
  console.log(`${count} mobile browser scenarios passed`);
} finally { await browser.close(); }
