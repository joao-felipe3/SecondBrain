# ADR-030: Diagnóstico inicial com três perguntas opcionais

- **Status**: ✅ Aceito (23/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

O item 27 da Fase 15B pede um diagnóstico inicial: rotina, energia, objetivos, restrições e se a pessoa rende mais de manhã ou à
noite. O app já observa rotina, energia e foco. Faltava o que ele não tem como saber sozinho, sem criar um questionário na
entrada.

## Decisão

- No fim da aba "Padrões", junto de "O que o app já sabe de você", um botão **"Completar"** abre três perguntas: o que a pessoa
  quer conquistar, o que atrapalha a rotina e quando ela acha que rende mais.
- **Todas são opcionais**, e nada abre sozinho nem avisa. Dá para mudar depois; apagar todas as respostas apaga o registro.
- O que atrapalha a rotina é uma lista curta, sem texto livre, porque o motivo pode ser íntimo. Só o objetivo é texto, com até
  120 letras.
- **As respostas não vão para a IA** e, por enquanto, não mudam plano, agenda nem jogo. Usá-las no plano de 4 a 8 semanas é
  assunto da decisão do item 28.
- O app não corrige a pessoa com o que observou: quando ela acha que rende num período e foca mais em outro, mostra os dois.

## Onde no código

- `Backend/src/mirror/rules/self-profile.util.ts`: as opções e a limpeza das respostas.
- `self_profiles`: um documento por pessoa. `GET /mirror/portrait` devolve o observado e o contado; `POST` guarda as respostas.
- `Frontend/features/mirror/components/PortraitSection.vue`: as perguntas.

## Consequências

- O "scouting report" do requisito é a própria seção, montada na hora, e não um relatório guardado.
- Uma restrição fora da lista não tem onde ser escrita. Se fizer falta no uso, a lista cresce.
