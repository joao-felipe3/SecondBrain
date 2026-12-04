import { describe, expect, it } from 'vitest';
import { getProjectColors } from '~/composables/utils/useColor';

const projects = [
  { _id: 'p1', name: 'Aprender Chinês', color: '#aa2200' },
  { _id: 'p2', name: 'Inglês', color: '#0022aa' },
];

describe('getProjectColors', () => {
  it('acha o projeto pelo id e escurece a cor', () => {
    const c = getProjectColors('p1', projects);
    expect(c.light).toBe('#aa2200');
    expect(c.main).toBe('#820000'); // aa-40 = 82
    expect(c.dark).toBe('#5a0000'); // aa-80 = 5a, 22-80 < 0 = 00
  });

  it('acha pelo nome, que é o que o formulário grava em task.project', () => {
    expect(getProjectColors('Aprender Chinês', projects).light).toBe('#aa2200');
  });

  it('aceita o projeto como objeto', () => {
    expect(getProjectColors({ _id: 'p2' } as any, projects).light).toBe('#0022aa');
  });

  it('sem projeto ou sem cor válida, cai no cinza', () => {
    expect(getProjectColors('', projects).light).toBe('#888888');
    expect(getProjectColors('x', [{ _id: 'x', name: 'X' }]).light).toBe('#888888');
  });
});
