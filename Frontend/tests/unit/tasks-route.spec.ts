import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { roomOf } from '~/composables/ui/useRoomNav';

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('rota do Mural de Contratos', () => {
  it('há uma página só, em /tasks, e o endereço antigo /task é apelido dela', () => {
    expect(existsSync(join(root, 'pages/tasks/index.vue'))).toBe(true);
    // `pages/Task` era uma cópia idêntica; em disco insensível a maiúsculas ela colidiria com `tasks`
    expect(existsSync(join(root, 'pages/Task/index.vue'))).toBe(false);
    expect(read('pages/tasks/index.vue')).toMatch(/alias:\s*\['\/task'\]/);
  });

  it('o apelido e a barra de salas reconhecem o endereço antigo como o mural', () => {
    for (const path of ['/tasks', '/task', '/Task', '/TASK/'])
      expect(roomOf(path)!.id, path).toBe('tasks');
  });

  it('as regras de rota do Nitro não têm mais entradas para /task', () => {
    expect(read('nuxt.config.ts')).not.toMatch(/'\/task(\/\*\*)?':/);
  });
});
