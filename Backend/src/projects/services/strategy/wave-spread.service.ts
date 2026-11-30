import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectWave, ProjectWaveDocument, WaveSlice } from '../../schemas/project-wave.schema';
import { asText } from '../../../tasks/services/traceability/utils/rtm-scope.util';
import { describeWaveFromSlices } from './utils/wave-slicing.util';
import { SpreadSlice, SpreadSummary, spreadPackagesAcrossWaves } from './utils/wave-spread.util';

type SliceDoc = WaveSlice & { _id?: Types.ObjectId };

/** Aplica (ou só simula) a redistribuição de um item pelas próximas ondas. */
@Injectable()
export class WaveSpreadService {
  constructor(@InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWaveDocument>) {}

  async spread(projectId: string, packageIds: string[], apply: boolean): Promise<SpreadSummary> {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado');
    const waves = await this.waveModel
      .find({ projectId: new Types.ObjectId(projectId) })
      .sort({ waveNumber: 1 })
      .exec();

    const originals = new Map<string, SliceDoc>();
    const result = spreadPackagesAcrossWaves({
      packageIds,
      waves: waves.map((w) => ({
        waveNumber: w.waveNumber,
        status: w.status,
        slices: (w.slices as SliceDoc[]).map((s) => {
          const id = asText(s._id);
          originals.set(id, s);
          return {
            id,
            wbsNodeId: asText(s.wbsNodeId),
            wbsPath: s.wbsPath,
            packageName: s.packageName,
            sliceIndex: s.sliceIndex,
            sliceCount: s.sliceCount,
            goal: s.goal,
            hours: s.hours,
            status: s.status,
            taskIds: (s.taskIds || []).map((t) => asText(t)),
          };
        }),
      })),
    });

    if (!apply || !result.summary.changed) return result.summary;

    for (const planned of result.waves) {
      if (!result.affected.includes(planned.waveNumber)) continue;
      const doc = waves.find((w) => w.waveNumber === planned.waveNumber)!;
      const slices = planned.slices.map((s) => this.toDoc(s, originals));
      doc.slices = slices;
      doc.description = describeWaveFromSlices(planned.slices.map((s) => ({ ...s, branchKey: '' })));
      doc.markModified('slices');
      await doc.save();
    }
    return result.summary;
  }

  /** Mantém o subdocumento original (e o _id); pedaços novos ganham _id próprio. */
  private toDoc(slice: SpreadSlice, originals: Map<string, SliceDoc>): SliceDoc {
    const original = slice.id ? originals.get(slice.id) : undefined;
    return {
      _id: slice.id ? new Types.ObjectId(slice.id) : new Types.ObjectId(),
      wbsNodeId: slice.wbsNodeId,
      wbsPath: slice.wbsPath,
      packageName: slice.packageName,
      sliceIndex: slice.sliceIndex,
      sliceCount: slice.sliceCount,
      goal: slice.goal,
      hours: slice.hours,
      status: slice.status,
      taskIds: original?.taskIds ?? [],
    };
  }
}
