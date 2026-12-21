/**
 * Barrel re-exports for all AI prompt builder functions.
 * All functions here are pure (no NestJS dependency injection).
 */

// Core Prompts
export * from './core/gemini.prompts';

// Tasks Prompts
export * from './tasks/dependency.prompts';
export * from './tasks/feedback.prompts';
export * from './tasks/risk.prompts';
export * from './tasks/rtm.prompts';
export * from './tasks/task-enrich.prompts';
export * from './tasks/task-draft.prompts';

// Projects Prompts
export * from './projects/planning.prompts';
export * from './projects/wbs.prompts';
export * from './projects/materials.prompts';
export * from './projects/agent-questions.prompts';
export * from './projects/chat.prompts';
export * from './projects/plan-review.prompts';
export * from './projects/research.prompts';
export * from './projects/rolling-wave.prompts';
export * from './projects/yearly-goals.prompts';
export * from './projects/audit.prompts';
export * from './projects/monotony.prompts';
export * from './projects/microtask-outline.prompts';
export * from './projects/microtask-detail.prompts';

// RPG Prompts
export * from './rpg/rpg-entity.prompts';
export * from './chronicles/bard-weekly.prompts';
export * from './chronicles/mentor-counsel.prompts';
export * from './monitoring/classify-signal.prompts';
export * from './monitoring/extract-rule.prompts';
export * from './cognitive/woop.prompts';
