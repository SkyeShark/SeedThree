// An update of the published page puts its files under new names and takes the old ones away. A page that was open before
// it, or came out of the browser's cache, then asks for files that are gone: the plant that was chosen never comes and the
// last one stays. So when something fails to load, the page looks whether it is still the published one, and if it is
// not, loads itself anew, once.

/** Is a page that runs `script` older than the published `html`? False where the html names no build at all. */
export function outdated(html, script) {
  const name = script.split('/').pop().split('?')[0];
  return /assets\/index-[\w-]+\.js/.test(html) && !html.includes(name);
}

/** Watches from the page's start. Returns the look itself, for a start that fails. */
export function stayCurrent() {
  if (!import.meta.env?.PROD) return () => {}; // the dev server renews the page by itself
  const script = document.querySelector('script[type="module"][src]')?.src;
  if (!script) return () => {};
  let looking = false;
  const look = async () => {
    if (looking) return;
    looking = true;
    try {
      const html = await (await fetch(location.pathname, { cache: 'no-store' })).text();
      if (outdated(html, script) && sessionStorage.getItem('seedthree-renewed') !== script) {
        sessionStorage.setItem('seedthree-renewed', script);
        location.reload();
        return;
      }
    } catch { /* no connection: the page stays as it is */ }
    setTimeout(() => { looking = false; }, 20000);
  };
  window.addEventListener('unhandledrejection', look); // a plant, a texture or a model that did not load
  window.addEventListener('vite:preloadError', look);
  return look;
}
