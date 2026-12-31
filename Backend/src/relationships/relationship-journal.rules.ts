import type { AgreementReviewOutcome, AgreementStatus } from './schemas/relationship-agreement.schema';
import type { ReflectionKind } from './schemas/relationship-reflection.schema';

/** Aceita apenas imagens raster seguras (PNG/JPEG/WebP), bloqueando SVG/HTML ativo. */
const SAFE_PHOTO_DATA_URL = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO_CHARS = 950_000;

export interface MomentView {
  id: string;
  personId: string;
  date: string;
  hasPhoto: boolean;
  title: string;
  text: string;
  photoDataUrl: string | null;
  photoCaption: string;
  createdAt: string;
}

export interface ReflectionView {
  id: string;
  personId: string;
  kind: ReflectionKind;
  date: string;
  /** Reflexão semanal (Item 29) */
  whatWasGood: string;
  whatSheMentioned: string;
  whatToSayToHer: string;
  reviewedGratitudeIds: string[];
  /** Meu lado (Item 30) */
  whatIFeel: string;
  whatINeed: string;
  whatIWantToTalk: string;
  /** Visão de fora pós-briga (Item 31 — 4 passos guiados só após esfriar) */
  cooledDown: boolean;
  facts: string;
  neutralObserverView: string;
  obstaclesNextTime: string;
  whatToAskHer: string;
  createdAt: string;
}

export interface AgreementView {
  id: string;
  personId: string;
  status: AgreementStatus;
  reviewDate: string | null;
  dueForReview: boolean;
  title: string;
  details: string;
  agreedDate: string;
  lastReviewedAt: string | null;
  lastReviewOutcome: AgreementReviewOutcome | null;
  reviewNote: string;
  createdAt: string;
}

export function sanitizePhotoDataUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_PHOTO_CHARS) return null;
  if (!SAFE_PHOTO_DATA_URL.test(trimmed)) return null;
  return trimmed;
}

export function isAgreementDueForReview(
  status: AgreementStatus,
  reviewDate: string | null,
  todayIso: string,
): boolean {
  if (status === 'retired' || !reviewDate) return false;
  return reviewDate <= todayIso;
}

export function mapOutcomeToAgreementStatus(outcome: AgreementReviewOutcome): AgreementStatus {
  if (outcome === 'works') return 'active';
  if (outcome === 'needs_change') return 'needs_change';
  return 'retired';
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Monta um álbum HTML autocontido e offline-ready com os momentos decifrados (Item 28).
 * Todo texto passa por `escapeHtml` e fotos são revalidadas como `data:image/(png|jpeg|webp)`.
 */
export function buildMomentsAlbumHtml(personName: string, moments: MomentView[]): string {
  const safeName = escapeHtml(personName);
  const cards = moments
    .map((m) => {
      const safeTitle = escapeHtml(m.title || 'Momento');
      const safeDate = escapeHtml(m.date);
      const safeText = escapeHtml(m.text).replace(/\n/g, '<br />');
      const safePhoto = sanitizePhotoDataUrl(m.photoDataUrl);
      const photoHtml = safePhoto
        ? `<figure><img src="${safePhoto}" alt="${escapeHtml(m.photoCaption || m.title || 'Foto do momento')}" />${
            m.photoCaption ? `<figcaption>${escapeHtml(m.photoCaption)}</figcaption>` : ''
          }</figure>`
        : '';
      return `<article class="moment"><header><h2>${safeTitle}</h2><time>${safeDate}</time></header>${photoHtml}<p>${safeText}</p></article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Álbum de Momentos — ${safeName}</title>
<style>
  body { font-family: Georgia, serif; background: #faf6f0; color: #2b2118; max-width: 760px; margin: 2rem auto; padding: 0 1rem; line-height: 1.6; }
  h1 { border-bottom: 2px solid #d9c7b2; padding-bottom: 0.5rem; }
  .moment { background: #fff; border: 1px solid #e6d9c7; border-radius: 12px; padding: 1.25rem; margin: 1.25rem 0; }
  .moment header { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
  .moment time { color: #7a6652; font-size: 0.9rem; }
  figure { margin: 1rem 0; }
  figure img { max-width: 100%; border-radius: 8px; display: block; }
  figcaption { font-size: 0.85rem; color: #6c5947; margin-top: 0.35rem; }
</style>
</head>
<body>
  <h1>Álbum de Momentos — ${safeName}</h1>
  ${cards || '<p>Nenhum momento registrado ainda.</p>'}
</body>
</html>`;
}
