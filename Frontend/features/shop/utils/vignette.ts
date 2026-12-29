// A vinheta de cada recompensa no cardápio do celular: um detalhe da própria taverna, escolhido por palavras do nome.
// É só enfeite; sem palavra conhecida, o baú, as garrafas e os potes se revezam pela posição na lista.
const WORDS: ReadonlyArray<[RegExp, string]> = [
  [/livro|leitura|\bler\b/i, 'book'],
  [/caf[eé]|ch[aá]\b|cerveja|vinho|bebida|suco/i, 'mug'],
  [/m[uú]sica|show|s[eé]rie|filme|epis[oó]dio/i, 'lute'],
  [/doce|chocolate|lanche|comida|sorvete|pizza/i, 'jars'],
];
const OTHERS = ['chest', 'bottles', 'jars'];

export function vignette(name: string, position: number): string {
  const found = WORDS.find(([words]) => words.test(name))?.[1];
  return `/imagens/phone/tavern-${found ?? OTHERS[position % OTHERS.length]}.webp`;
}
