# Radar APP/ACC — servidor das telas em rede num container (para VPS que já tem um proxy de borda em Docker).
# Ver docs/implantacao_vps.md, "VPS com proxy de borda em Docker".
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && mkdir -p node_modules/.vite node_modules/.vite-node node_modules/.vite-temp && chown -R node:node node_modules/.vite node_modules/.vite-node node_modules/.vite-temp
USER node
EXPOSE 8080
CMD ["node_modules/.bin/vite-node", "tools/servidor_rede_iniciar.ts"]
