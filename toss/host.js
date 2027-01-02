
function updateInsets(values) {
  for (const edge of ['top', 'bottom', 'left', 'right']) {
    const value = values?.[edge];
    if (Number.isFinite(value) && value >= 0 && value < innerHeight / 2)
      document.documentElement.style.setProperty('--host-' + edge, value + 'px');
  }
}

const platform = 'toss';
if (platform === 'toss' && window.ReactNativeWebView) {
  import('@apps-in-toss/web-framework').then(({ SafeArea }) => {
    updateInsets(SafeArea.get());
    const stop = SafeArea.subscribe({ onEvent: updateInsets });
    window.addEventListener('pagehide', event => { if (!event.persisted) stop?.(); });
    updateInsets(SafeArea.get());
  }).catch(() => {}); // The CSS host bar and env() fallback remain usable without a bridge.
}
