import { Injectable, Logger } from '@nestjs/common';
import { AiBudgetService } from '../ai/services/core/ai-budget.service';
import { envFlag, envString, isTestEnv } from '../config/env';
import { type BardSongLine, buildBardSongPrompt, parseTimedLyrics } from './bard-song';

const DEFAULT_MODEL = 'lyria-3-clip-preview';
/** o Lyria leva de 10 a 40 s para um trecho; acima disso desiste (a crônica fica só em texto) */
const TIMEOUT_MS = 120_000;
const API = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface ComposedSong {
  audio: Buffer;
  mime: string;
  lines: BardSongLine[];
  model: string;
}

interface LyriaPart {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
}

/**
 * O canto do Bardo no Lyria (pago: US$ 0,04 por trecho de 30 s, sem cota grátis). Um pedido por chamada, sem nova
 * tentativa automática: os créditos do Gemini são finitos. Desligado em teste (`NODE_ENV=test`), com
 * `BARD_SONG_ENABLED=false` ou sem chave.
 */
@Injectable()
export class BardSongService {
  private readonly logger = new Logger('BardSong');

  constructor(private readonly spend: AiBudgetService) {}

  private apiKey(): string | undefined {
    return envString('GEMINI_API_KEY') ?? envString('GOOGLE_API_KEY');
  }

  enabled(): boolean {
    return !isTestEnv() && envFlag('BARD_SONG_ENABLED', true) && Boolean(this.apiKey());
  }

  /** Canta a letra. `null` quando não deu (o motivo vai para o log); a crônica segue sem som. */
  async compose(lyrics: string[]): Promise<ComposedSong | null> {
    const key = this.apiKey();
    if (!this.enabled() || !key) return null;
    const model = envString('BARD_SONG_MODEL') ?? DEFAULT_MODEL;
    const charge = await this.spend.reserve({ model }).catch((err: unknown) => {
      this.logger.warn(`Canto não pedido: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    });
    if (!charge) return null;
    let data: { candidates?: { content?: { parts?: LyriaPart[] }; finishReason?: string }[] };
    try {
      const res = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: buildBardSongPrompt(lyrics) }] }],
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        charge.release();
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        this.logger.warn(`Lyria respondeu ${res.status}: ${detail}`);
        return null;
      }
      await charge.settle({ model });
      data = (await res.json()) as typeof data;
    } catch (err) {
      // sem resposta não dá para saber se foi cobrado: na dúvida, conta
      await charge.settle({ model });
      this.logger.warn(`Lyria não respondeu: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }

    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    const audioPart = parts.find((p) => p.inlineData?.data);
    if (!audioPart?.inlineData?.data) {
      // pedido recusado pelo filtro vem com 200 e sem áudio
      this.logger.warn(`Lyria sem áudio (finishReason=${candidate?.finishReason ?? '?'})`);
      return null;
    }
    const text = parts
      .filter((p) => typeof p.text === 'string')
      .map((p) => p.text)
      .join('\n');
    return {
      audio: Buffer.from(audioPart.inlineData.data, 'base64'),
      mime: audioPart.inlineData.mimeType ?? 'audio/mpeg',
      lines: parseTimedLyrics(text),
      model,
    };
  }
}
