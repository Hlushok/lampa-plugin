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
      assert.equal(await page.locator('.nm-rating').count(), 1, 'only actual TMDB rating, no invented secondary scores');
      assert.equal(await page.locator('.nm-art:visible').count(), width === 430 ? 0 : 1);
      const geometry = await page.evaluate(() => {
        const root = document.querySelector('.nova-layout--mobile');
        const title = root.querySelector('.nm-title').getBoundingClientRect();
        return { viewport: innerWidth, right: root.getBoundingClientRect().right, title: title.right,
          overflow: document.documentElement.scrollWidth > innerWidth + 2 };
      });
      assert.equal(geometry.overflow, false, JSON.stringify(geometry));
      assert.ok(geometry.title <= width + 1);
      await activate(page, '.nm-play');
      assert.equal(await page.evaluate(() => fixtureActions.filter(a => a[0] === 'play').length), 1, 'one click delegates one native playback');
      await activate(page, '[data-nova-focus="appearance:details"]');
      assert.equal(await page.locator('.nm-summary--expanded').count(), 1);
      await activate(page, '[data-nova-focus="appearance:details"]');
      assert.equal(await page.locator('.nm-summary--expanded').count(), 0);
      await activate(page, '[data-nova-focus="source"]');
      assert.equal(await page.locator('.nm-panel:visible').count(), 1);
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
      await page.evaluate(() => novaFixture.focus('item:9'));
      const bottom = await page.locator('[data-nova-focus="item:9"]').boundingBox();
      assert.ok(bottom.y >= 80 && bottom.y + bottom.height <= height + 2, 'native scroll reaches the last visible episode');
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
    assert.equal(await keyboard.evaluate(() => novaFixture.currentFocus()), 'voice', 'Down reaches the next wrapped toolbar row');
    await keyboard.keyboard.press('ArrowDown');
    assert.notEqual(await keyboard.evaluate(() => novaFixture.currentFocus()), 'voice', 'repeated arrows move beyond voice instead of restoring stale browser focus');
    await keyboard.keyboard.press('Enter');
    assert.equal(await keyboard.evaluate(() => novaFixture.state().open), '', 'Enter does not reopen the old browser-focused source');
    assert.deepEqual(browserErrors.get(keyboard), []);
    count++;
  } finally { await keyboard.close(); }
  console.log(`${count} mobile browser scenarios passed`);
} finally { await browser.close(); }
