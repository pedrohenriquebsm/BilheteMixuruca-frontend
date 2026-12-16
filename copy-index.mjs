import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Com SSR habilitado, o Angular gera `index.csr.html` quando todas as rotas
 * são renderizadas no cliente. A hospedagem estática (Cloudflare Pages /
 * http-server) procura por `index.html`, então mantemos os dois arquivos.
 */
const browserDir = join('dist', 'bilhete-mixuruca', 'browser');
const csrIndex = join(browserDir, 'index.csr.html');
const index = join(browserDir, 'index.html');

if (existsSync(csrIndex)) {
  copyFileSync(csrIndex, index);
  console.log(`index.html criado a partir de index.csr.html`);
} else {
  console.log('index.csr.html não encontrado; nada a copiar.');
}
