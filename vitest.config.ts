import { defineConfig } from 'vitest/config';
// setup: define o modelo de desempenho (OpenAP) lido do disco antes dos testes
export default defineConfig({ test: { setupFiles: ['tests/setup.ts'] } });
