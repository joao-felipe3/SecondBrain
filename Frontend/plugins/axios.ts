import axios from 'axios';
import { clientIdHeaders } from '~/composables/live/clientId';

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();

  const api = axios.create({
    baseURL: config.public.apiBase || 'http://localhost:3000',
  });

  // a gravação diz de qual aba veio (aviso ao vivo, Fase 7, Onda C)
  api.interceptors.request.use((request) => {
    for (const [name, value] of Object.entries(clientIdHeaders(request.method))) {
      request.headers.set(name, value);
    }
    return request;
  });

  nuxtApp.provide('api', api);
});
