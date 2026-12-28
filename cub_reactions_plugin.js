(function () {
    'use strict';

    if (window.cub_reactions_plugin) return;
    window.cub_reactions_plugin = true;

    var VERSION = '1.0.0';

    var MIRRORS = ['cub.best', 'kurwa-bober.ninja', 'nackhui.com', 'cub.watch'];

    var TYPES = ['fire', 'nice', 'think', 'bore', 'shit'];

    var TXT = {
        uk: {
            title: 'Реакції',
            ready: 'Ви вже залишили реакцію',
            fail: 'Не вдалося завантажити реакції',
            fire: 'Супер', nice: 'Непогано', think: 'Цікаво', bore: 'Нудно', shit: 'Погано'
        },
        ru: {
            title: 'Реакции',
            ready: 'Вы уже оставили реакцию',
            fail: 'Не удалось загрузить реакции',
            fire: 'Супер', nice: 'Неплохо', think: 'Смотрибельно', bore: 'Скука', shit: 'Плохо'
        },
        en: {
            title: 'Reactions',
            ready: 'You have already left a reaction',
            fail: 'Could not load reactions',
            fire: 'Great', nice: 'Nice', think: 'Interesting', bore: 'Boring', shit: 'Bad'
        }
    };

    function lang() {
        var l = 'uk';
        try { l = Lampa.Storage.get('language', 'uk') || 'uk'; } catch (e) {}
        if (l === 'uk') return 'uk';
        if (l === 'ru' || l === 'be') return 'ru';
        return 'en';
    }

    function t(key) {
        var set = TXT[lang()] || TXT.en;
        return set[key] || key;
    }

    function noty(text) {
        try { Lampa.Noty.show(text); } catch (e) {}
    }

    // ---------- tiny storage helpers ----------

    function storeGet(key, def) {
        try { return Lampa.Storage.get(key, def); } catch (e) { return def; }
    }
    function storeSet(key, val) {
        try { Lampa.Storage.set(key, val); } catch (e) {}
    }

    // Reuses the exact same device id Lampa's own core already keeps
    // (core/app.js sets 'lampa_uid' on first run on every build, CUB or not),
    // so votes line up with whatever identity the app already uses.
    function uid() {
        var v = storeGet('lampa_uid', '');
        if (v) return v;
        v = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            var r = Math.random() * 16 | 0;
            var o = c === 'x' ? r : (r & 0x3 | 0x8);
            return o.toString(16);
        });
        storeSet('lampa_uid', v);
        return v;
    }

    // Same storage shape CUB itself uses for "did I already vote" (per card id,
    // array of voted types) - kept identical on purpose for compatibility.
    function voted(card_key, type, add) {
        var mine = storeGet('mine_reactions', {});
        if (!mine[card_key]) mine[card_key] = [];

        var already = mine[card_key].indexOf(type) >= 0;

        if (add && !already) {
            mine[card_key].push(type);
            storeSet('mine_reactions', mine);
        }

        return already;
    }

    // ---------- mirror resolution & networking ----------

    var mirror_cache = null;

    function knownMirror() {
        if (mirror_cache) return mirror_cache;

        var stored = storeGet('cub_reactions_mirror', '');
        if (stored) { mirror_cache = stored; return stored; }

        // Piggyback on any CUB remnants already present in this build, if any.
        try {
            var host = window.localStorage.getItem('cub_alive') || window.localStorage.getItem('cub_domain');
            if (host) {
                host = host.replace(/^https?:\/\//, '');
                mirror_cache = host;
                return host;
            }
        } catch (e) {}

        return null;
    }

    function rememberMirror(m) {
        mirror_cache = m;
        storeSet('cub_reactions_mirror', m);
    }

    function forgetMirror() {
        mirror_cache = null;
        storeSet('cub_reactions_mirror', '');
    }

    function ajax(url, as_json, cb, errcb) {
        var opts = {
            url: url,
            method: 'GET',
            timeout: 5000,
            success: function (data) { cb(data); },
            error: function () { errcb && errcb(); }
        };
        if (as_json) opts.dataType = 'json';
        $.ajax(opts);
    }

    // Tries the known/cached mirror first, then falls back through the list,
    // on the REAL request (no separate throwaway ping), caching whichever
    // mirror actually answers for future calls.
    function withMirror(build_path, as_json, cb) {
        var known = knownMirror();
        var order = known ? [known].concat(MIRRORS.filter(function (m) { return m !== known; })) : MIRRORS.slice();

        (function step(i) {
            if (i >= order.length) return cb(null, null);

            var m = order[i];

            ajax('https://' + m + build_path, as_json, function (data) {
                rememberMirror(m);
                cb(m, data);
            }, function () {
                if (m === known) forgetMirror();
                step(i + 1);
            });
        })(0);
    }

    function fetchReactions(card_key, cb) {
        withMirror('/api/reactions/get/' + card_key, true, function (m, json) {
            cb((json && json.result) || []);
        });
    }

    function sendReaction(card_key, type, cb, errcb) {
        withMirror('/api/reactions/add/' + card_key + '/' + type + '?uid=' + encodeURIComponent(uid()), false, function (m) {
            if (m) cb(); else (errcb && errcb());
        });
    }

    function iconUrl(type) {
        var m = knownMirror() || MIRRORS[0];
        return 'https://' + m + '/img/reactions/' + type + '.svg';
    }

    // ---------- styling (mirrors CUB's own reaction.scss / start_new.scss rules) ----------

    function injectStyle() {
        if (document.getElementById('cub_reactions_style')) return;

        var css = '' +
            '.cub_reactions_row{display:flex;flex-wrap:wrap;margin:-0.5em;margin-bottom:1em;min-height:3.6em;align-items:center}' +
            '.cub_reactions_row>div{padding:0.5em}' +
            '.reaction{display:flex;align-items:center;flex-shrink:0;padding:0.5em;background-color:rgba(0,0,0,0.3);border-radius:5em}' +
            '.reaction__icon{width:1.6em;height:1.6em;opacity:0;transition:opacity .2s}' +
            '.reaction__count{padding:0 0.5em;font-weight:600;font-size:1.1em}' +
            '.reaction--voted{background-color:rgba(255,255,255,0.3)}' +
            '.button--cub-reaction svg{width:1.6em;height:1.6em}';

        var style = document.createElement('style');
        style.id = 'cub_reactions_style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(css));
        document.head.appendChild(style);
    }

    var REACTION_BTN_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="12" cy="12" r="9"/>' +
        '<path d="M8.5 14c0.8 1.3 2 2 3.5 2s2.7-0.7 3.5-2"/>' +
        '<circle cx="9" cy="9.5" r="0.9" fill="currentColor" stroke="none"/>' +
        '<circle cx="15" cy="9.5" r="0.9" fill="currentColor" stroke="none"/>' +
        '</svg>';

    // ---------- card-page integration ----------

    var ROW_ANCHORS = ['.full-start-new__rate-line', '.full-start__rate-line'];
    var BEFORE_ANCHORS = ['.full-start-new__details', '.full-start__details'];
    var BUTTONS_ANCHORS = ['.full-start-new__buttons', '.full-start__buttons'];

    function findFirst(root, list) {
        for (var i = 0; i < list.length; i++) {
            var el = root.find(list[i]).eq(0);
            if (el.length) return el;
        }
        return null;
    }

    function placeRow(root, row) {
        var after = findFirst(root, ROW_ANCHORS);
        if (after) { after.after(row); return true; }

        var before = findFirst(root, BEFORE_ANCHORS);
        if (before) { before.before(row); return true; }

        var buttons = findFirst(root, BUTTONS_ANCHORS);
        if (buttons) { buttons.before(row); return true; }

        return false;
    }

    function placeButton(root, btn) {
        var buttons = findFirst(root, BUTTONS_ANCHORS);
        if (buttons) { buttons.append(btn); return true; }
        return false;
    }

    var render_token = 0;

    function buildRow(reactions, card_key) {
        var row = $('<div class="cub_reactions_row"></div>');

        reactions = reactions.slice().sort(function (a, b) {
            return a.counter > b.counter ? -1 : a.counter < b.counter ? 1 : 0;
        });

        reactions.forEach(function (r) {
            var wrap = $('<div></div>');
            var pill = $('<div class="reaction reaction--' + r.type + '"></div>');
            var icon = $('<img class="reaction__icon">');
            var count = $('<div class="reaction__count"></div>');

            count.text(shortNumber(r.counter));

            icon.on('load', function () { icon.css('opacity', 1); });
            icon.attr('src', iconUrl(r.type));

            if (voted(card_key, r.type)) pill.addClass('reaction--voted');

            pill.append(icon).append(count);
            wrap.append(pill);
            row.append(wrap);
        });

        return row;
    }

    function shortNumber(n) {
        n = parseInt(n, 10) || 0;
        if (n < 1000) return String(n);
        if (n < 1000000) return (n / 1000).toFixed(n % 1000 >= 100 ? 1 : 0).replace(/\.0$/, '') + 'K';
        return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    }

    function selectItems(card_key, data) {
        return TYPES.map(function (type) {
            var already = voted(card_key, type);
            return {
                type: type,
                template: 'selectbox_icon',
                icon: '<img src="' + iconUrl(type) + '" />',
                title: t(type),
                ghost: already,
                noenter: already
            };
        });
    }

    function onFullCard(e) {
        var root = e.object && e.object.activity && e.object.activity.render ? e.object.activity.render() : null;
        if (!root || !root.length) return;
        if (root.find('.cub_reactions_row, .reaction').length) return; // native reactions already present - don't duplicate

        var movie = e.data && e.data.movie;
        if (!movie) return;

        var method = movie.name ? 'tv' : 'movie';
        var card_key = method + '_' + movie.id;
        var my_token = ++render_token;

        injectStyle();

        var row = $('<div class="cub_reactions_row"></div>');
        var placed = placeRow(root, row);
        if (!placed) return; // no known anchor on this build's card layout - nothing to hook into

        var btn = $('<div class="full-start__button selector button--cub-reaction">' + REACTION_BTN_SVG + '<span>' + t('title') + '</span></div>');
        placeButton(root, btn);

        var reactions_data = [];

        fetchReactions(card_key, function (result) {
            if (my_token !== render_token) return; // navigated away before this answered

            reactions_data = result || [];

            var fresh_row = buildRow(reactions_data, card_key);
            row.replaceWith(fresh_row);
            row = fresh_row;
        });

        btn.on('hover:enter', function () {
            Lampa.Select.show({
                title: t('title'),
                items: selectItems(card_key, reactions_data),
                onSelect: function (a) {
                    try { Lampa.Controller.toggle('content'); } catch (err) {}

                    if (voted(card_key, a.type)) {
                        noty(t('ready'));
                        return;
                    }

                    sendReaction(card_key, a.type, function () {
                        voted(card_key, a.type, true);

                        var found = reactions_data.filter(function (r) { return r.type === a.type; })[0];
                        if (found) found.counter = (parseInt(found.counter, 10) || 0) + 1;
                        else reactions_data.push({ type: a.type, counter: 1 });

                        var fresh_row = buildRow(reactions_data, card_key);
                        row.replaceWith(fresh_row);
                        row = fresh_row;
                    }, function () {
                        noty(t('fail'));
                    });
                },
                onBack: function () {
                    try { Lampa.Controller.toggle('content'); } catch (err) {}
                }
            });
        });
    }

    function start() {
        try {
            Lampa.Listener.follow('full', function (e) {
                if (e.type === 'complite') onFullCard(e);
            });
        } catch (e) {}
    }

    if (window.appready) start();
    else {
        try {
            Lampa.Listener.follow('app', function (e) {
                if (e.type === 'ready') start();
            });
        } catch (e) {}
    }
})();
