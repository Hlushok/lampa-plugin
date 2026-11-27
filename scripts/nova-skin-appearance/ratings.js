// Embedded into the Premium IIFE. No player/provider APIs or title-name matching.
function createNovaRatingResolver(options) {
  var entries = {}, jobs = {}, saved = {};
  var GOOD_TTL = 12 * 60 * 60 * 1000, BAD_TTL = 5 * 60 * 1000;
  try {
    var stored = options.read();
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) Object.keys(stored).forEach(function (key) {
      if (stored[key] && typeof stored[key] === 'object' && isFinite(Number(stored[key].expires))) saved[key] = stored[key];
    });
  } catch (ignore) {}
  function score(value) { var number = Number(value); return isFinite(number) && number > 0 && number <= 10 ? number : 0; }
  function imdbId(value) { return /^tt\d{7,10}$/.test(String(value || '')) ? String(value) : ''; }
  function identity(card) { return (card.kind === 'tv' ? 'tv' : 'movie') + ':' + (Number(card.id) || 0) + ':' + imdbId(card.imdbId); }
  function persist(entry) {
    saved[entry.key] = { tmdb: entry.tmdb, imdb: entry.imdb, imdbId: entry.imdbId, expires: entry.expires };
    var keys = Object.keys(saved).sort(function (a, b) { return Number(saved[b].expires) - Number(saved[a].expires); });
    keys.forEach(function (key, index) { if (index >= 200 || !(Number(saved[key].expires) > options.now())) delete saved[key]; });
    try { options.write(saved); } catch (ignore) {}
  }
  function snapshot(card) {
    var entry = entries[identity(card)];
    var tmdb = score(card.tmdb) || (entry && entry.tmdb) || 0;
    var imdb = score(card.imdb) || (entry && entry.imdb) || 0;
    return { tmdb: tmdb, imdb: imdb, status: tmdb && imdb ? 'ready' : entry && entry.pending ? 'loading' : 'unavailable' };
  }
  function emit(entry) {
    if (!entry.pending) {
      entry.expires = options.now() + (entry.imdb ? GOOD_TTL : BAD_TTL);
      persist(entry);
    }
    var callbacks = entry.callbacks.slice();
    if (!entry.pending) entry.callbacks = [];
    callbacks.forEach(function (item) { try { item.done(snapshot(item.card)); } catch (ignore) {} });
  }
  function bounded(run, ok, fail) {
    var active = true, stop;
    function finish(fn, value) { if (!active) return; active = false; options.clearTimer(timer); fn(value); }
    var timer = options.setTimer(function () {
      if (!active) return;
      // Finish first: abort may synchronously invoke the transport's error callback.
      finish(fail);
      if (typeof stop === 'function') { try { stop(); } catch (ignore) {} }
    }, 8000);
    try { stop = run(function (value) { finish(ok, value); }, function () { finish(fail); }); }
    catch (ignore) { finish(fail); }
  }
  function lookupImdb(id, done) {
    var job = jobs[id];
    if (job && job.pending) { job.callbacks.push(done); return; }
    if (job && job.expires > options.now()) { done(job.value); return; }
    job = jobs[id] = { pending: true, callbacks: [done], value: 0 };
    function finish(value) {
      job.pending = false;
      job.value = value;
      job.expires = options.now() + (value ? GOOD_TTL : BAD_TTL);
      var callbacks = job.callbacks; job.callbacks = [];
      callbacks.forEach(function (callback) { callback(value); });
    }
    bounded(function (ok, fail) { return options.imdb(id, ok, fail); }, function (answer) {
      var value = 0;
      if (Array.isArray(answer)) answer.forEach(function (item) {
        if (item && item.imdbId === id && Number(item.votes) > 0) value = score(item.rating);
      });
      finish(value);
    }, function () { finish(0); });
  }
  function resolve(card, done) {
    var key = identity(card), entry = entries[key];
    if (entry && (entry.pending || entry.expires > options.now())) {
      if (entry.pending && !entry.callbacks.some(function (item) { return item.done === done; })) entry.callbacks.push({ card: card, done: done });
      done(snapshot(card)); return;
    }
    var record = saved[key];
    if (record && Number(record.expires) > options.now()) {
      entries[key] = { key: key, tmdb: score(record.tmdb), imdb: score(record.imdb), imdbId: imdbId(record.imdbId), pending: 0, expires: Number(record.expires), callbacks: [] };
      done(snapshot(card)); return;
    }
    var id = Number(card.id), validTmdbId = isFinite(id) && id > 0 && Math.floor(id) === id;
    entry = entries[key] = { key: key, tmdb: score(card.tmdb), imdb: score(card.imdb), imdbId: imdbId(card.imdbId), pending: 0, callbacks: [{ card: card, done: done }] };
    var needMetadata = validTmdbId && (!entry.tmdb || (!entry.imdb && !entry.imdbId));
    var needImdb = !entry.imdb && !!entry.imdbId;
    entry.pending = Number(needMetadata) + Number(needImdb);
    entry.imdbStarted = needImdb;
    function fetchRating() {
      lookupImdb(entry.imdbId, function (value) { entry.imdb = value; entry.pending--; emit(entry); });
    }
    if (needMetadata) bounded(function (ok, fail) { return options.metadata(card.kind === 'tv' ? 'tv' : 'movie', id, ok, fail); }, function (answer) {
      if (answer && Number(answer.id) === id) {
        entry.tmdb = entry.tmdb || score(answer.vote_average);
        if (!entry.imdbId) entry.imdbId = imdbId(answer.imdb_id) || imdbId(answer.external_ids && answer.external_ids.imdb_id);
        if (!entry.imdb && entry.imdbId && !entry.imdbStarted) {
          entry.imdbStarted = true; entry.pending++; fetchRating();
        }
      }
      entry.pending--; emit(entry);
    }, function () { entry.pending--; emit(entry); });
    if (needImdb) fetchRating();
    if (!needMetadata && !needImdb) emit(entry);
  }
  return { resolve: resolve, peek: snapshot };
}

