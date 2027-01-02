# ADR-053: Personagem querido na campanha

- **Status:** Aceita
- **Data:** 01/01/2027
- **Fase:** Fase 10 (extensão) — Aventura

## 1. Contexto

O dono do app quer alguém querido por perto na campanha: um retrato ao lado do herói e um boneco no acampamento da pausa. A arte retrata uma pessoa de verdade, e o repositório é público. As imagens do herói e dos personagens da história ficam em `Frontend/public`; as desta pessoa não podem ficar.

## 2. Decisão

1. **Nada no repositório.** Nome, falas e imagens ficam só no banco de quem usa (`partner_characters`, um documento por pessoa). As imagens são WebP embutidos em texto (`data:`), e não arquivos servidos pelo site.
2. **Um arquivo de entrada.** `scripts/partner-character/pack.py` junta a arte num JSON, que entra em Configurações → Jogo. O script recusa um destino que o git guardaria.
3. **O servidor confere cada imagem.** Só passa WebP em base64, com limite de tamanho; o texto vai para `src` e para `url(...)`, então SVG, endereços e qualquer outro caractere são recusados.
4. **Só companhia.** O personagem tem lugar fixo no acampamento, acena e diz uma frase quando a história já terminou e nenhuma escolha espera resposta. Não corre risco, não some, não dá prêmio e não muda a campanha. Nenhuma fala cobra ou apressa, e não há toque a mais.
5. **Um acessório que se põe e tira.** O arquivo pode trazer uma peça (uma flor no cabelo, por exemplo) em camadas transparentes. Ela vai por cima do retrato, do rosto e do boneco, e o botão fica junto dos dois retratos. Não é item de loja: não custa moeda nem muda atributo.
6. **A cartógrafa da viagem.** O arquivo pode trazer mais quatro poses e uma cena. Cada uma é opcional, e um arquivo antigo continua valendo.
   - Na trilha, só nos focos de colheita: chega aos 20 segundos, fica 45, vai embora e volta 3 minutos depois. Entra e sai andando pela beira da cena (ou aos poucos, se o arquivo não traz a caminhada). Desenha no caderno ou colhe uma erva. Nunca divide a tela com um monstro, e some se o foco for pausado ou interrompido.
   - No acampamento, espera sentada e levanta para falar. As falas alternam entre o lugar e as da pessoa (as do app, se ela não escreveu nenhuma). As do lugar não dependem de nenhuma escolha da história.
   - No mapa, deixa um recado em cada região terminada.
   - No último acampamento do Salão Vazio, depois da última fala, a cena dos dois voltando para casa entra no lugar do acampamento. É a mesma em qualquer final.
7. **Uma história própria, sem obrigação.** Uma conversa curta por região, cinco no total, sempre na mesma ordem.
   - Fica disponível a partir do quarto foco da região, atrás de um botão que só aparece quando nada mais espera resposta. Pode ser deixada para depois: a que não foi ouvida espera, mesmo em outra região. As já ouvidas ficam no mapa.
   - A campanha guarda só quantas foram ouvidas até o fim (`partnerTalks`), e recomeçar a aventura recomeça a história.
   - O texto do app é geral. Quem quiser reescreve cada conversa em Configurações → Jogo; só o que foi reescrito vai para o servidor.
8. **Comenta o que aconteceu, sem julgar.** Depois de uma decisão, ou no fim de uma região, a fala do acampamento dá lugar a uma sobre aquilo. Numa pausa pulada, ela só diz que a guilda cuidou. Nenhum comentário dá prêmio, cobra ou muda a história. As falas do lugar continuam valendo nos outros acampamentos.
9. **Fora do Quarto.** Isto é jogo, não registro da relação: não lê nem grava nada do Diário Trancado ([ADR-052](052-private-relationships-vault-and-care.md)).

## 3. Consequências

- Sem personagem guardado, ou com o jogo desligado, o app fica como era.
- O personagem entra no "Exportar tudo" e sai junto com o grupo Relacionamentos do reset.
- As imagens (cerca de 280 KB) vêm numa resposta só, uma vez por abertura do app, e não ficam guardadas no navegador. Sem rede, o acampamento aparece sem o personagem.

## 4. Onde no código

- `Backend/src/partner-character/`
- `Frontend/features/adventure/composables/usePartnerCharacter.ts`
- `Frontend/features/adventure/composables/partnerStory.ts` (as conversas e os comentários)
- `Frontend/features/adventure/components/PartnerOnTrail.vue`, `PartnerTalk.vue` e `AdventureCamp.vue`
- `Frontend/features/settings/components/PartnerCharacterSettings.vue`
- `Frontend/features/hero/components/PartnerPortraits.vue`
- `scripts/partner-character/pack.py`

## 5. Validação

- `Backend/tests/integration/partner-character.integration.spec.ts`
- `Frontend/tests/unit/partner-character.spec.ts` e `adventure-camp.spec.ts`
