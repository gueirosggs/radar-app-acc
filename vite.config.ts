import { defineConfig } from 'vite';
// base relativa: o build roda servido de qualquer pasta (artefato, GitHub Pages, arquivo local por servidor)
// quatro páginas: simulador (index.html), ficha de instrução (ficha.html), bloco básico ATM002 (basico.html) e áreas do sistema (portal.html)
export default defineConfig({ base: './', build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', ficha: 'ficha.html', basico: 'basico.html', portal: 'portal.html' } } } });
