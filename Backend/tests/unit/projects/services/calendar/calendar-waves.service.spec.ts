import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  CalendarWavesService,
  MAX_CALENDAR_RANGE_DAYS,
} from '@src/projects/services/calendar/calendar-waves.service';
import { CalendarController } from '@src/projects/controllers/calendar.controller';
import { InMemoryProjectRepository } from '../../../helpers/repositories';

const query = (rows: unknown[]) => ({
  sort: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(rows),
});

describe('CalendarWavesService', () => {
  const projectA = new Types.ObjectId();
  const projectB = new Types.ObjectId();
  let waveModel: { find: jest.Mock };
  let projects: InMemoryProjectRepository;
  let service: CalendarWavesService;

  const wave = (projectId: Types.ObjectId, waveNumber: number, start: string, end: string) => ({
    projectId,
    waveNumber,
    startDate: new Date(start),
    endDate: new Date(end),
    status: 'planned',
  });

  beforeEach(() => {
    waveModel = { find: jest.fn() };
    projects = new InMemoryProjectRepository();
    jest.spyOn(projects, 'find');
    service = new CalendarWavesService(waveModel as never, projects);
  });

  it('busca as ondas que cruzam o período e junta nome e cor do projeto', async () => {
    waveModel.find.mockReturnValue(
      query([wave(projectA, 2, '2026-12-20T00:00:00Z', '2027-01-05T00:00:00Z')]),
    );
    projects.seed({ id: String(projectA), name: 'Chinês', color: '#c62828' });

    const result = await service.list('2026-12-01', '2027-01-10');

    expect(waveModel.find).toHaveBeenCalledWith({
      startDate: { $lte: new Date('2027-01-10') },
      endDate: { $gte: new Date('2026-12-01') },
    });
    expect(result).toEqual([
      {
        projectId: String(projectA),
        projectName: 'Chinês',
        color: '#c62828',
        waveNumber: 2,
        startDate: '2026-12-20T00:00:00.000Z',
        endDate: '2027-01-05T00:00:00.000Z',
        status: 'planned',
      },
    ]);
  });

  it('ignora ondas de projeto que não existe mais', async () => {
    waveModel.find.mockReturnValue(
      query([
        wave(projectA, 1, '2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z'),
        wave(projectB, 1, '2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z'),
      ]),
    );
    projects.seed({ id: String(projectA), name: 'Chinês', color: '#fff' });

    const result = await service.list('2026-12-01', '2026-12-31');

    expect(result.map((w) => w.projectId)).toEqual([String(projectA)]);
  });

  it('não consulta projetos quando não há ondas', async () => {
    waveModel.find.mockReturnValue(query([]));

    expect(await service.list('2026-12-01', '2026-12-31')).toEqual([]);
    expect(projects.find).not.toHaveBeenCalled();
  });

  it.each([
    ['data ausente', undefined, '2026-12-31'],
    ['data que não existe', 'abc', '2026-12-31'],
    ['fim antes do começo', '2026-12-31', '2026-12-01'],
    ['período grande demais', '2025-01-01', '2027-12-31'],
  ])('rejeita %s com 400', async (_, from, to) => {
    await expect(service.list(from, to)).rejects.toThrow(BadRequestException);
    expect(waveModel.find).not.toHaveBeenCalled();
  });

  it('aceita o período máximo', async () => {
    waveModel.find.mockReturnValue(query([]));
    const end = new Date(Date.UTC(2026, 0, 1) + MAX_CALENDAR_RANGE_DAYS * 86_400_000)
      .toISOString()
      .slice(0, 10);

    await expect(service.list('2026-01-01', end)).resolves.toEqual([]);
  });

  it('o controlador repassa o período ao serviço', async () => {
    const list = jest.fn().mockResolvedValue([]);
    const controller = new CalendarController({ list } as never);

    await controller.waves('2026-12-01', '2026-12-31');

    expect(list).toHaveBeenCalledWith('2026-12-01', '2026-12-31');
  });
});
