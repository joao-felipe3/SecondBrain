import {
  buildBardSongPrompt,
  evenLines,
  localBardLyrics,
  parseTimedLyrics,
  usableLyrics,
} from '../../../src/chronicles/bard-song';
import { BardSongService } from '../../../src/chronicles/bard-song.service';
import { ChroniclesService, MAX_SONG_ATTEMPTS } from '../../../src/chronicles/chronicles.service';
import { freeSpend } from '../../support/free-spend';

const LYRICS = [
  'Na guilda acesa a chama não se apagou,',
  'nove dias de estrada e o herói não parou.',
  'Canta, alaúde, a semana que venceu:',
  'uma batalha vencida e um reino que cresceu!',
];

describe('Canto do Bardo: letra e pedido ao Lyria', () => {
  it('pede voz masculina com todas as letras e canta exatamente a letra dada', () => {
    const prompt = buildBardSongPrompt(LYRICS);
    expect(prompt.startsWith('Male vocals.')).toBe(true);
    expect(prompt).toContain('ONE MAN');
    expect(prompt).toContain('No female voice');
    expect(prompt).toContain('A minor');
    for (const line of LYRICS) expect(prompt).toContain(line);
    expect(prompt.indexOf('[Verse]')).toBeLessThan(prompt.indexOf('[Chorus]'));
  });

  it('lê os tempos de cada verso que o Lyria devolve', () => {
    const text =
      '[Verse]\n[2.4:7.2] Na guilda acesa,\n[7.2:12.0] sete dias.\nsem tempo\n[9:3] invertido';
    expect(parseTimedLyrics(text)).toEqual([
      { start: 2.4, end: 7.2, text: 'Na guilda acesa,' },
      { start: 7.2, end: 12, text: 'sete dias.' },
    ]);
  });

  it('aceita só a letra da IA com 4 versos curtos; a local rima com a semana', () => {
    expect(usableLyrics(LYRICS)).toEqual(LYRICS);
    expect(usableLyrics(LYRICS.slice(0, 3))).toBeNull();
    expect(usableLyrics([...LYRICS.slice(0, 3), 'x'.repeat(61)])).toBeNull();
    expect(usableLyrics('quatro versos')).toBeNull();

    expect(localBardLyrics(9, 1)).toEqual(LYRICS);
    expect(localBardLyrics(0, 0)[1]).toBe('um passo de cada vez e o herói recomeçou.');
    expect(localBardLyrics(3, 4)[3]).toBe('quatro batalhas vencidas e um reino que cresceu!');
    expect(localBardLyrics(42, 2)[1]).toBe('quarenta e dois dias de estrada e o herói não parou.');
    expect(localBardLyrics(150, 2)[3]).toBe('duas batalhas vencidas e um reino que cresceu!');
    expect(localBardLyrics(150, 0)[1]).toBe('150 dias de estrada e o herói não parou.');
  });

  it('sem os tempos, espalha os versos pelo trecho', () => {
    const lines = evenLines(LYRICS);
    expect(lines[0]).toEqual({ start: 2, end: 8.3, text: LYRICS[0] });
    expect(lines[3].end).toBe(27);
  });
});

describe('BardSongService', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('fica desligado em teste: nenhum pedido pago sai daqui', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new BardSongService(freeSpend());
    expect(service.enabled()).toBe(false);
    await expect(service.compose(LYRICS)).resolves.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fora do teste: um pedido, o áudio e os tempos; erro do Lyria vira null sem nova tentativa', async () => {
    process.env.NODE_ENV = 'development';
    process.env.GEMINI_API_KEY = 'chave-de-teste';
    delete process.env.BARD_SONG_ENABLED;
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: '[2.4:7.2] Na guilda acesa a chama não se apagou,' },
                  {
                    inlineData: { mimeType: 'audio/mpeg', data: Buffer.from('mp3').toString('base64') },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const service = new BardSongService(freeSpend());
    const song = await service.compose(LYRICS);
    expect(song?.audio.toString()).toBe('mp3');
    expect(song?.mime).toBe('audio/mpeg');
    expect(song?.model).toBe('lyria-3-clip-preview');
    expect(song?.lines).toEqual([{ start: 2.4, end: 7.2, text: LYRICS[0] }]);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toEqual(expect.stringContaining('lyria-3-clip-preview:generateContent'));
    expect(url).not.toEqual(expect.stringContaining('chave-de-teste')); // a chave vai no cabeçalho (logs)

    fetchSpy.mockResolvedValueOnce(new Response('{"error":"sem créditos"}', { status: 402 }));
    await expect(service.compose(LYRICS)).resolves.toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect((init as RequestInit).headers).toMatchObject({ 'x-goog-api-key': 'chave-de-teste' });

    process.env.BARD_SONG_ENABLED = 'false';
    await expect(service.compose(LYRICS)).resolves.toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});

