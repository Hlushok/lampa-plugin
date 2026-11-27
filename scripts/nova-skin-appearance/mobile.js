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
  if (!ui.mobileHeading) ui.mobileHeading = $('<h2 class="nm-section"></h2>').insertBefore(ui.list);
  ui.mobileHeading.text(serial ? mobileWords().episodes : mobileWords().tracks);
}
function mobileHero() {
  if (!movie) return null;
  mobileFrame();
  var info = data(), target = nav ? null : pickResume(items);
  var picture = artEnabled() ? heroArt() : '';
  if (!ui.hero || !ui.hero.hasClass('nm-hero')) {
    ui.hero_box.empty();
    ui.hero = $('<section class="nm-hero"><div class="nm-art" aria-hidden="true"><img alt=""></div><div class="nm-content"><div class="nova-hero__actions nm-actions"></div><div class="nm-heading"><h1 class="nm-title"></h1><div class="nm-meta"></div><div class="nm-ratings"></div></div><p class="nm-summary"></p><div class="nm-summary-actions"></div><div class="nm-progress"><div></div></div></div></section>');
    ui.hero_box.append(ui.hero);
    ui.mobilePlay = null;
    ui.mobileMore = false;
    ui.mobileDetails = mobileButton('appearance:details', mobileWords().more, function () {
      ui.mobileMore = !ui.mobileMore;
      ui.hero.find('.nm-summary').toggleClass('nm-summary--expanded', ui.mobileMore);
      ui.mobileDetails.text(ui.mobileMore ? mobileWords().less : mobileWords().more).attr('aria-expanded', String(ui.mobileMore));
    }).attr('aria-expanded', 'false');
    ui.hero.find('.nm-summary-actions').append(ui.mobileDetails);
    var book = favorite().addClass('nm-favorite').attr('tabindex', '0');
    ui.hero.find('.nm-actions').append(book);
  }
  var img = ui.hero.find('.nm-art img');
  if (picture && img.attr('src') !== picture) img.attr('src', picture);
  ui.hero.find('.nm-art').toggle(!!picture);
  ui.hero.find('.nm-title').text(movie.title || movie.name || '');
  var meta = [], year = String(info.release_date || info.first_air_date || '').slice(0, 4);
  if (year) meta.push(year);
  if (episodeRuntime()) meta.push(runtimeText(episodeRuntime() * 60));
  (info.genres || []).slice(0, 2).forEach(function (genre) { if (genre && genre.name) meta.push(genre.name); });
  ui.hero.find('.nm-meta').text(meta.join(' · '));
  var ratings = ui.hero.find('.nm-ratings').empty();
  [['TMDB', info.vote_average], ['IMDb', info.imdb_rating], ['КП', info.kp_rating]].forEach(function (entry) {
    var value = Number(entry[1]);
    if (!isFinite(value) || value <= 0 || value > 10) return;
    $('<span class="nm-rating"></span>').append($('<b></b>').text(value.toFixed(1)), document.createTextNode(' ' + entry[0])).appendTo(ratings);
  });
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
  var percent = target ? Math.max(0, Math.min(100, Number(target.percent) || 0)) : 0;
  ui.hero.find('.nm-progress').toggle(percent > 0).attr('aria-label', percent + '%');
  ui.hero.find('.nm-progress>div').css('width', percent + '%');
  return ui.play;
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
    $('<span class="nm-control-label"></span>').text(labels[key] || chip.attr('data-mobile-label') || '').prependTo(chip);
    chip.toggleClass('nm-control-secondary', !labels[key]);
  });
  var panel = ui.rows.find('.nova-drop');
  if (panel.length) {
    panel.addClass('nm-panel').attr('role', 'group').attr('aria-label', labels[ui_open] || mobileWords().source);
    var owner = ui_open;
    var close = mobileButton('mobile:close', mobileWords().close, function () {
      ui_open = '';
      lockRelease();
      buildRows();
      refreshCollection();
      focusNode(seek(owner), true);
    }).addClass('nm-panel-close');
    panel.prepend(close);
    panel.find('.nova-chip').attr('role', 'button').attr('tabindex', '0');
  }
}
function mobileCard(item) {
  var card = $('<button type="button" class="nova-card nm-episode"><span class="nm-thumb"><img alt=""><span class="nm-number"></span><span class="bwa-ep__mark nm-seen"></span></span><span class="nm-episode-body"><span class="nm-episode-title"></span><span class="nm-episode-meta"></span><span class="bwa-ep__prog"><i></i></span></span></button>');
  var picture = ownArt(item) || '';
  var thumb = card.find('.nm-thumb');
  if (picture) paintThumb(thumb, picture, false);
  else watchThumb(item, thumb);
  card.find('.nm-number').text(serial && !item.folder ? 'S' + (seasonNumber() || 1) + ' · E' + item.num : '▶');
  card.find('.nm-episode-title').text(item.title || movie.title || movie.name || '');
  var metadata = [item.time || '', shortQuality(item.quality)].filter(function (value) { return !!value; });
  card.find('.nm-episode-meta').text(metadata.join(' · '));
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
