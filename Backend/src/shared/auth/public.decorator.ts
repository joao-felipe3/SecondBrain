import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'auth:public';

/** Rota aberta sem sessão. Só para o que não tem como ter uma (login) ou se protege sozinho (webhook assinado). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
