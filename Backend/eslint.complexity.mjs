// @ts-check
// Complexidade ciclomática por função (job "Complexity" do GitHub). Fica fora do `eslint.config.mjs` para rodar em
// segundos, sem tipos.
import tseslint from 'typescript-eslint';

/** Teto de qualquer função. */
const MAX_COMPLEXITY = 30;

/** O que já passava do teto em 24/12/2026, cada arquivo com o seu número: só pode descer, e nenhum outro entra. */
const KNOWN = {
  'src/tasks/services/dependencies/dependency-inference-orchestrator.service.ts': 134,
  'src/settings/settings.service.ts': 69,
  'src/adventure/rules/campaign.util.ts': 44,
  'src/tasks/tasks.controller.ts': 44,
  'src/projects/services/review/method-research.service.ts': 42,
  'src/projects/services/planning/day-plan.util.ts': 41,
  'src/monitoring/services/guardian-signals.service.ts': 40,
  'src/projects/services/wbs/core/audit.service.ts': 40,
  'src/pomodoro/pomodoro.service.ts': 37,
  'src/projects/services/review/plan-review.util.ts': 37,
  'src/combat/services/threat-scanner.service.ts': 36,
  'src/monitoring/services/monitoring-signals.service.ts': 36,
  'src/projects/services/wbs/core/monotony.service.ts': 36,
  'src/tasks/repositories/mongoose-task.repository.ts': 36,
  'src/tasks/services/cognitive/estimation-bias.service.ts': 36,
  'src/cognitive/services/woop.service.ts': 35,
  'src/projects/services/wbs/core/wbs-draft.service.ts': 34,
  'src/ai/services/core/gemini-executor.service.ts': 33,
  'src/gamification/rules/active-modifiers.ts': 33,
  'src/projects/services/planning/narrative-progress.util.ts': 32,
  'src/traceability/services/utils/journey-balance.util.ts': 31,
};

export default tseslint.config(
  {
    files: ['src/**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: { complexity: ['error', MAX_COMPLEXITY] },
  },
  ...Object.entries(KNOWN).map(([file, max]) => ({
    files: [file],
    rules: { complexity: ['error', max] },
  })),
);
