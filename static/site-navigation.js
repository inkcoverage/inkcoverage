// Native disclosure navigation also works without JavaScript.
(() => {
  const menu = document.querySelector('.mobile-site-menu');
  if (!menu) return;
  const trigger = menu.querySelector('summary');
  const mobile = matchMedia('(max-width: 900px)');
  function close(restoreFocus = false) {
    menu.open = false;
    if (restoreFocus) trigger.focus({preventScroll: true});
  }
  for (const link of menu.querySelectorAll('a')) {
    if (new URL(link.href).pathname === location.pathname) link.setAttribute('aria-current', 'page');
  }
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a')) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      event.preventDefault(); close(true);
    }
  });
  mobile.addEventListener('change', () => { if (!mobile.matches) close(); });
})();

// Preserve in-page switching, including open documents, at phone widths.
(() => {
  const links = document.querySelector('.ic-ui .lang-switcher');
  if (!links) return;
  const picker = document.createElement('select');
  picker.id = 'mobileLang';
  picker.dataset.i18nAria = 'language_label';
  picker.setAttribute('aria-label', links.getAttribute('aria-label'));
  for (const link of links.querySelectorAll('[data-lang]')) {
    const option = new Option(link.textContent, link.dataset.lang);
    option.label = link.getAttribute('aria-label');
    option.selected = link.classList.contains('active');
    picker.add(option);
  }
  picker.addEventListener('change', () => setLang(picker.value));
  links.after(picker);
})();
