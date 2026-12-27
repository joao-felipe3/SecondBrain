/** Um endereço colado inteiro vira só o domínio, que é o que o Guardião compara. */
export const siteOf = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#:]/)[0] ?? '';