describe('ChroniclesService: canta a crônica da semana', () => {
  function build(options: { composed?: boolean; claim?: boolean; meta?: Record<string, unknown> }) {
    const entry = {
      _id: 'e1',
      userId: 'u1',
      kind: 'bard-weekly',
      metadata: { currentStreakDays: 9, victoriesCount: 1, ...options.meta },
    };
    const entryModel = {
      findOne: jest.fn(() => ({ lean: () => ({ exec: async () => entry }) })),
      findOneAndUpdate: jest.fn(() => ({ exec: async () => (options.claim === false ? null : entry) })),
      updateOne: jest.fn(() => ({ exec: async () => ({}) })),
      findById: jest.fn(() => ({ lean: () => ({ exec: async () => ({ ...entry, reread: true }) }) })),
    };
    const songModel = { updateOne: jest.fn(() => ({ exec: async () => ({}) })) };
    const songs = {
      enabled: () => true,
      compose: jest.fn(async () =>
        options.composed === false
          ? null
          : { audio: Buffer.from('mp3'), mime: 'audio/mpeg', lines: [], model: 'lyria-3-clip-preview' },
      ),
    };
    const service = new ChroniclesService(
      entryModel as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      songs as never,
      songModel as never,
    );
    return { service, entryModel, songModel, songs };
  }

  it('crônica da semana sem canto: reserva a tentativa, canta e guarda o MP3 e os versos', async () => {
    const { service, entryModel, songModel, songs } = build({});
    const result = await service.generateBardWeekly('u1');

    expect(songs.compose).toHaveBeenCalledWith(LYRICS);
    const [claimFilter, claimUpdate] = entryModel.findOneAndUpdate.mock.calls[0] as unknown as [
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    expect(claimFilter).toMatchObject({ _id: 'e1', 'metadata.song': { $exists: false } });
    expect(JSON.stringify(claimFilter)).toContain(`"$lt":${MAX_SONG_ATTEMPTS}`);
    expect(claimUpdate).toMatchObject({ $inc: { 'metadata.songAttempts': 1 } });
    expect(songModel.updateOne).toHaveBeenCalledWith(
      { entryId: 'e1' },
      {
        $set: expect.objectContaining({
          userId: 'u1',
          mime: 'audio/mpeg',
          aiModel: 'lyria-3-clip-preview',
        }),
      },
      { upsert: true },
    );
    const songSet = (
      entryModel.updateOne.mock.calls[0] as unknown as [unknown, { $set: Record<string, any> }]
    )[1];
    expect(songSet.$set['metadata.song'].lines).toHaveLength(4); // sem tempos do Lyria: espalhados
    expect(result).toMatchObject({ reread: true });
  });

  it('não pede de novo quando já tem canto, nem passou do limite de tentativas', async () => {
    const sung = build({ meta: { song: { lines: [] } } });
    await sung.service.generateBardWeekly('u1');
    expect(sung.songs.compose).not.toHaveBeenCalled();

    const exhausted = build({ claim: false });
    await exhausted.service.generateBardWeekly('u1');
    expect(exhausted.songs.compose).not.toHaveBeenCalled();
  });

  it('o Lyria falhou: a crônica volta sem canto e nada é gravado', async () => {
    const { service, songModel, entryModel } = build({ composed: false });
    await service.generateBardWeekly('u1');
    expect(songModel.updateOne).not.toHaveBeenCalled();
    expect(entryModel.updateOne).not.toHaveBeenCalled();
  });
});
