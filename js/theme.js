// Applied before styles load to avoid flashing the wrong theme.
(() => {
  const root = document.documentElement;
  let theme = 'dark';
  try { theme = localStorage.getItem('vantage-theme') === 'light' ? 'light' : 'dark'; } catch {}
  root.dataset.theme = theme;
  window.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle');
    const update = () => {
      const dark = root.dataset.theme === 'dark';
      button.textContent = dark ? 'Light theme' : 'Dark theme';
      button.setAttribute('aria-pressed', String(dark));
    };
    update();
    button.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('vantage-theme', root.dataset.theme); } catch {}
      update();
      window.dispatchEvent(new Event('themechange'));
    });
  });
})();
