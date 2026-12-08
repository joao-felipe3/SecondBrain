/**
 * O multer entrega o nome do arquivo lido como latin1, e o acento sai trocado. Se os bytes formam um UTF-8 válido,
 * devolve o texto certo; um nome que já está certo passa sem mudança. Vale também para os nomes já gravados.
 */
export function fixFileName(name: string): string {
  if ([...name].some((c) => c.charCodeAt(0) > 0xff)) return name;
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('�') ? name : decoded;
}
