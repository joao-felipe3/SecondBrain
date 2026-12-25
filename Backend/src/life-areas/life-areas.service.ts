import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { NotesService } from '../notes/notes.service';
import { ProjectRepository } from '../projects/repositories/project.repository';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { LifeAreas } from './life-areas.schema';

/** Com o que a lista começa. A pessoa renomeia e apaga como quiser. */
export const FIRST_AREAS = ['Saúde', 'Casa', 'Carreira', 'Estudos', 'Pessoas'] as const;
/** Uma lista curta: com muitas, ela deixa de agrupar. */
export const MAX_AREAS = 12;

export interface LifeAreaView {
  id: string;
  name: string;
}

const sameName = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0;

@Injectable()
export class LifeAreasService {
  constructor(
    @InjectModel(LifeAreas.name) private readonly model: Model<LifeAreas>,
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly notes: NotesService,
  ) {}

  /** Na primeira vez, cria as cinco. Quem apagou todas fica sem nenhuma: elas não voltam sozinhas. */
  async list(userId: string): Promise<LifeAreaView[]> {
    const mine = { userId: { $eq: userId } };
    const found = await this.model.findOne(mine).lean<LifeAreas>();
    if (found) return this.toView(found);
    const items = FIRST_AREAS.map((name) => ({ _id: new Types.ObjectId(), name }));
    const saved = await this.model
      .findOneAndUpdate(mine, { $setOnInsert: { items } }, { upsert: true, returnDocument: 'after' })
      .lean<LifeAreas>();
    return this.toView(saved);
  }

  async add(userId: string, name: string): Promise<LifeAreaView[]> {
    const areas = await this.list(userId);
    if (areas.length >= MAX_AREAS) throw new BadRequestException(`São no máximo ${MAX_AREAS} áreas.`);
    this.refuseRepeated(areas, name);
    const saved = await this.model
      .findOneAndUpdate(
        // duas abas ao mesmo tempo não passam do limite
        { userId: { $eq: userId }, [`items.${MAX_AREAS - 1}`]: { $exists: false } },
        { $push: { items: { _id: new Types.ObjectId(), name } } },
        { returnDocument: 'after' },
      )
      .lean<LifeAreas>();
    if (!saved) throw new BadRequestException(`São no máximo ${MAX_AREAS} áreas.`);
    return this.toView(saved);
  }

  async rename(userId: string, id: string, name: string): Promise<LifeAreaView[]> {
    this.refuseRepeated(
      (await this.list(userId)).filter((area) => area.id !== id),
      name,
    );
    const saved = Types.ObjectId.isValid(id)
      ? await this.model
          .findOneAndUpdate(
            { userId: { $eq: userId }, 'items._id': new Types.ObjectId(id) },
            { $set: { 'items.$.name': name } },
            { returnDocument: 'after' },
          )
          .lean<LifeAreas>()
      : null;
    if (!saved) throw new NotFoundException('Esta área não existe mais.');
    return this.toView(saved);
  }

  /** Nada é apagado além do nome: os projetos, hábitos e notas da área ficam sem área. */
  async remove(userId: string, id: string): Promise<LifeAreaView[]> {
    const saved = Types.ObjectId.isValid(id)
      ? await this.model
          .findOneAndUpdate(
            { userId: { $eq: userId }, 'items._id': new Types.ObjectId(id) },
            { $pull: { items: { _id: new Types.ObjectId(id) } } },
            { returnDocument: 'after' },
          )
          .lean<LifeAreas>()
      : null;
    if (!saved) throw new NotFoundException('Esta área não existe mais.');
    const projects = (await this.projects.find()).filter((project) => project.areaId === id);
    for (const project of projects) await this.projects.update(project.id, { areaId: null });
    await this.tasks.updateMany({ areaId: id }, { areaId: null });
    await this.notes.clearArea(userId, id);
    return this.toView(saved);
  }

  private refuseRepeated(areas: LifeAreaView[], name: string): void {
    if (areas.some((area) => sameName(area.name, name))) {
      throw new BadRequestException(`Já existe uma área “${name}”.`);
    }
  }

  private toView(stored: LifeAreas): LifeAreaView[] {
    return stored.items.map(({ _id, name }) => ({ id: String(_id), name }));
  }
}
