import { fixFileName } from '../../../../src/projects/services/materials/file-name.util';

describe('fixFileName', () => {
  it('desfaz o acento lido como latin1 e não mexe no que já está certo', () => {
    const broken = Buffer.from('Vídeochamada çã.pdf', 'utf8').toString('latin1');
    expect(fixFileName(broken)).toBe('Vídeochamada çã.pdf');
    expect(fixFileName('Vídeochamada çã.pdf')).toBe('Vídeochamada çã.pdf');
    expect(fixFileName('aula 中文.pdf')).toBe('aula 中文.pdf');
    expect(fixFileName('aula.pdf')).toBe('aula.pdf');
  });
});
