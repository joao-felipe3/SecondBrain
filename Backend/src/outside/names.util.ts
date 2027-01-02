import { BadRequestException } from '@nestjs/common';

export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Pelo nome igual ou, sem ele, pelo único que o contém. Na dúvida, diz quais existem em vez de escolher. */
export function pick<T extends { name: string }>(items: T[], name: string, what: string): T {
  const wanted = plain(name);
  const exact = items.filter((item) => plain(item.name) === wanted);
  const found = exact.length
    ? exact
    : items.filter((item) => wanted && plain(item.name).includes(wanted));
  if (found.length === 1) return found[0];
  const names = (found.length ? found : items).map((item) => item.name).join(', ');
  throw new BadRequestException(
    found.length
      ? `"${name}" serve para mais de um nome de ${what}: ${names}.`
      : `Nenhum nome de ${what} parecido com "${name}". Existem: ${names}.`,
  );
}
