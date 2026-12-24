// Entrar e sair do app (ADR-025). O estado da tela de entrada fica em `api/session.ts`.
import { forgetReads } from './offline/readCache';
import { sendOutbox } from './offline/outbox';
import { apiRequest } from './api/http';
import { useWellbeingStore } from '../stores/wellbeing';
import { sessionLocked, unlockSession } from './api/session';

interface SessionStatus {
  /** O servidor exige sessão? No computador, por padrão, não. */
  required: boolean;
  authenticated: boolean;
}

export function useSession() {
  const status = () => apiRequest<SessionStatus>('/auth/me');

  async function login(password: string): Promise<void> {
    await apiRequest('/auth/login', { method: 'POST', body: { password } });
    // confirma que o navegador guardou o cookie; sem isso os pedidos voltariam a ser recusados sem explicação
    if (!(await status()).authenticated) {
      throw new Error('O navegador não guardou a sessão. Confira se os cookies estão liberados.');
    }
    unlockSession();
  }

  /** Entrou por outra aba? Então esta também está liberada. */
  async function recheck(): Promise<void> {
    if (!sessionLocked.value) return;
    const current = await status().catch(() => null);
    if (current && (current.authenticated || !current.required)) unlockSession();
  }

  async function logout(): Promise<void> {
    await sendOutbox();
    await apiRequest('/auth/logout', { method: 'POST' });
    await forgetReads();
    await useWellbeingStore().forgetCopy();
    // recarregar tira da memória os dados que estavam na tela
    window.location.reload();
  }

  return { locked: sessionLocked, status, login, logout, recheck };
}
