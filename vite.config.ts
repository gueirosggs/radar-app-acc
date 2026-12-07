import { defineConfig } from 'vite';
// base relativa: o build roda servido de qualquer pasta (artefato, GitHub Pages, arquivo local por servidor)
export default defineConfig({ base: './', build: { target: 'es2022' } });
