FROM node:22-slim
WORKDIR /app

# Só o que o servidor precisa; node_modules do PC (Windows) fica de fora (.dockerignore)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY scripts ./scripts
COPY entrada.sh ./
# Tira o fim de linha do Windows, se vier no arquivo
RUN sed -i 's/\r$//' entrada.sh

ENV NODE_ENV=production \
    PORT=8080 \
    TURSO_DATABASE_URL=file:/data/hubrpg.sqlite

CMD ["sh", "entrada.sh"]
