import { defineConfig } from 'vite';
// base relativa: o build roda servido de qualquer pasta (artefato, GitHub Pages, arquivo local por servidor)
// duas páginas: simulador (index.html) e ficha de instrução para tablet (ficha.html)
export default defineConfig({ base: './', build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', ficha: 'ficha.html' } } } });
