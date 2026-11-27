// Embedded inside installNovaAppearance; all actions use the existing Nova/Online flow.
function mobileWords() {
  var lang = get('language', 'uk');
  return lang === 'ru' ? { more: 'Подробнее', less: 'Свернуть', episodes: 'Серии', tracks: 'Варианты просмотра', source: 'Источник', close: 'Закрыть', season: 'Сезон', voice: 'Озвучка' } :
    lang === 'en' ? { more: 'More', less: 'Less', episodes: 'Episodes', tracks: 'Watch options', source: 'Source', close: 'Close', season: 'Season', voice: 'Voice-over' } :
    { more: 'Докладніше', less: 'Згорнути', episodes: 'Серії', tracks: 'Варіанти перегляду', source: 'Джерело', close: 'Закрити', season: 'Сезон', voice: 'Озвучення' };
}
function mobileButton(key, title, run) {
  var button = $('<button type="button" class="nm-button selector"></button>').attr('data-nova-focus', key).text(title);
  // Lampa owns click/remote dispatch. mobileFrame prevents the browser's
  // additional keyboard click on native buttons while preserving Keypad.
  bind(button, run);
  return button;
}
function mobileFrame() {
  root.addClass('nova-mobile-scope');
  ui.root.addClass('nova-layout nova-layout--mobile');
  if (!ui.mobileKeys) {
    ui.mobileKeys = true;
    ui.root.on('focusin.novaMobile', '.selector', function () {
      var controller = Lampa.Controller.enabled();
      if (!controller || controller.name !== 'content' || !inSkin()) return;
      focusNode($(this), true);
    }).on('keydown.novaMobile', '.selector', function (e) {
      var controller = Lampa.Controller.enabled();
      if (!controller || controller.name !== 'content' || !inSkin()) return;
      // Arrow navigation now belongs to Lampa. Release browser focus so a
      // later Enter cannot activate the button left behind by Navigator.
      if (e.which >= 37 && e.which <= 40) this.blur();
      if (e.which === 13 || e.which === 32) e.preventDefault();
      // Enter continues to the native Keypad (including long-press). Space
      // is handled here so it cannot also reach the player's play/pause key.
      if (e.which === 32) e.stopPropagation();
    }).on('keyup.novaMobile', '.selector', function (e) {
      var controller = Lampa.Controller.enabled();
      if (!controller || controller.name !== 'content' || !inSkin()) return;
      if (e.which === 32 || (e.which === 13 && !Lampa.Keypad)) {
        e.preventDefault();
        e.stopPropagation();
        $(this).trigger('hover:enter');
      }
    });
  }
  ui.root.toggleClass('nm-compact', get('nova_skin_mobile_view', 'large') === 'compact');
  if (!ui.mobileBackdrop) ui.mobileBackdrop = $('<div class="nm-backdrop" aria-hidden="true"></div>').prependTo(ui.root);
}
function mobileHero() {
  if (!movie) return null;
  mobileFrame();
  var info = data(), target = nav ? null : pickResume(items);
  var picture = artEnabled() ? heroArt() : '';
  if (!ui.hero || !ui.hero.hasClass('nm-hero')) {
    ui.hero_box.empty();
    ui.hero = $('<section class="nm-hero"><div class="nm-cover"><div class="nm-art" aria-hidden="true"><img alt=""></div><div class="nm-cover-shade"></div><div class="nm-tags"></div><div class="nova-hero__mark nm-logo" aria-hidden="true"></div><div class="nova-hero__actions nm-actions"><span class="nm-watch-count"></span></div><div class="nm-progress"><div></div></div></div><div class="nm-content"><h1 class="nm-title"></h1><div class="nm-meta"></div><div class="nm-ratings"></div><p class="nm-summary"></p><div class="nm-summary-actions"></div></div></section>');
    ui.hero_box.append(ui.hero);
    ui.mobilePlay = null;
    ui.mobileMore = false;
    ui.mobileDetails = mobileButton('appearance:details', mobileWords().more, function () {
      ui.mobileMore = !ui.mobileMore;
      ui.hero.find('.nm-summary').toggleClass('nm-summary--expanded', ui.mobileMore);
      ui.mobileDetails.text(ui.mobileMore ? mobileWords().less : mobileWords().more).attr('aria-expanded', String(ui.mobileMore));
    }).attr('aria-expanded', 'false');
    ui.hero.find('.nm-summary-actions').append(ui.mobileDetails);
  }
  var img = ui.hero.find('.nm-art img');
  if (picture && img.attr('src') !== picture) img.attr('src', picture);
  ui.hero.toggleClass('nm-no-art', !picture);
  ui.hero.find('.nm-art').toggle(!!picture);
  if (ui.mobileBackdrop.attr('data-art') !== picture) ui.mobileBackdrop.attr('data-art', picture).css('background-image', picture ? 'url("' + picture + '")' : 'none');
  heroLogo();
  ui.hero.find('.nm-title').text(movie.title || movie.name || '');
  var meta = [], year = String(info.release_date || info.first_air_date || '').slice(0, 4);
  meta.push(serial ? (get('language', 'uk') === 'en' ? 'TV Series' : 'Серіал') : (get('language', 'uk') === 'en' ? 'Movie' : 'Фільм'));
  if (year) meta.push(year);
  var duration = episodeRuntime() ? runtimeText(episodeRuntime() * 60) : '';
  if (duration) meta.push(duration);
  ui.hero.find('.nm-meta').text(meta.join(' · '));
  var ratings = ui.hero.find('.nm-ratings').empty();
  [['TMDB', 'tmdb'], ['IMDb', 'imdb']].forEach(function (entry) {
    $('<span class="nm-rating nm-rating--score"></span>').attr('data-mobile-rating', entry[1]).append($('<b></b>').text('…'), $('<small></small>').text(entry[0])).appendTo(ratings);
  });
  var selectedQuality = shortQuality(target && target.quality || '') || knownQuality(currentSourceKey()) || shortQuality(info.release_quality || info.quality || '');
  if (selectedQuality) {
    var qualityLabel = get('language', 'uk') === 'en' ? 'Quality' : get('language', 'uk') === 'ru' ? 'Качество' : 'Якість';
    $('<span class="nm-rating nm-rating--quality"></span>').append($('<b></b>').text(selectedQuality), $('<small></small>').text(qualityLabel)).appendTo(ratings);
  }
  ratings.toggle(ratings.children().length > 0);
  mobileRatingsStart();
  ui.hero.find('.nm-summary').text(info.overview || '').toggleClass('nm-summary--expanded', !!ui.mobileMore);
  ui.mobileDetails.toggle(!!info.overview).text(ui.mobileMore ? mobileWords().less : mobileWords().more).attr('aria-expanded', String(!!ui.mobileMore));
  if (!ui.mobilePlay) {
    ui.mobilePlay = mobileButton('hero', '', function () { play(pickResume(items)); }).addClass('nm-play');
    ui.hero.find('.nm-actions').prepend(ui.mobilePlay);
  }
  var started = target && target.percent > 0 && target.percent < SEEN_PERCENT;
  var title = started ? text('nova_continue', 'nova_skin_continue') : text('nova_watch', 'nova_skin_watch');
  if (target && serial && target.numbered) title += ' · S' + (seasonNumber() || 1) + ' E' + target.num;
  ui.mobilePlay.text('▶ ' + title).toggle(!!target).prop('disabled', !target);
  ui.play = target ? ui.mobilePlay : null;
  ui.next = null;
  ui.hero_kind = target ? 'full' : 'static';
  var tags = ui.hero.find('.nm-tags').empty();
  [selectedQuality, splitSourceName(sourceTitle()).name, groups.voice && groups.voice.subtitle || ''].forEach(function (value) {
    if (value) $('<span></span>').text(value).appendTo(tags);
  });
  var watched = seasonSeen(items);
  ui.hero.find('.nm-watch-count').text(serial && watched.total ? (get('language', 'uk') === 'en' ? 'Watched ' : 'Переглянуто ') + watched.seen + ' / ' + watched.total + ' · ' + (watched.total - watched.seen) + (get('language', 'uk') === 'en' ? ' left' : ' лишилось') : '');
  var percent = target ? Math.max(0, Math.min(100, Number(target.percent) || 0)) : 0;
  ui.hero.find('.nm-progress').toggle(percent > 0).attr('aria-label', percent + '%');
  ui.hero.find('.nm-progress>div').css('width', percent + '%');
  return ui.play;
}
function mobileCloseSheet(owner) {
  ui_open = '';
  lockRelease();
  buildRows();
  refreshCollection();
  focusNode(seek(owner), true);
}
function mobileListOrder() {
  var list = items.slice();
  if (get('nova_skin_mobile_reverse', false)) list.reverse();
  list.forEach(function (item) {
    if (!item.card || !$.contains(ui.list[0], item.card[0])) {
      var existing = ui.list.children('[data-nova-focus="item:' + item.index + '"]').first();
      item.card = existing.length ? existing : mobileCard(item);
    }
    ui.list.append(item.card);
  });
}
function mobileRows() {
  mobileFrame();
  var labels = { source: mobileWords().source, season: mobileWords().season, voice: mobileWords().voice };
  var toolbar = ui.rows.find('.nova-toolbar').addClass('nm-controls');
  toolbar.find('.nova-toolbar__label').each(function () {
    var label = $(this), chip = label.next('.nova-chip');
    if (chip.length) chip.attr('data-mobile-label', label.text());
    label.remove();
  });
  toolbar.children('.nova-chip').each(function () {
    var chip = $(this), key = chip.attr('data-nova-focus');
    chip.attr('role', 'button').attr('tabindex', '0').attr('aria-expanded', String(ui_open === key));
    chip.addClass('nm-control-' + (key.split(':')[0] || 'other'));
    if (key === 'season' || key === 'voice') $('<span class="nm-control-label"></span>').text(key === 'season' ? items.length + ' ' + mobileWords().episodes.toLowerCase() : labels[key]).prependTo(chip);
    if (key === 'jump') chip.remove();
  });
  toolbar.prepend(toolbar.children('[data-nova-focus="source"]'));
  if (!toolbar.children('[data-nova-focus^="extra:"]').length) {
    mobileButton('mobile:reverse', '↕ ' + (get('language', 'uk') === 'en' ? 'Reversed' : 'Навпаки'), function () {
      save('nova_skin_mobile_reverse', !get('nova_skin_mobile_reverse', false));
      mobileListOrder();
      refreshCollection();
    }).addClass('nm-control-extra').appendTo(toolbar);
  }
  mobileButton('mobile:view', get('nova_skin_mobile_view', 'large') === 'large' ? '☷ ' + (get('language', 'uk') === 'en' ? 'List' : 'Список') : '▦ ' + (get('language', 'uk') === 'en' ? 'Grid' : 'Плитка'), function () {
    save('nova_skin_mobile_view', get('nova_skin_mobile_view', 'large') === 'large' ? 'compact' : 'large');
    buildRows();
    refreshCollection();
    focusNode(seek('mobile:view'), true);
  }).addClass('nm-control-view').appendTo(toolbar);
  var secondary = toolbar.children('[data-nova-focus="season"],[data-nova-focus="voice"]').detach();
  var primary = $('<div class="nm-primary-controls"></div>').append(toolbar.children().detach());
  toolbar.append(primary, secondary);
  mobileListOrder();
  mobileEpisodeMetadata();
  ui.mobileDialog = null;
  var panel = ui.rows.find('.nova-drop');
  if (panel.length) {
    panel.addClass('nm-panel').attr('role', 'group').attr('aria-label', labels[ui_open] || mobileWords().source);
    var owner = ui_open;
    var shell = $('<dialog class="nm-sheet"></dialog>').attr('aria-label', labels[owner] || mobileWords().source);
    var header = $('<div class="nm-sheet-header"><span></span></div>');
    header.find('span').text((labels[owner] || mobileWords().source) + (owner === 'source' ? ': ' + splitSourceName(sourceTitle()).name : ''));
    var close = mobileButton('mobile:close', '×', function () { mobileCloseSheet(owner); }).attr('aria-label', mobileWords().close).addClass('nm-panel-close');
    header.append(close);
    panel.before(shell);
    shell.append(header, panel);
    ui.mobileDialog = shell;
    shell.on('cancel', function (event) { event.preventDefault(); mobileCloseSheet(owner); });
    panel[0].addEventListener('wheel', function (event) {
      panel[0].scrollTop += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? panel[0].clientHeight : 1);
      event.preventDefault();
      event.stopPropagation();
    }, { passive: false });
    shell.on('touchstart.novaMobile touchmove.novaMobile touchend.novaMobile', function (event) { event.stopPropagation(); });
    try { shell[0].showModal(); } catch (ignore) { shell.attr('open', ''); }
    panel.find('.nova-chip').attr('role', 'button').attr('tabindex', '0');
  }
}
function mobileSheetMove(direction) {
  if (current() !== 'mobile' || !ui.mobileDialog || !ui.mobileDialog[0].open) return false;
  try { if (window.Navigator && Navigator.canmove(direction)) Navigator.move(direction); } catch (ignore) {}
  return true;
}
var mobileSeasonMetadata = {};
var originalMobileDropShow = dropShow;
dropShow = function () {
  if (current() === 'mobile' && ui.mobileDialog && ui.mobileDialog[0].open) return;
  return originalMobileDropShow.apply(this, arguments);
};
function mobileEpisodeMetadata() {
  if (!serial || !movie || !items.length) return;
  var key = tmdbId() + ':' + seasonNumber();
  if (Object.prototype.hasOwnProperty.call(mobileSeasonMetadata, key)) return;
  var api = Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb;
  if (!api || typeof api.get !== 'function' || !tmdbId() || !seasonNumber()) return;
  mobileSeasonMetadata[key] = null;
  try {
    api.get('tv/' + tmdbId() + '/season/' + seasonNumber(), {}, function (answer) {
      var episodes = {};
      (answer && answer.episodes || []).forEach(function (episode) { episodes[episode.episode_number] = episode; });
      mobileSeasonMetadata[key] = episodes;
      if (current() !== 'mobile' || key !== tmdbId() + ':' + seasonNumber()) return;
      items.forEach(function (item) { if (item.card) mobileFillCard(item.card, item); });
    }, function () {});
  } catch (ignore) {}
}
function mobileFillCard(card, item) {
  var episode = (mobileSeasonMetadata[tmdbId() + ':' + seasonNumber()] || {})[item.num] || {};
  card.find('.nm-episode-title').text(episode.name || item.title || movie.title || movie.name || '');
  var picture = ownArt(item) || '';
  if (!picture && episode.still_path) picture = Lampa.TMDB.image(episode.still_path, 'w500');
  var thumb = card.find('.nm-thumb');
  if (picture) paintThumb(thumb, picture, false);
  else watchThumb(item, thumb);
  card.find('.nm-runtime').text(episode.runtime ? runtimeText(episode.runtime * 60) : item.time || '');
  card.find('.nm-quality').text(shortQuality(item.quality)).toggle(!!item.quality);
  card.find('.nm-episode-date').text(episode.air_date || (item.meta || []).join(' · '));
  var score = Number(episode.vote_average);
  card.find('.nm-episode-rating').text(score > 0 ? score.toFixed(1) : '').toggle(score > 0);
  var overview = episode.overview || item.origin.find('.online-prestige__overview,.online-prestige__description').text();
  card.find('.nm-episode-description').text(overview).toggle(!!overview);
}
function mobileCard(item) {
  var card = $('<button type="button" class="nova-card nm-episode"><span class="nm-thumb"><img alt=""><span class="nm-number"></span><span class="nm-runtime"></span><span class="bwa-ep__mark nm-seen"></span><span class="bwa-ep__prog"><i></i></span></span><span class="nm-episode-body"><span class="nm-episode-meta"><span class="nm-quality"></span><span class="nm-episode-rating"></span><span class="nm-episode-date"></span></span><span class="nm-episode-title"></span><span class="nm-episode-description"></span></span></button>');
  card.find('.nm-number').text(serial && !item.folder ? 'S' + (seasonNumber() || 1) + ' · E' + item.num : '▶');
  mobileFillCard(card, item);
  card.find('.bwa-ep__mark').text(isSeen(item) ? '✓' : '');
  card.find('.bwa-ep__prog>i').css('width', Math.max(0, Math.min(100, Number(item.percent) || 0)) + '%');
  card.attr('data-nova-focus', 'item:' + item.index).toggleClass('nova-card--nav', !!item.folder);
  if (item.soon) card.prop('disabled', true).addClass('nm-soon');
  else {
    card.addClass('selector');
    bind(card, function () { play(item); }, item.folder ? null : function () { longPress(item); });
  }
  item.card = card;
  return card;
}
