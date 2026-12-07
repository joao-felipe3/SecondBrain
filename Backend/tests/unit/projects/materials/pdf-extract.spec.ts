import {
  extractMaterialText,
  isPdf,
  MaterialExtractError,
} from '../../../../src/projects/services/materials/pdf-extract.util';

function tinyPdf(text: string): Buffer {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${`BT /F1 12 Tf 10 50 Td (${text}) Tj ET`.length} >>\nstream\nBT /F1 12 Tf 10 50 Td (${text}) Tj ET\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => (out += `${String(o).padStart(10, '0')} 00000 n \n`));
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

describe('extractMaterialText', () => {
  it('lê o texto de um PDF', async () => {
    const buf = tinyPdf('Busca em largura');
    expect(isPdf(buf)).toBe(true);
    const { pages } = await extractMaterialText(buf, 'aula.pdf');
    expect(pages.join(' ')).toContain('Busca em largura');
  });

  it('lê txt e md direto', async () => {
    expect((await extractMaterialText(Buffer.from('# Tópico'), 'a.md')).pages).toEqual(['# Tópico']);
  });

  it('recusa formato desconhecido', async () => {
    await expect(extractMaterialText(Buffer.from('MZ....'), 'a.exe')).rejects.toBeInstanceOf(
      MaterialExtractError,
    );
  });
});
