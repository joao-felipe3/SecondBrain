import { CacheService } from '@src/shared/cache/cache.service';
import { ViewCache } from '@src/shared/cache/view-cache.service';
import { Types } from 'mongoose';
import { ProjectsVisualizationController } from '@src/projects/controllers/projects-visualization.controller';

describe('ProjectsVisualizationController', () => {
  let controller: ProjectsVisualizationController;
  let mockGanttService: any;
  let mockPertDiagramService: any;

  const validProjId = new Types.ObjectId().toHexString();

  beforeEach(() => {
    mockGanttService = {
      getGanttData: jest.fn().mockResolvedValue({ tasks: [] }),
    };

    mockPertDiagramService = {
      getPertDiagramData: jest.fn().mockResolvedValue({ nodes: [], edges: [] }),
    };

    controller = new ProjectsVisualizationController(
      mockGanttService,
      mockPertDiagramService,
      new ViewCache(new CacheService()),
    );
  });

  it('should get Gantt data', async () => {
    const res = await controller.getGanttData(validProjId, 'true');
    expect(res).toBeDefined();
    expect(mockGanttService.getGanttData).toHaveBeenCalledWith(validProjId, { includeCompleted: true });
  });

  it('should get PERT diagram data', async () => {
    const res = await controller.getPertDiagramData(validProjId, 'false');
    expect(res).toBeDefined();
    expect(mockPertDiagramService.getPertDiagramData).toHaveBeenCalledWith(validProjId, {
      includeCompleted: false,
    });
  });
});
