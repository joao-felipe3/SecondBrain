# Backup e restauração

O backup é um arquivo só, com o banco inteiro (dados e índices), comprimido e criptografado. Criar um backup só lê o banco.

## Preparar (uma vez)

No `Backend/.env`:

```
BACKUP_DIR=D:/Backups/SecondBrain
BACKUP_PASSPHRASE=uma frase com 16 caracteres ou mais
```

**Guarde a senha também fora do computador**, por exemplo num gerenciador de senhas. Sem ela, ninguém abre os backups. Ao
trocá-la, os arquivos antigos continuam pedindo a senha antiga.

`BACKUP_DIR` precisa ser um lugar fora do servidor do app. `BACKUP_KEEP_DAYS` muda o prazo de guarda, que é de 30 dias.

## Uma cópia por dia, sozinha

Com `BACKUP_DIR` preenchida, o próprio Backend faz um backup por dia, às 3 h. Se estava desligado nessa hora, faz assim que ligar.

- **Conferir:** Configurações, aba "Vigília e privacidade", em "Cópia de segurança": mostra a última e tem o botão "Fazer uma agora".
- **Se falhar:** tenta de novo a cada 15 minutos. Na terceira falha seguida, sai um aviso no painel de alertas, no máximo um por dia.
  O motivo fica no log do servidor.
- **Onde guardar:** numa pasta que o OneDrive ou outro serviço sincronize, a cópia também sai da máquina. O arquivo já vai cifrado.
- **Desligar:** apague `BACKUP_DIR` e reinicie.

## Usar à mão (na pasta `Backend`)

| O quê                            | Comando                               |
| -------------------------------- | ------------------------------------- |
| Criar um backup                  | `npm run backup`                      |
| Conferir se o mais novo restaura | `npm run backup:test`                 |
| Restaurar de verdade             | `npm run backup:restore -- <arquivo>` |

- **Criar** abre o arquivo de novo e confere tudo antes de apagar os vencidos. Os 7 mais novos ficam sempre.
- **Conferir** restaura num banco descartável no próprio computador, compara cada coleção e apaga esse banco. Vale
  rodar uma vez por mês.
- **Restaurar** grava no banco de `RESTORE_MONGODB_URI`, que precisa estar vazio. O comando nunca apaga nem mistura dados.
  Depois, aponte `MONGODB_URI` para esse banco e reinicie o servidor.

## Limites

- O que for gravado no app durante os segundos do backup pode ficar de fora. Prefira um horário sem uso.
- No computador de desenvolvimento, que abre um banco de teste, a cópia diária fica desligada. `npm run backup` copia o de uso.
- O arquivo não inclui o `.env` nem os dados que o Guardião guarda no próprio computador.
