(async () => {
  const bridge = window.magpie;
  if (!bridge) {
    location.replace('http://127.0.0.1:3489/');
    return;
  }
  try {
    const current = await bridge.ready;
    const options = await bridge.options.get();
    const port = Number(options?.port ?? 3489);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid Tidy port');
    const destination = new URL(bridge.service || `http://127.0.0.1:${port}/`, location.href);
    // The service pins Host: 127.0.0.1:<port>; loopback aliases would get 403.
    if (destination.hostname === 'localhost' || destination.hostname === '::1' || destination.hostname === '[::1]') destination.hostname = '127.0.0.1';
    if (typeof current?.lang === 'string') destination.searchParams.set('lang', current.lang);
    if (typeof current?.dark === 'boolean') destination.searchParams.set('theme', current.dark ? 'dark' : 'light');
    const inherited = ['bg', 'fg', 'muted', 'card', 'card2', 'pane', 'line', 'accent', 'accentSoft', 'accentFg', 'font', 'segTrack', 'segThumb'];
    const tokens = new URLSearchParams();
    for (const key of inherited) {
      const value = current?.tokens?.[key];
      if (typeof value === 'string') tokens.set(key, value);
    }
    destination.hash = tokens.toString();
    location.replace(destination.href);
  } catch {
    const english = String(navigator.language || '').toLowerCase().startsWith('en');
    document.documentElement.lang = english ? 'en' : 'zh-CN';
    document.getElementById('status').textContent = english
      ? 'Could not reach magpie. Reopen Tidy from magpie.'
      : '无法连接 Magpie。请重新打开整理。';
  }
})();
