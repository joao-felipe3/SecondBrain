import { isMature } from './academy-srs.rules';
import type { StudyTrackResponse } from './academy.service';

export type ProficiencyTier = 'novice' | 'apprentice' | 'practitioner' | 'master';

export interface ModuleProficiencyView {
  id: string;
  order: number;
  title: string;
  kind: 'warmup' | 'core' | 'practice';
  status: 'pending' | 'in_progress' | 'completed';
  proficiency: number;
  tier: ProficiencyTier;
  loggedMinutes: number;
  estimatedMinutes: number;
  flashcardsCount: number;
  matureCount: number;
  quizScore: number | null;
}

export interface TrackMasteryTotals {
  modulesCompleted: number;
  totalModules: number;
  studyMinutes: number;
  studyDays: number;
  flashcardsTotal: number;
  flashcardsMature: number;
  quizzesGraded: number;
  averageQuizScore: number | null;
}

export interface TrackMasterySummary {
  overallProficiency: number;
  tier: ProficiencyTier;
  tierLabel: string;
  totals: TrackMasteryTotals;
  modules: ModuleProficiencyView[];
}

export interface ProficiencyAssessment {
  overallScore: number;
  levelLabel: string;
  strengths: string[];
  gaps: string[];
  nextStep: string;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface MasteryFlashcardInput {
  moduleId: string | null;
  front: string;
  back: string;
  source: string;
  srs: { intervalDays: number; repetitions: number; easeFactor: number };
}

export interface MasteryQuizInput {
  moduleId: string;
  moduleTitle: string;
  status: 'open' | 'graded';
  scorePercent: number | null;
  questionsCount: number;
  gradedAt: Date | null;
}

export interface MasterySessionInput {
  moduleId: string;
  moduleTitle: string;
  durationMinutes: number;
  pomodorosCompleted: number;
  rpe: number | null;
  stuckSignal: boolean;
  copingUsed: string;
  endedAt: Date;
}

export interface MasteryChatInput {
  role: 'user' | 'tutor';
  content: string;
  links: Array<{ title: string; url: string }>;
  createdAt?: Date;
}

export const TIER_LABELS: Record<ProficiencyTier, string> = {
  novice: 'Iniciante',
  apprentice: 'Aprendiz',
  practitioner: 'Praticante',
  master: 'Domínio',
};

export function tierForProficiency(score: number): ProficiencyTier {
  if (score >= 75) return 'master';
  if (score >= 50) return 'practitioner';
  if (score >= 25) return 'apprentice';
  return 'novice';
}

function moduleScore(input: {
  status: 'pending' | 'in_progress' | 'completed';
  loggedMinutes: number;
  estimatedMinutes: number;
  flashcardsCount: number;
  reviewedCount: number;
  matureCount: number;
  quizScore: number | null;
}): number {
  const statusPts = input.status === 'completed' ? 45 : input.status === 'in_progress' ? 18 : 0;

  let srsPts = 0;
  if (input.flashcardsCount > 0) {
    const matureRatio = input.matureCount / input.flashcardsCount;
    const reviewedRatio = input.reviewedCount / input.flashcardsCount;
    srsPts = Math.round(matureRatio * 18 + reviewedRatio * 7);
  } else if (input.status === 'completed') {
    srsPts = 10;
  }

  const quizPts =
    input.quizScore !== null
      ? Math.round((Math.max(0, Math.min(100, input.quizScore)) / 100) * 20)
      : input.status === 'completed'
        ? 10
        : 0;

  const est = Math.max(15, input.estimatedMinutes || 45);
  const focusRatio = Math.min(1, input.loggedMinutes / est);
  const focusPts = Math.round(focusRatio * 10);

  return Math.max(0, Math.min(100, statusPts + srsPts + quizPts + focusPts));
}

export function computeTrackMastery(input: {
  track: StudyTrackResponse;
  flashcards: readonly MasteryFlashcardInput[];
  quizzes: readonly MasteryQuizInput[];
  sessions: readonly MasterySessionInput[];
}): TrackMasterySummary {
  const studyDays = new Set<string>();
  let totalMinutes = 0;
  const minutesByMod = new Map<string, number>();

  for (const sess of input.sessions) {
    totalMinutes += sess.durationMinutes;
    minutesByMod.set(sess.moduleId, (minutesByMod.get(sess.moduleId) ?? 0) + sess.durationMinutes);
    const day = new Date(sess.endedAt).toISOString().slice(0, 10);
    studyDays.add(day);
  }

  let matureTotal = 0;
  const cardsByMod = new Map<string, { total: number; reviewed: number; mature: number }>();
  for (const card of input.flashcards) {
    const mature = isMature(card.srs);
    if (mature) matureTotal++;
    if (!card.moduleId) continue;
    const entry = cardsByMod.get(card.moduleId) ?? { total: 0, reviewed: 0, mature: 0 };
    entry.total++;
    if (card.srs.repetitions > 0) entry.reviewed++;
    if (mature) entry.mature++;
    cardsByMod.set(card.moduleId, entry);
  }

  const gradedScores: number[] = [];
  const quizScoresByMod = new Map<string, number[]>();
  for (const quiz of input.quizzes) {
    if (quiz.status !== 'graded' || typeof quiz.scorePercent !== 'number') continue;
    gradedScores.push(quiz.scorePercent);
    const list = quizScoresByMod.get(quiz.moduleId) ?? [];
    list.push(quiz.scorePercent);
    quizScoresByMod.set(quiz.moduleId, list);
  }

  const modules: ModuleProficiencyView[] = input.track.modules.map((mod) => {
    const loggedMinutes = minutesByMod.get(mod.id) ?? 0;
    const cardStats = cardsByMod.get(mod.id) ?? { total: 0, reviewed: 0, mature: 0 };
    const modQuizList = quizScoresByMod.get(mod.id) ?? [];
    const quizScore = modQuizList.length
      ? Math.round(modQuizList.reduce((a, b) => a + b, 0) / modQuizList.length)
      : null;

    const proficiency = moduleScore({
      status: mod.status,
      loggedMinutes,
      estimatedMinutes: mod.estimatedMinutes,
      flashcardsCount: cardStats.total,
      reviewedCount: cardStats.reviewed,
      matureCount: cardStats.mature,
      quizScore,
    });

    return {
      id: mod.id,
      order: mod.order,
      title: mod.title,
      kind: mod.kind,
      status: mod.status,
      proficiency,
      tier: tierForProficiency(proficiency),
      loggedMinutes,
      estimatedMinutes: mod.estimatedMinutes,
      flashcardsCount: cardStats.total,
      matureCount: cardStats.mature,
      quizScore,
    };
  });

  const overallProficiency = modules.length
    ? Math.round(modules.reduce((sum, m) => sum + m.proficiency, 0) / modules.length)
    : 0;
  const tier = tierForProficiency(overallProficiency);
  const averageQuizScore = gradedScores.length
    ? Math.round(gradedScores.reduce((a, b) => a + b, 0) / gradedScores.length)
    : null;

  return {
    overallProficiency,
    tier,
    tierLabel: TIER_LABELS[tier],
    totals: {
      modulesCompleted: modules.filter((m) => m.status === 'completed').length,
      totalModules: modules.length,
      studyMinutes: totalMinutes,
      studyDays: studyDays.size,
      flashcardsTotal: input.flashcards.length,
      flashcardsMature: matureTotal,
      quizzesGraded: gradedScores.length,
      averageQuizScore,
    },
    modules,
  };
}

export function buildFallbackProficiencyAssessment(
  track: StudyTrackResponse,
  mastery: TrackMasterySummary,
  reason: string,
): ProficiencyAssessment {
  const strengths: string[] = [];
  const gaps: string[] = [];

  if (mastery.totals.modulesCompleted > 0) {
    strengths.push(
      `${mastery.totals.modulesCompleted} de ${mastery.totals.totalModules} módulo(s) concluído(s).`,
    );
  }
  if (mastery.totals.flashcardsMature > 0) {
    strengths.push(`${mastery.totals.flashcardsMature} flashcard(s) consolidado(s) no SRS SM-2.`);
  }
  if (mastery.totals.averageQuizScore !== null && mastery.totals.averageQuizScore >= 70) {
    strengths.push(`Média sólida de ${mastery.totals.averageQuizScore}% nos quizzes corrigidos.`);
  }
  if (!strengths.length) {
    strengths.push(`Trilha "${track.title}" estruturada com plano pronto para as primeiras sessões.`);
  }

  const weakest = [...mastery.modules]
    .filter((m) => m.status !== 'completed')
    .sort((a, b) => a.proficiency - b.proficiency)[0];
  if (weakest) {
    gaps.push(`Módulo "${weakest.title}" ainda em ${weakest.proficiency}% de proficiência.`);
  }
  if (mastery.totals.quizzesGraded === 0) {
    gaps.push('Nenhum quiz corrigido ainda para validar evocação ativa.');
  }
  if (mastery.totals.flashcardsTotal === 0) {
    gaps.push('Sem flashcards criados para retenção de longo prazo.');
  }
  if (!gaps.length) {
    gaps.push('Manter revisões periódicas de flashcards para preservar retenção.');
  }

  const nextStep = weakest
    ? `Abra "${weakest.title}" no Modo de Estudo Minimalista por 25 min e finalize com um mini-quiz.`
    : 'Faça uma revisão de flashcards pendentes ou um quiz final para consolidar o domínio.';

  return {
    overallScore: mastery.overallProficiency,
    levelLabel: mastery.tierLabel,
    strengths: strengths.slice(0, 3),
    gaps: gaps.slice(0, 3),
    nextStep,
    usedAi: false,
    fallbackReason: reason,
  };
}

export function slugifyFilename(title: string): string {
  const clean = String(title ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return clean || 'trilha-academia';
}

function renderModuleSection(mod: StudyTrackResponse['modules'][number], idx: number): string {
  const lines: string[] = [
    `### ${idx + 1}. ${mod.title} (\`${mod.kind}\` · \`${mod.status}\` · ${mod.estimatedMinutes} min)`,
  ];
  if (mod.summary) lines.push('', mod.summary);
  if (mod.objectives.length) {
    lines.push('', '**Objetivos:**', ...mod.objectives.map((obj) => `- ${obj}`));
  }
  if (mod.quickNotes?.trim()) {
    lines.push('', '**Notas rápidas:**', '', mod.quickNotes.trim());
  }
  if (mod.resources.length) {
    lines.push(
      '',
      '**Materiais curados:**',
      ...mod.resources.map((res) => `- [${res.title}](${res.url}) (\`${res.kind}\`)`),
    );
  }
  if (mod.summaries.length) {
    lines.push('', '**Resumos e analogias:**');
    for (const sum of mod.summaries) {
      lines.push('', `#### Nível \`${sum.depth}\` (${sum.source})`, '', sum.summary);
      if (sum.analogy) lines.push('', `> **Analogia:** ${sum.analogy}`);
      if (sum.keyPoints.length) {
        lines.push('', ...sum.keyPoints.map((kp) => `- ${kp}`));
      }
      if (sum.checkQuestion) lines.push('', `*Active Recall:* ${sum.checkQuestion}`);
    }
  }
  return lines.join('\n');
}

export function renderTrackMarkdown(input: {
  track: StudyTrackResponse;
  mastery: TrackMasterySummary;
  flashcards: readonly MasteryFlashcardInput[];
  quizzes: readonly MasteryQuizInput[];
  sessions: readonly MasterySessionInput[];
  messages: readonly MasteryChatInput[];
  exportedAt?: Date;
}): string {
  const { track, mastery } = input;
  const stamp = (input.exportedAt ?? new Date()).toISOString().slice(0, 10);
  const parts: string[] = [
    `# ${track.title}`,
    '',
    `- **Tema:** ${track.topic}`,
    track.goal ? `- **Objetivo:** ${track.goal}` : '',
    `- **Tutor:** ${track.tutor.name} (${track.tutor.tone} · ${track.tutor.complexity})`,
    `- **Ritmo semanal:** ${track.weeklyHours}h/sem`,
    `- **Proficiência atual:** ${mastery.overallProficiency}% (${mastery.tierLabel})`,
    `- **Módulos concluídos:** ${mastery.totals.modulesCompleted}/${mastery.totals.totalModules} · **Tempo focado:** ${mastery.totals.studyMinutes} min`,
    `- **Exportado em:** ${stamp}`,
  ].filter(Boolean);

  if (track.prerequisites.length) {
    parts.push(
      '',
      '## Pré-requisitos',
      '',
      ...track.prerequisites.map(
        (pre) =>
          `- [${pre.status === 'known' ? 'x' : ' '}] **${pre.topic}** (\`${pre.status}\`) — ${pre.reason}`,
      ),
    );
  }

  parts.push('', '## Roadmap e Materiais');
  if (!track.modules.length) {
    parts.push('', '_Nenhum módulo cadastrado._');
  } else {
    track.modules.forEach((mod, idx) => parts.push('', renderModuleSection(mod, idx)));
  }

  if (track.deepResearch?.status === 'completed' && track.deepResearch.report) {
    parts.push('', '## Dossiê de Pesquisa Profunda', '', track.deepResearch.report);
    if (track.deepResearch.sources.length) {
      parts.push(
        '',
        '### Fontes citadas',
        ...track.deepResearch.sources.map((s) => `- [${s.title}](${s.url}) (${s.mentions}x)`),
      );
    }
  }

  if (input.flashcards.length) {
    parts.push(
      '',
      `## Flashcards (${input.flashcards.length})`,
      '',
      ...input.flashcards.map(
        (c, i) =>
          `${i + 1}. **P:** ${c.front}\n   **R:** ${c.back}\n   _(origem: ${c.source} · reps: ${c.srs.repetitions} · intervalo: ${c.srs.intervalDays}d)_`,
      ),
    );
  }

  if (input.quizzes.length) {
    parts.push(
      '',
      `## Quizzes (${input.quizzes.length})`,
      '',
      ...input.quizzes.map(
        (q) =>
          `- **${q.moduleTitle}** — ${q.questionsCount} questões · status \`${q.status}\`` +
          (q.scorePercent !== null ? ` · nota **${q.scorePercent}%**` : ''),
      ),
    );
  }

  if (input.sessions.length) {
    parts.push(
      '',
      `## Sessões de Estudo (${input.sessions.length})`,
      '',
      ...input.sessions.map(
        (s) =>
          `- ${new Date(s.endedAt).toISOString().slice(0, 10)} · **${s.moduleTitle}** — ${s.durationMinutes} min` +
          (s.rpe ? ` · RPE ${s.rpe}/10` : '') +
          (s.copingUsed !== 'none' ? ` · coping: \`${s.copingUsed}\`` : ''),
      ),
    );
  }

  if (input.messages.length) {
    parts.push('', `## Logs de Tutoria (${input.messages.length} mensagens)`);
    for (const msg of input.messages) {
      const author = msg.role === 'user' ? 'Estudante' : track.tutor.name;
      parts.push('', `### ${author}`, '', msg.content);
      if (msg.links.length) {
        parts.push('', ...msg.links.map((l) => `- [${l.title}](${l.url})`));
      }
    }
  }

  return `${parts.join('\n')}\n`;
}
