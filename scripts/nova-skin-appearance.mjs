import { readFileSync } from 'node:fs';
import { buildAppearanceCss } from './nova-skin-appearance/bwa-styles.mjs';

const startAnchor = '  function start() {\n    settings();';
const destroyAnchor = "      if (e.type === 'destroy') {\n        if (pendingLive()) {";
export const appearanceAnchors = [
  '  function start() {',
  '  function settings() {',
  "param: { name: ENABLED_KEY, type: 'trigger', default: true }"
];
export const appearanceFunctions = [
  'enabled', 'settings', 'uiFrame', 'buildHero', 'buildRows', 'buildCard',
  'stamp', 'viewMode', 'scrollTo', 'focusNode', 'bind', 'restoreFocus',
  'novaUp', 'novaDown', 'novaLeft', 'novaRight', 'hookController', 'addCSS',
  'fitToolbar', 'get', 'save', 'pickResume', 'seek', 'lockRelease',
  'refreshCollection', 'inSkin', 'sourceTitle', 'shortQuality', 'isSeen',
  'play', 'longPress', 'keyIndex', 'preselectPage', 'probeStop', 'searchRecover',
  'forget', 'pendingLive', 'refreshMarks', 'tmdbId', 'tmdbKind', 'episodeRuntime',
  'seasonNumber', 'heroArt', 'heroLogo', 'logoDraw', 'bindPlay', 'chooseOption', 'ownArt', 'toolbarFocused', 'paintThumb', 'watchThumb', 'splitSourceName', 'seasonSeen', 'runtimeText', 'dropShow', 'knownQuality', 'currentSourceKey'
];

export function patchAppearance(source) {
  if (source.includes('function installNovaAppearance(')) {
    throw new Error('Appearance patch is already installed');
  }
  for (const anchor of [...appearanceAnchors, startAnchor, destroyAnchor]) {
    const count = source.split(anchor).length - 1;
    if (count !== 1) throw new Error(`Appearance anchor must occur exactly once; found ${count}: ${anchor}`);
  }
  for (const name of appearanceFunctions) {
    const count = [...source.matchAll(new RegExp(`\\bfunction ${name}\\s*\\(`, 'g'))].length;
    if (count !== 1) throw new Error(`Appearance function must occur exactly once; found ${count}: ${name}`);
  }
  let runtime = readFileSync(new URL('./nova-skin-appearance/runtime.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n').trimEnd();
  const ratings = readFileSync(new URL('./nova-skin-appearance/ratings.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n').trimEnd();
  const mobile = ratings + '\n\n' + readFileSync(new URL('./nova-skin-appearance/mobile.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n').trimEnd();
  const mobileAnchor = '  function custom() {';
  if (runtime.split(mobileAnchor).length !== 2) throw new Error('Mobile runtime anchor must occur exactly once');
  runtime = runtime.replace(mobileAnchor, mobile.split('\n').map(line => line ? '  ' + line : '').join('\n') + '\n\n' + mobileAnchor);
  const css = buildAppearanceCss();
  // Back activates Online immediately, then destroys the actor 200 ms later.
  // That delayed event must never detach the newly active Online layout.
  source = source.replace(destroyAnchor,
    "      if (e.type === 'destroy') {\n" +
    "        var active = Lampa.Activity.active();\n" +
    "        if (e.object && active && e.object !== active) return;\n" +
    '        if (pendingLive()) {');
  return source.replace(startAnchor,
    runtime.split('\n').map(line => line ? '  ' + line : '').join('\n') + '\n\n' +
    '  function start() {\n    installNovaAppearance(' + JSON.stringify(css) + ');\n    settings();');
}
