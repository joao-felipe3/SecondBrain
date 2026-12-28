// O que dizer quando os avisos com o app fechado não podem ser ativados, ou quando o teste não chega (Fase 17, item 45).

export type PushProblem =
  | 'insecure'
  | 'ios-not-installed'
  | 'unsupported'
  | 'denied'
  | 'app-denied'
  | 'dismissed'
  | 'vapid-not-configured'
  | 'fcm-not-configured'
  | 'sw-failed'
  | 'push-service'
  | 'server'
  // só no teste
  | 'no-subscriptions'
  | 'expired'
  | 'keys-refused'
  | 'refused'
  | 'unreachable';

export const PUSH_PROBLEMS: Record<PushProblem, string> = {
  insecure:
    'O navegador só permite avisos em endereço seguro (https) ou no próprio computador (localhost).',
  'ios-not-installed':
    'No iPhone e no iPad, os avisos só funcionam com o app instalado: toque em Compartilhar, "Adicionar à Tela de Início", e abra por lá.',
  unsupported: 'Este navegador não recebe avisos com o app fechado.',
  denied:
    'O navegador está bloqueando os avisos deste site. Libere "Notificações" no ícone ao lado do endereço e tente de novo.',
  'app-denied':
    'O Android está bloqueando os avisos deste app. Libere em Configurações do celular → Apps → SecondBrain → Notificações.',
  dismissed: 'A permissão não foi dada. Tente de novo e escolha "Permitir".',
  'vapid-not-configured':
    'Faltam as chaves de envio no servidor. Na pasta Backend, rode "npm run push:keys" e reinicie o Backend.',
  'fcm-not-configured':
    'Falta a conta de serviço do Firebase no servidor (Project/DEPLOY.md, "Avisos no app Android").',
  'sw-failed': 'O navegador não conseguiu preparar o recebimento. Recarregue a página e tente de novo.',
  'push-service':
    'O serviço de avisos do navegador não respondeu a tempo. Espere um minuto e tente de novo. No Brave, ligue "Usar serviços do Google para mensagens push" nas configurações dele.',
  server: 'O servidor não respondeu. Confira se ele está ligado e tente de novo.',
  'no-subscriptions': 'O servidor não conhece este aparelho. Ative de novo.',
  expired: 'O navegador tinha cancelado os avisos deste aparelho. Ative de novo.',
  'keys-refused':
    'As chaves do servidor não são as que este aparelho usou. Ative de novo; se continuar, confira as linhas VAPID_ do .env.',
  refused: 'O serviço de avisos do navegador recusou o envio. Tente de novo daqui a pouco.',
  unreachable:
    'O servidor não conseguiu falar com o serviço de avisos do navegador. Confira a internet dele.',
};

/** Problemas que se resolvem inscrevendo o aparelho outra vez. */
export const NEEDS_NEW_SUBSCRIPTION: readonly PushProblem[] = [
  'no-subscriptions',
  'expired',
  'keys-refused',
];

export const PUSH_HELD = {
  silenced: 'Os outros avisos estão parados: "Silenciar notificações" está ligado.',
  away: 'Os outros avisos estão parados: hoje é um dia de ausência.',
  'quiet-hours': 'Os outros avisos estão parados agora, por causa do horário de silêncio.',
} as const;
