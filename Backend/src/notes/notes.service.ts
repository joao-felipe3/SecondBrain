import { createHash } from 'crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DomainEventBus, DomainEvents, NoteChangedEvent } from '../shared/events';
import { NOTE_LIMITS, Note, type NoteLink } from './note.schema';
import type { SaveNoteDto } from './notes.dto';

export interface NoteView {
  id: string;
  title: string;
  body: string;
  isPrivate: boolean;
  areaId: string | null;
  tags: string[];
  pinned: boolean;
  links: NoteLink[];
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SavedNote {
  note: NoteView;
  /** O que outro aparelho tinha escrito e esta gravação não conhecia: virou uma nota à parte. */
  other: NoteView | null;
}

const DUPLICATE_KEY = 11000;
const TRIES = 5;
const OTHER_VERSION = '(outra versão)';

@Injectable()
export class NotesService {
  constructor(
    @InjectModel(Note.name) private readonly model: Model<Note>,
    private readonly events: DomainEventBus,
  ) {}

  async list(userId: string): Promise<NoteView[]> {
    const found = await this.model
      .find({ userId: { $eq: userId }, deletedAt: null })
      .sort({ updatedAt: -1 })
      .lean<Note[]>();
    return found.map(toView);
  }

  /** As que podem sair do app (ADR-040). A particular nem é lida do banco. */
  async shareable(userId: string): Promise<NoteView[]> {
    const found = await this.model
      .find({ userId: { $eq: userId }, deletedAt: null, isPrivate: false })
      .sort({ updatedAt: -1 })
      .lean<Note[]>();
    return found.map(toView);
  }

  /** Destas, as que a IA pode ler. A apagada não entra: já não há como saber se era particular. */
  async shareableIds(userId: string, ids: string[]): Promise<Set<string>> {
    const found = await this.model
      .find(
        { _id: { $in: ids }, userId: { $eq: userId }, deletedAt: null, isPrivate: false },
        { _id: 1 },
      )
      .lean<Pick<Note, '_id'>[]>();
    return new Set(found.map(({ _id }) => _id));
  }

  /** Os destinos deste tipo que têm alguma nota apontando para eles. */
  async linkedIds(userId: string, kind: NoteLink['kind']): Promise<Set<string>> {
    const found = await this.model
      .find({ userId: { $eq: userId }, deletedAt: null, 'links.kind': kind }, { links: 1 })
      .lean<Pick<Note, 'links'>[]>();
    return new Set(
      found.flatMap(({ links }) => links.filter((link) => link.kind === kind).map(({ id }) => id)),
    );
  }

  async trash(userId: string): Promise<NoteView[]> {
    const found = await this.model
      .find({ userId: { $eq: userId }, deletedAt: { $ne: null } })
      .sort({ deletedAt: -1 })
      .lean<Note[]>();
    return found.map(toView);
  }

  /** Grava a nota como está na tela. Repetir o mesmo pedido, porque a resposta se perdeu, não muda nada. */
  async save(userId: string, id: string, dto: SaveNoteDto): Promise<SavedNote> {
    for (let i = 0; i < TRIES; i += 1) {
      const stored = await this.model.findOne({ _id: { $eq: id } }).lean<Note>();
      if (stored && stored.userId !== userId) throw new NotFoundException('Esta nota não existe mais.');
      const saved = stored ? await this.change(stored, dto) : await this.create(userId, id, dto);
      // `null`: outro pedido gravou no meio. Lê de novo e decide outra vez
      if (saved) return saved;
    }
    throw new ConflictException('A nota está sendo mudada em outro lugar. Tente de novo.');
  }

