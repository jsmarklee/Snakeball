import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Only the isolated QA entry uses this projection. Fail closed if the shared
// document changes shape. Keep the real game, settings and run records.
export function qaHtml(source) {
  let html = source;
  function span(start, end, replacement = '') {
    for (const marker of [start, end]) assert.equal(html.split(marker).length, 2, marker);
    const a = html.indexOf(start), b = html.indexOf(end);
    assert.ok(a < b, start);
    html = html.slice(0, a) + replacement + '\n' + html.slice(b);
  }

  assert.ok(html.includes('const ADS_ENABLED = false;'));
  assert.ok(html.includes("if (gameState === 'playing') pauseGame();"));
  span('<script src="https://cdn.jsdelivr.net/npm/three@0.160.0/', '<script type="module">\n(function ()',
    '<script type="module" src="./host.js"></script>');
  span('<!-- three.js load guard.', '<script type="module">\n\n// ===',
    '<script type="module">import * as THREE from "three"; window.THREE = THREE;</script>');

  // Retain the game modules and shop. Isolate external services and credentials.
  span('const TOSS_SKU_BY_ID = {', '// getPendingOrders() 는', 'const TOSS_SKU_BY_ID = {};');
  span('const firebaseConfig = {', 'const LB_REGION', 'const firebaseConfig = null;');
  span('function _xpLoad() {', '// 이 빌드에서 따라갈', 'function _xpLoad() { return Promise.resolve({games: []}); }');
  function once(signature, replacement) {
    assert.equal(html.split(signature).length, 2, signature);
    html = html.replace(signature, () => replacement);
  }
  once('const platform = detectPlatform();', "const platform = 'toss';");
  once('if (window.firebase &&', 'if (firebaseConfig && window.firebase &&');
  for (const [name, result] of Object.entries({
    openExternal: '', composeEmail: '', deleteMyData: '', recoverFromCode: '', showRecoveryCode: '',
    ensureTossLogin: 'false', loadTossProductCatalog: '', flushTossPending: '', purchase: "'unavailable'",
    canAfford: 'false',
  })) {
    const signature = html.match(new RegExp('function ' + name + '[(][^)]*[)] [{]'))?.[0];
    assert.ok(signature, name);
    once(signature, signature + ' return ' + result + ';');
  }
  html = html.replaceAll("import('@apps-in-toss/web-framework')", "import('./qa-bridge.js')")
    .replaceAll("if (platform === 'toss') void loadTossProductCatalog();", '');
  html = html.replaceAll(/(?:window\.)?\blocalStorage\b/g, 'window.qaStore')
    .replaceAll(/env\(safe-area-inset-(top|bottom|left|right)(?:, 0px)?\)/g, 'var(--qa-$1)')
    .replace("window.addEventListener('pagehide', event => {", `window.addEventListener('pagehide', event => {
      if (gameState === 'tutorial') releaseSteeringGesture();
      if (gameState === 'playing') pauseGame();
      else suspendRunAudio();`);
  assert.doesNotMatch(html, /<script src="https:|\bfetch\(|ait\.\d+|\blocalStorage\b|@apps-in-toss\/web-framework['"]/);
  const policy = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; form-action 'none'";
  once('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">');
  const store = readFileSync(new URL('./store.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./qa.css', import.meta.url), 'utf8');
  return html.replace('</head>', '<style>' + css + '</style><script>' + store + '</script></head>');
}
