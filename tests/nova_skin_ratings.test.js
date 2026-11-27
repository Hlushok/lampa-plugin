'use strict';
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

function setup(saved = {}) {
  const timers = new Map(), calls = [], writes = [];
  let clock = 1000000, timerId = 0;
  const create = vm.runInNewContext(readFileSync(join(__dirname, '../scripts/nova-skin-appearance/ratings.js'), 'utf8') + '\ncreateNovaRatingResolver');
  const resolver = create({
    now: () => clock, read: () => saved, write: value => { saved = value; writes.push(value); },
    setTimer(fn, ms) { const id = ++timerId; timers.set(id, { fn, at: clock + ms }); return id; },
    clearTimer: id => timers.delete(id),
    metadata(kind, id, ok, fail) { calls.push({ type: 'metadata', kind, id, ok, fail }); },
    imdb(id, ok, fail) { const call = { type: 'imdb', id, ok, fail, cancelled: false }; calls.push(call); return () => { call.cancelled = true; }; }
  });
  return { resolver, calls, writes, cache: () => saved,
    tick(ms) { clock += ms; for (const [id, timer] of [...timers]) if (timer.at <= clock) { timers.delete(id); timer.fn(); } }
  };
}
const card = () => ({ kind: 'tv', id: 7242, tmdb: 8.3 });

test('IMDb absent at entry resolves exact TMDB external ID then retrieves actual IMDb score', () => {
  const s = setup(), movie = card(), updates = [];
  s.resolver.resolve(movie, result => updates.push(result));
  assert.equal(s.calls[0].type, 'metadata');
  s.calls[0].ok({ id: 7242, vote_average: 8.3, external_ids: { imdb_id: 'tt1830617' } });
  assert.equal(s.calls[1].type, 'imdb');
  assert.equal(s.calls[1].id, 'tt1830617');
  s.calls[1].ok([{ imdbId: 'tt1830617', rating: 7.9, votes: 10000 }]);
  assert.equal(s.resolver.peek(movie).tmdb, 8.3);
  assert.equal(s.resolver.peek(movie).imdb, 7.9);
  assert.equal(updates.at(-1).status, 'ready');
});
test('supplied ratings need no lookup and remain independent; late native IMDb wins over fetched data', () => {
  const s = setup(), movie = { ...card(), imdb: 7.4 };
  s.resolver.resolve(movie, () => {});
  assert.equal(s.calls.length, 0);
  movie.imdb = 8.1;
  assert.equal(s.resolver.peek(movie).imdb, 8.1);
});
test('explicit IMDb ID skips metadata when TMDB rating exists; duplicate renders coalesce and cache persists', () => {
  const s = setup(), movie = { ...card(), imdbId: 'tt1830617' };
  s.resolver.resolve(movie, () => {});
  s.resolver.resolve(movie, () => {});
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].type, 'imdb');
  s.calls[0].ok([{ imdbId: 'tt1830617', rating: 7.9, votes: 1000 }]);
  const second = setup(s.cache());
  second.resolver.resolve(movie, () => {});
  assert.equal(second.calls.length, 0);
  assert.equal(second.resolver.peek(movie).imdb, 7.9);
});
test('missing TMDB score loads metadata even when IMDb is supplied', () => {
  const s = setup(), movie = { ...card(), tmdb: 0, imdb: 7.9 };
  s.resolver.resolve(movie, () => {});
  s.calls[0].ok({ id: 7242, vote_average: 8.3 });
  assert.equal(s.resolver.peek(movie).tmdb, 8.3);
  assert.equal(s.resolver.peek(movie).imdb, 7.9);
  assert.equal(s.calls.length, 1);
});
test('response IDs must match exactly; invalid ratings and no votes never become scores', () => {
  for (const answer of [[{ imdbId: 'tt0111161', rating: 9.3, votes: 100 }], [{ imdbId: 'tt1830617', rating: 11, votes: 100 }], [{ imdbId: 'tt1830617', rating: 7.9, votes: 0 }]]) {
    const s = setup(), movie = { ...card(), imdbId: 'tt1830617' };
    s.resolver.resolve(movie, () => {});
    s.calls[0].ok(answer);
    assert.equal(s.resolver.peek(movie).imdb, 0);
    assert.equal(s.resolver.peek(movie).status, 'unavailable');
  }
  const s = setup(), movie = card();
  s.resolver.resolve(movie, () => {});
  s.calls[0].ok({ id: 1, external_ids: { imdb_id: 'tt0111161' } });
  assert.equal(s.calls.length, 1, 'wrong TMDB title cannot trigger an IMDb lookup');
});
test('timeouts settle, cancel only their own request, ignore late data and expire negative cache', () => {
  const s = setup(), movie = { ...card(), imdbId: 'tt1830617' };
  s.resolver.resolve(movie, () => {});
  s.tick(8100);
  assert.equal(s.resolver.peek(movie).status, 'unavailable');
  assert.equal(s.calls[0].cancelled, true);
  s.calls[0].ok([{ imdbId: 'tt1830617', rating: 7.9, votes: 100 }]);
  assert.equal(s.resolver.peek(movie).imdb, 0);
  s.resolver.resolve(movie, () => {});
  assert.equal(s.calls.length, 1);
  s.tick(5 * 60000 + 1);
  s.resolver.resolve(movie, () => {});
  assert.equal(s.calls.length, 2);
});
test('invalid IDs never query IMDb, and two cards sharing an exact IMDb ID share one request', () => {
  const s = setup(), a = { ...card(), imdbId: 'tt1830617' }, b = { ...card(), id: 42, imdbId: 'tt1830617' };
  s.resolver.resolve(a, () => {}); s.resolver.resolve(b, () => {});
  assert.equal(s.calls.length, 1);
  s.calls[0].ok([{ imdbId: 'tt1830617', rating: 7.9, votes: 100 }]);
  assert.equal(s.resolver.peek(a).imdb, 7.9);
  assert.equal(s.resolver.peek(b).imdb, 7.9);
  const invalid = setup();
  invalid.resolver.resolve({ kind: 'movie', id: 0, imdbId: 'bad/title', tmdb: 7 }, () => {});
  assert.equal(invalid.calls.length, 0);
});
test('corrupt cache entries cannot prevent rating retrieval', () => {
  for (const cache of [{ broken: null }, ['invalid'], 'invalid']) {
    const s = setup(cache), movie = { ...card(), imdbId: 'tt1830617' };
    s.resolver.resolve(movie, () => {});
    assert.equal(s.calls.length, 1);
    s.calls[0].ok([{ imdbId: 'tt1830617', rating: 7.9, votes: 100 }]);
    assert.equal(s.resolver.peek(movie).imdb, 7.9);
  }
});
