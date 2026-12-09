import { defineConfig } from 'vite';
// base relativa: o build roda servido de qualquer pasta (artefato, GitHub Pages, arquivo local por servidor)
// três páginas: simulador (index.html), ficha de instrução para tablet (ficha.html) e bloco básico ATM002 (basico.html)
export default defineConfig({ base: './', build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', ficha: 'ficha.html', basico: 'basico.html' } } } });
