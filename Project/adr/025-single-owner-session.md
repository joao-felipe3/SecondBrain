# ADR-025: Sessão de um dono só e API fechada por padrão

- **Status**: ✅ Aceito (26/12/2026); em uso no app de casa
- **Data**: 2026-12-22
- **Domínio**: Backend, Frontend e cliente desktop

## 1. Contexto

O release da Fase 17 põe o app em nuvem, e hoje não há login: 25 dos 49 controllers aceitam o `userId` que o cliente mandar. Por enquanto
o app é de uma pessoa só. Cadastro, convite e recuperação de senha por e-mail não têm quem use.

## 2. Decisão

- **Um dono.** A sessão é sempre do `default-user`, que já é o id dos dados gravados. A migração não troca o id de nada.
- **Um guard em toda rota.** Com `AUTH_REQUIRED` ligado, só passa quem tem sessão ou a rota marcada com `@Public()`.
- **Rota antiga não é reescrita.** O guard recusa o pedido que cita um `userId` diferente do da sessão, no endereço, na query ou no corpo.
- **Rota nova usa `@CurrentUser()`** e nunca recebe `:userId`.
- **Na dúvida, fecha.** Valor desconhecido em `AUTH_REQUIRED` liga a exigência. Sem ela, nada muda no uso local, e na nuvem o
  Backend nem sobe (`assertAuthInCloud()`).
- **No navegador, cookie `HttpOnly`, `Secure` e `SameSite`.** Cabeçalho não serve, porque o `EventSource` dos avisos ao vivo não envia um.
- **No Guardião, credencial do aparelho** no cabeçalho `Authorization`, guardada no servidor só como hash. Ela só vale nas rotas marcadas com
  `@GuardianDevice()`, para uma cópia dela não abrir tarefas e notas. A extensão conversa apenas com
  o Guardião, dentro do computador, e não precisa de credencial.
- **As entradas de fora** (Claude e captura rápida) têm chaves próprias, pedidas também com a exigência desligada
  ([ADR-040](040-outside-keys.md)).

## 3. Drivers

- Fechar tudo num lugar só, em vez de lembrar de proteger cada rota.
- Mexer pouco no código que a Fase 15A também usa.

## 4. Onde no código

- `Backend/src/shared/auth/`: guard, `@Public()`, `authRequired()`, e o login (`AuthService`), que implementa o `SessionResolver`.
- `Backend/scripts/set-owner-password.ts`: cria ou troca a senha do dono.
- `Frontend/composables/api/session.ts` e `features/session/`: a tela de entrada e a espera dos pedidos recusados.
- `Backend/src/shared/user/current-user.decorator.ts`: quem está pedindo.
- `Backend/src/combat/combat.gateway.ts`: o guard não cobre a conexão do socket, então ela confere por conta própria, e de novo a cada
  minuto.
- `Desktop/src-tauri/src/secret.rs`, `store.rs` e `backend.rs`: a credencial cifrada, a exigência de HTTPS e o 401 que volta para a fila.
- `Backend/src/main.ts`: o Swagger também não passa pelo guard e some quando a sessão é exigida.

## 5. Consequências

- **Positivas**: a base entra sem mudar o uso atual, e o login vira a implementação de uma classe e uma tela.
- **Trade-offs**: ter outras pessoas no futuro pede outra decisão. Será preciso conferir de quem é cada registro buscado por `_id`, o que o
  guard não faz: com um dono só, todo registro é dele.

## 6. Validação

`session.guard.spec.ts`, `auth-login.integration.spec.ts` e `auth-everywhere.integration.spec.ts` (todas as rotas, socket e avisos): desligado nada muda; ligado sem login só o público responde; id de outro usuário
é recusado.

## 7. ADRs relacionadas

[ADR-013](013-view-cache-and-live-updates.md) (avisos ao vivo) e [ADR-024](024-progress-suggestions-and-city-places.md) (Fase 15A).
