import { readFileSync } from 'fs';
import { join } from 'path';
import {
  extractMaterialText,
  isPdf,
  MaterialExtractError,
} from '../../../../src/projects/services/materials/pdf-extract.util';

// PDF real de 2 páginas (gerado uma vez, sem rede nem IA). Lido como Buffer, como o upload entrega.
const aula = readFileSync(join(__dirname, 'fixtures', 'aula.pdf'));

describe('extractMaterialText', () => {
  it('lê o texto de cada página de um PDF', async () => {
    expect(isPdf(aula)).toBe(true);
    const { pages } = await extractMaterialText(aula, 'aula.pdf');
    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain('Busca em largura');
    expect(pages[1]).toContain('Redes neurais');
  });

  it('limita quantas páginas lê quando a fonte é remota', async () => {
    const { pages } = await extractMaterialText(aula, 'guia.pdf', { maxPages: 1 });
    expect(pages).toHaveLength(1);
    expect(pages[0]).toContain('Busca em largura');
  });

  it('lê txt e md direto', async () => {
    expect((await extractMaterialText(Buffer.from('# Tópico'), 'a.md')).pages).toEqual(['# Tópico']);
  });

  it('recusa formato desconhecido', async () => {
    await expect(extractMaterialText(Buffer.from('MZ....'), 'a.exe')).rejects.toBeInstanceOf(
      MaterialExtractError,
    );
  });

  it('avisa quando o PDF está corrompido', async () => {
    await expect(extractMaterialText(Buffer.from('%PDF-1.4 lixo'), 'x.pdf')).rejects.toThrow(
      /Não foi possível ler/,
    );
  });
});
