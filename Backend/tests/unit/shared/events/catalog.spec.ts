import * as fs from 'fs';
import * as path from 'path';
import { ALL_DOMAIN_EVENTS, AUDIT_ONLY_EVENTS, DomainEvents, domainListeners } from '@src/shared/events';

const SRC = path.resolve(__dirname, '../../../../src');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') ? [full] : [];
  });
}

const files = sourceFiles(SRC);
const relative = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

// carregar as classes registra os ouvintes (o decorador roda na definição da classe)
for (const file of files.filter((f) => fs.readFileSync(f, 'utf8').includes('@OnDomainEvent('))) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require(file);
}

describe('catálogo de eventos de domínio (Fase 7, item 1)', () => {
  it('todo evento tem ao menos um ouvinte, ou está marcado como só auditoria', () => {
    const heard = new Set(domainListeners().map((entry) => entry.eventName));
    const orphans = ALL_DOMAIN_EVENTS.filter((name) => !AUDIT_ONLY_EVENTS.has(name) && !heard.has(name));
    expect(orphans).toEqual([]);
  });

  it('evento de só auditoria não tem ouvinte (se ganhar um, sai da lista)', () => {
    const heard = new Set(domainListeners().map((entry) => entry.eventName));
    expect([...AUDIT_ONLY_EVENTS].filter((name) => heard.has(name))).toEqual([]);
  });

  it('um nome só por evento: sem as formas antigas em camelCase', () => {
    expect(ALL_DOMAIN_EVENTS).not.toContain('task.statusMoved');
    expect(ALL_DOMAIN_EVENTS).not.toContain('task.progressUpdated');
    expect(new Set(ALL_DOMAIN_EVENTS).size).toBe(ALL_DOMAIN_EVENTS.length);
    for (const name of ALL_DOMAIN_EVENTS) expect(name).toMatch(/^[a-z]+\.[a-z_]+$/);
  });

  it('cada ouvinte tem um id único (é a chave do reprocessamento)', () => {
    const ids = domainListeners().map((entry) => entry.listenerId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('o hábito, a repetição e o ciclo são os únicos ouvintes que a resposta espera (async: false)', () => {
    // conferido pelo texto: o registro não guarda a opção
    const sync = files
      .filter((f) => fs.readFileSync(f, 'utf8').includes('{ async: false }'))
      .map(relative)
      .sort();
    expect(sync).toEqual([
      'projects/listeners/cycle-events.listener.ts',
      'tasks/listeners/recurring-habit.listener.ts',
      'tasks/listeners/repeat-task.listener.ts',
    ]);
  });

  it('ninguém fora de shared/events usa o EventEmitter2 ou o @OnEvent direto', () => {
    const offenders = files
      .filter((f) => !relative(f).startsWith('shared/events/'))
      .filter((f) => {
        // o `.emit` do combate é do socket.io (mensagem para a tela), não do barramento de domínio
        const socket = ['combat/combat.gateway.ts', 'combat/services/combat-realtime.bus.ts'];
        const pattern = socket.includes(relative(f))
          ? /EventEmitter2|@OnEvent\(/
          : /EventEmitter2|@OnEvent\(|\.emit(Async)?\(/;
        return pattern.test(fs.readFileSync(f, 'utf8'));
      })
      .map(relative);
    expect(offenders).toEqual([]);
  });

  it('os nomes do catálogo são os do inventário da linha de base', () => {
    expect(DomainEvents.TaskStatusMoved).toBe('task.status_moved');
    expect(DomainEvents.TaskProgressUpdated).toBe('task.progress_updated');
    expect(DomainEvents.TaskPostponed).toBe('task.postponed');
    expect(ALL_DOMAIN_EVENTS).toHaveLength(28);
  });
});
