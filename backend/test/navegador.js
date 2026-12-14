// Carrega o código do site (frontend/src) direto no Node, sem empacotar: completa a extensão dos
// imports (o Vite aceita sem ".js") e põe o endereço da API do teste no lugar do import.meta.env.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SITE = new URL('../../frontend/src/', import.meta.url).href;

export function carregarDoSite(urlDaApi) {
  registerHooks({
    resolve(nome, contexto, proximo) {
      if (contexto.parentURL?.startsWith(SITE) && nome.startsWith('.')) {
        const comJs = new URL(`${nome}.js`, contexto.parentURL);
        if (existsSync(fileURLToPath(comJs))) return proximo(comJs.href, contexto);
      }
      return proximo(nome, contexto);
    },
    load(url, contexto, proximo) {
      const r = proximo(url, contexto);
      if (!url.startsWith(SITE)) return r;
      const source = String(r.source).replace(/import\.meta\.env\.VITE_API_URL/g, JSON.stringify(urlDaApi));
      return { ...r, source };
    },
  });
  return async () => ({
    ...await import(new URL('backup/backup.js', SITE).href),
    ...await import(new URL('backup/restauracao.js', SITE).href),
  });
}
