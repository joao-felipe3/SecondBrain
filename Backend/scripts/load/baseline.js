/* eslint-disable no-console */
/**
 * Linha de base de desempenho das leituras pesadas (Fase 7, Onda 0).
 *
 * Só faz GET. Roda contra um backend que já esteja de pé:
 *   node scripts/load/baseline.js                # http://localhost:3000, 2 conexões, 4 s por rota
 *   LOAD_BASE=http://localhost:3001 LOAD_CONNECTIONS=5 LOAD_SECONDS=10 node scripts/load/baseline.js
 *
 * Carga leve de propósito: o banco pode ser o Atlas de uso real. Imprime uma tabela em Markdown para colar em
 * `Project/PHASE7_BASELINE.md`.
 */
const autocannon = require('autocannon');

const BASE = (process.env.LOAD_BASE || 'http://localhost:3000').replace(/\/$/, '');
const CONNECTIONS = Number(process.env.LOAD_CONNECTIONS || 2);
const SECONDS = Number(process.env.LOAD_SECONDS || 4);
const USER = process.env.LOAD_USER || 'default-user';

function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** O projeto com mais tarefas dá a medida mais pesada. `LOAD_PROJECT` fixa um, para comparar execuções. */
async function pickProjectId() {
  const res = await fetch(`${BASE}/tasks`);
  if (!res.ok) throw new Error(`GET /tasks respondeu ${res.status}`);
  const tasks = await res.json();
  const count = new Map();
  for (const t of Array.isArray(tasks) ? tasks : []) {
    const p = typeof t.project === 'object' && t.project ? t.project._id : t.project;
    if (p) count.set(String(p), (count.get(String(p)) || 0) + 1);
  }
  const fixed = process.env.LOAD_PROJECT;
  if (fixed) return { id: fixed, tasks: count.get(fixed) || 0 };
  const top = [...count].sort((a, b) => b[1] - a[1])[0];
  if (!top) throw new Error('Nenhuma tarefa ligada a projeto para medir');
  return { id: top[0], tasks: top[1] };
}

function run(title, url) {
  return new Promise((resolve, reject) => {
    autocannon({ url, connections: CONNECTIONS, duration: SECONDS }, (err, r) => {
      if (err) return reject(err);
      resolve({
        title,
        p50: r.latency.p50,
        p97_5: r.latency.p97_5,
        p99: r.latency.p99,
        rps: r.requests.average,
        non2xx: r.non2xx,
        errors: r.errors,
        kb: Math.round(r.throughput.average / Math.max(r.requests.average, 1) / 1024),
      });
    });
  });
}

async function main() {
  const { id, tasks } = await pickProjectId();
  const today = localDate();
  const routes = [
    ['GET /tasks (mural)', '/tasks'],
    ['GET /projects', '/projects'],
    ['Gantt', `/projects/${id}/gantt-data`],
    ['PERT (diagrama)', `/projects/${id}/pert-diagram-data`],
    ['Caminho crítico', `/tasks/projects/${id}/critical-path`],
    ['Ficha do personagem', `/character/${USER}`],
    ['Plano do dia', `/day-plan?date=${today}&userId=${USER}`],
    ['Revisão semanal', `/weekly-review?date=${today}&userId=${USER}`],
    ['Painel de hábitos', '/habits/dashboard'],
  ];

  console.log(
    `Base ${BASE} | projeto ${id} (${tasks} tarefas) | ${CONNECTIONS} conexões, ${SECONDS}s por rota\n`,
  );
  console.log('| Rota | p50 (ms) | p97,5 (ms) | p99 (ms) | req/s | KB/resp | não-2xx | erros |');
  console.log('| ---- | -------: | ---------: | -------: | ----: | ------: | ------: | ----: |');
  for (const [title, path] of routes) {
    const r = await run(title, BASE + path);
    console.log(
      `| ${r.title} | ${r.p50} | ${r.p97_5} | ${r.p99} | ${r.rps.toFixed(1)} | ${r.kb} | ${r.non2xx} | ${r.errors} |`,
    );
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
