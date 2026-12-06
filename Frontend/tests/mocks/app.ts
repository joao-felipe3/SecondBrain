import { vi } from 'vitest';

// o Axios saiu (F-01): as chamadas passam pelo `$fetch` (ver `fakeServer.ts`)
export const useNuxtApp = () => ({});

export const useRuntimeConfig = () => ({
  public: {
    apiBase: 'http://localhost:3000',
  },
});

export const defineNuxtPlugin = (fn: any) => fn;
export const defineNuxtComponent = (fn: any) => fn;
export const preloadRouteComponents = vi.fn().mockResolvedValue(undefined);
