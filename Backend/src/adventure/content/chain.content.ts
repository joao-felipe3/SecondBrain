import type { Mark, RegionId } from '../adventure.types';

/**
 * A cadeia de causa e efeito que a Crônica conta (AV37): o que você fez e o que voltou por causa disso.
 * Só entram marcas cujo retorno está no conteúdo da região.
 */
export const CHAIN: { region: RegionId; mark: Mark; text: string }[] = [
  { region: 'forest', mark: 'tome', text: 'Você tratou a perna de Tomé, e ele mostrou a vala.' },
  { region: 'forest', mark: 'fiapo', text: 'Você soltou o goblin, e Fiapo guiou a guilda nas Minas.' },
  {
    region: 'forest',
    mark: 'verdade-bram',
    text: 'Você contou a Bram os três anos, e ele agradeceu por não ter sido enganado.',
  },
  {
    region: 'forest',
    mark: 'bram-poupado',
    text: 'Você poupou Bram da verdade, e ele seguiu certo de que acharia a irmã logo.',
  },
  {
    region: 'mines',
    mark: 'mineira-livre',
    text: 'Você disse que o suporte estava bom, e a mineira lembrou que o primeiro dela sempre esteve.',
  },
  {
    region: 'mines',
    mark: 'ordem-de-aldren',
    text: 'Você leu a ordem de Aldren, e Dorn parou sozinho.',
  },
  {
    region: 'mines',
    mark: 'livro-queimado',
    text: 'Você queimou o livro, e Dorn perdeu o rumo até Gloin o sentar ao lado da bigorna.',
  },
  { region: 'mines', mark: 'forja-apagada', text: 'Você quebrou o cadinho, e o rebite ficou frio.' },
  {
    region: 'swamp',
    mark: 'emboscada-negociada',
    text: 'Você negociou com os sapos, e eles ficaram em fila ao seu lado diante de Morga.',
  },
  {
    region: 'swamp',
    mark: 'nara-resgatada',
    text: 'Você prometeu voltar por Nara, e ela esperou o seu sinal até voltar à guilda.',
  },
  {
    region: 'ruins',
    mark: 'armadura-lembrada',
    text: 'Você deu uma página ao elmo, e a Armadura Oca ajudou contra os Livros Famintos.',
  },
  {
    region: 'ruins',
    mark: 'pagina',
    text: 'Você restaurou a crônica verdadeira, e o arquivista voltou a se sentar onde arrancou a página.',
  },
  {
    region: 'ruins',
    mark: 'sino-guardado',
    text: 'Você guardou o toque do sino, e o Escriba lembrou de um som.',
  },
  {
    region: 'ruins',
    mark: 'cancao-verdade',
    text: 'Você pediu a canção da verdade, e o Escriba parou para ouvir.',
  },
  {
    region: 'ruins',
    mark: 'cancao-esperanca',
    text: 'Você pediu a canção da esperança, e o Escriba parou para ouvir.',
  },
  {
    region: 'ruins',
    mark: 'esquecer-aceito',
    text: 'Você aceitou esquecer uma escolha pesada, e o Escriba devolveu a linha em branco.',
  },
  {
    region: 'salao',
    mark: 'estandarte-levado',
    text: 'Você levou o estandarte, e ele foi estendido sobre a mesa como um mapa.',
  },
  {
    region: 'salao',
    mark: 'resposta-lio',
    text: 'Você disse a Aldren que veio buscar Lio, e ele sentiu falta dele e alívio.',
  },
  {
    region: 'salao',
    mark: 'resposta-aldren',
    text: 'Você disse a Aldren que veio buscá-lo, e ele perguntou como Lio estava.',
  },
];

/** O caminho da região em frases, na ordem em que a história passa por elas. */
export function chainOf(region: RegionId, marks: Mark[]): string[] {
  return CHAIN.filter((c) => c.region === region && marks.includes(c.mark)).map((c) => c.text);
}