var novaMobileRatings = null;
function mobileRatingCard() {
  var info = data();
  return { kind: tmdbKind(), id: tmdbId(), tmdb: info.vote_average, imdb: info.imdb_rating,
    imdbId: info.imdb_id || (info.external_ids && info.external_ids.imdb_id) || (String(info.source).toLowerCase() === 'imdb' ? info.id : '') };
}
function mobileRatingKey(card) { return card.kind + ':' + card.id + ':' + (card.imdbId || ''); }
function mobileRatingResolver() {
  if (!novaMobileRatings) novaMobileRatings = createNovaRatingResolver({
    now: function () { return Date.now(); },
    read: function () { return get('nova_skin_mobile_ratings', {}); },
    write: function (value) { save('nova_skin_mobile_ratings', value); },
    setTimer: function (fn, ms) { return setTimeout(fn, ms); }, clearTimer: function (id) { clearTimeout(id); },
    metadata: function (kind, id, ok, fail) {
      var api = Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb;
      if (!api || typeof api.get !== 'function') return fail();
      api.get(kind + '/' + id + '?append_to_response=external_ids', {}, ok, fail, { life: 60 * 24 });
    },
    imdb: function (id, ok, fail) {
      var request = new Lampa.Reguest();
      request.timeout(8000);
      request.silent('https://api.agregarr.org/api/ratings?id=' + encodeURIComponent(id), ok, fail);
      return function () { request.clear(); };
    }
  });
  return novaMobileRatings;
}
function mobileRatingsPaint(context) {
  if (current() !== 'mobile' || !enabled() || !inSkin() || !ui.hero || ui.hero[0] !== context.hero || mobileRatingKey(mobileRatingCard()) !== context.key) return;
  var value = mobileRatingResolver().peek(mobileRatingCard());
  [['tmdb', value.tmdb], ['imdb', value.imdb]].forEach(function (entry) {
    var tile = ui.hero.find('[data-mobile-rating="' + entry[0] + '"]');
    var label = entry[1] ? entry[1].toFixed(1) : value.status === 'loading' ? '…' : '—';
    if (tile.find('b').text() !== label) tile.find('b').text(label);
    tile.attr('aria-busy', String(!entry[1] && value.status === 'loading'));
  });
}
function mobileRatingsStart() {
  var card = mobileRatingCard(), context = { key: mobileRatingKey(card), hero: ui.hero[0] };
  if (ui.mobileRatingContext && ui.mobileRatingContext.key === context.key && ui.mobileRatingContext.hero === context.hero) {
    context = ui.mobileRatingContext;
    mobileRatingResolver().resolve(card, context.update);
    mobileRatingsPaint(context); return;
  }
  if (ui.mobileRatingTimer) clearTimeout(ui.mobileRatingTimer);
  ui.mobileRatingContext = context;
  context.update = function () { mobileRatingsPaint(context); };
  mobileRatingResolver().resolve(card, context.update);
  mobileRatingsPaint(context);
  // Also accept a late score supplied by LampaUA. Stop after one minute or
  // when the page/mode changes; rating requests themselves have 8s deadlines.
  var attempts = 0;
  function watch() {
    if (ui.mobileRatingContext !== context || current() !== 'mobile' || !inSkin() || !ui.hero || ui.hero[0] !== context.hero) return;
    if (mobileRatingKey(mobileRatingCard()) !== context.key) { mobileRatingsStart(); return; }
    mobileRatingsPaint(context);
    var value = mobileRatingResolver().peek(mobileRatingCard());
    if (++attempts < 120 && (!value.tmdb || !value.imdb)) ui.mobileRatingTimer = setTimeout(watch, 500);
  }
  ui.mobileRatingTimer = setTimeout(watch, 500);
}