  /** O pensamento da Descarga que virou nota. O id é o dele: converter duas vezes dá a mesma nota. */
  async addFromDump(
    userId: string,
    dump: { id: string; text: string; projectId: string | null },
  ): Promise<string> {
    const now = new Date();
    const saved = await this.model
      .findOneAndUpdate(
        { _id: { $eq: dump.id } },
        {
          $setOnInsert: {
            ...blank(userId, now),
            body: dump.text.trim(),
            projectId: dump.projectId,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean<Note>();
    if (saved) this.notify(saved);
    return dump.id;
  }

  /** A área foi apagada: as notas dela ficam, sem área. */
  async clearArea(userId: string, areaId: string): Promise<void> {
    await this.model.updateMany(
      { userId: { $eq: userId }, areaId: { $eq: areaId } },
      { $set: { areaId: null } },
    );
  }

  private async create(userId: string, id: string, dto: SaveNoteDto): Promise<SavedNote | null> {
    const at = writtenAt(dto);
    try {
      const created = await this.model.create({
        _id: id,
        ...blank(userId, at),
        ...contentOf(dto),
        tags: cleanTags(dto.tags ?? []),
        pinned: dto.pinned ?? false,
        ...linked(cleanLinks(dto.links ?? [], id)),
        editor: dto.editor,
        deletedAt: dto.deleted ? new Date() : null,
      });
      const doc = created.toObject();
      this.notify(doc);
      return { note: toView(doc), other: null };
    } catch (error) {
      if ((error as { code?: number }).code === DUPLICATE_KEY) return null;
      throw error;
    }
  }

  private async change(stored: Note, dto: SaveNoteDto): Promise<SavedNote | null> {
    const links = linksOf(stored);
    const next = {
      ...contentOf(dto),
      tags: dto.tags ? cleanTags(dto.tags) : (stored.tags ?? []),
      pinned: dto.pinned ?? stored.pinned ?? false,
      ...linked(dto.links ? cleanLinks(dto.links, stored._id) : links),
    };
    const sameText = next.title === stored.title && next.body === stored.body;
    // a última gravação foi de outra aba, e quem escreveu agora ainda não a tinha visto
    const unseen = stored.editor !== dto.editor && stored.version !== dto.base;
    if (unseen && !sameText && dto.deleted) return { note: toView(stored), other: null };
    // marcar como particular não pode se perder numa mudança antiga que chega depois
    if (unseen) next.isPrivate ||= stored.isPrivate;

    const same =
      sameText &&
      next.isPrivate === stored.isPrivate &&
      next.areaId === stored.areaId &&
      next.pinned === Boolean(stored.pinned) &&
      next.tags.join('\n') === (stored.tags ?? []).join('\n') &&
      next.links.map(linkKey).join() === links.map(linkKey).join() &&
      Boolean(dto.deleted) === Boolean(stored.deletedAt);
    if (same) return { note: toView(stored), other: null };

    const other = unseen && !sameText ? await this.keepOther(stored, next.isPrivate) : null;
    const saved = await this.model
      .findOneAndUpdate(
        { _id: { $eq: stored._id }, version: stored.version },
        {
          $set: {
            ...next,
            editor: dto.editor,
            updatedAt: writtenAt(dto),
            deletedAt: dto.deleted ? (stored.deletedAt ?? new Date()) : null,
          },
          $inc: { version: 1 },
        },
        { returnDocument: 'after' },
      )
      .lean<Note>();
    if (!saved) return null;
    this.notify(saved);
    if (other) this.notify(other);
    return { note: toView(saved), other: other && toView(other) };
  }

  private notify(note: Pick<Note, 'userId' | '_id' | 'isPrivate' | 'deletedAt'>): void {
    const removed = note.isPrivate || Boolean(note.deletedAt);
    this.events.publish(DomainEvents.NoteChanged, new NoteChangedEvent(note.userId, note._id, removed));
  }

  /** O id vem da nota e da versão: tentar de novo não faz outra cópia. Se uma é particular, a outra também é. */
  private async keepOther(stored: Note, isPrivate: boolean): Promise<Note> {
    const { _id, title, ...rest } = stored;
    const id = createHash('sha256').update(`${_id}:${stored.version}`).digest('hex').slice(0, 32);
    const room = NOTE_LIMITS.title - OTHER_VERSION.length - 1;
    const named = title.endsWith(OTHER_VERSION)
      ? title
      : `${title.slice(0, room)} ${OTHER_VERSION}`.trim();
    return this.model
      .findOneAndUpdate(
        { _id: id },
        {
          $setOnInsert: {
            ...rest,
            isPrivate: stored.isPrivate || isPrivate,
            title: named,
            version: 1,
            editor: null,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean<Note>();
  }
}

/** Nota vazia, com as datas de quando foi escrita. */
export const blank = (userId: string, at: Date): Omit<Note, '_id'> => ({
  userId,
  title: '',
  body: '',
  isPrivate: false,
  areaId: null,
  links: [],
  projectId: null,
  tags: [],
  pinned: false,
  version: 1,
  editor: null,
  createdAt: at,
  updatedAt: at,
  deletedAt: null,
});

const contentOf = ({ title, body, isPrivate, areaId }: SaveNoteDto) => ({
  title,
  body,
  isPrivate,
  areaId: areaId || null,
});

/** Sem espaços sobrando, vazias ou repetidas ("Casa" e "casa" são a mesma). */
function cleanTags(tags: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const raw of tags) {
    const tag = raw.replace(/\s+/g, ' ').trim();
    const key = tag.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (key && !byKey.has(key)) byKey.set(key, tag);
  }
  return [...byKey.values()];
}

const linkKey = ({ kind, id }: NoteLink) => `${kind}:${id}`;

/** Sem repetidas nem a nota apontando para ela mesma. */
function cleanLinks(links: NoteLink[], noteId: string): NoteLink[] {
  const byKey = new Map(links.map(({ kind, id }) => [linkKey({ kind, id }), { kind, id }]));
  byKey.delete(linkKey({ kind: 'note', id: noteId }));
  return [...byKey.values()];
}

const linked = (links: NoteLink[]) => ({
  links,
  projectId: links.find(({ kind }) => kind === 'project')?.id ?? null,
});

/** As notas de antes das ligações, e as da Descarga, só têm o projeto. */
function linksOf({ links, projectId }: Note): NoteLink[] {
  if (links?.length) return links.map(({ kind, id }) => ({ kind, id }));
  return projectId ? [{ kind: 'project', id: projectId }] : [];
}

/** Um relógio adiantado no aparelho não põe a nota no futuro. */
const writtenAt = ({ at }: SaveNoteDto): Date => new Date(Math.min(Date.parse(at), Date.now()));

const toView = (note: Note): NoteView => ({
  id: note._id,
  title: note.title,
  body: note.body,
  isPrivate: note.isPrivate,
  areaId: note.areaId,
  tags: note.tags ?? [],
  pinned: note.pinned ?? false,
  links: linksOf(note),
  version: note.version,
  createdAt: note.createdAt.toISOString(),
  updatedAt: note.updatedAt.toISOString(),
  deletedAt: note.deletedAt?.toISOString() ?? null,
});
