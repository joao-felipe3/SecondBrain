import { SetMetadata } from '@nestjs/common';

export const GUARDIAN_DEVICE_KEY = 'auth:guardian-device';

/**
 * Rota que o Guardião do computador usa: além da sessão, aceita a credencial do aparelho. Nas outras rotas ela não
 * vale, então quem copiar a credencial não lê as tarefas nem as notas.
 */
export const GuardianDevice = () => SetMetadata(GUARDIAN_DEVICE_KEY, true);
