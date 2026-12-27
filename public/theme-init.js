/**
 * Aplica o tema (light/dark) antes do primeiro paint para evitar flash.
 * Lê a escolha salva em `bm:theme` (JSON string) ou usa a preferência do sistema.
 * Este arquivo é servido same-origin, compatível com a CSP `script-src 'self'`.
 */
(function () {
  try {
    var stored = localStorage.getItem('bm:theme');
    var mode = null;
    var isSystem = false;
    if (stored) {
      try {
        var parsed = JSON.parse(stored);
        if (parsed === 'light' || parsed === 'dark') {
          mode = parsed;
        } else if (parsed === 'system') {
          isSystem = true;
        }
      } catch (e) {
        if (stored === 'light' || stored === 'dark') {
          mode = stored;
        } else if (stored === 'system') {
          isSystem = true;
        }
      }
    }
    if (!mode && (isSystem || !stored)) {
      mode =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    }
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = mode;
  } catch (e) {
    // Sem localStorage: mantém o tema padrão do DaisyUI.
  }
})();
