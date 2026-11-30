import { EVMProgressService } from '../../../../../src/projects/services/evm/evm-progress.service';
import { ProjectProgressDocument } from '../../../../../src/projects/schemas/project-progress.schema';
import { Model, Types } from 'mongoose';

describe('EVMProgressService', () => {
  let service: EVMProgressService;
  let mockProgressModel: {
    create: jest.Mock;
  };

  beforeEach(() => {
    mockProgressModel = {
      create: jest.fn(),
    };
    service = new EVMProgressService(mockProgressModel as unknown as Model<ProjectProgressDocument>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('recordProgress', () => {
    it('should create progress entries successfully', async () => {
      const projectId = new Types.ObjectId().toString();
      const mockResult = { _id: 'progress1', projectId };
      mockProgressModel.create.mockResolvedValue(mockResult);

      const result = await service.recordProgress({ projectId, completedHours: 10, plannedValue: 20 });

      expect(mockProgressModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          completedHours: 10,
          plannedValue: 20,
        }),
      );
      expect(result).toEqual(mockResult);
    });

    it('should throw BadRequestException if projectId is invalid', async () => {
      await expect(
        service.recordProgress({ projectId: 'invalid', completedHours: 10, plannedValue: 20 }),
      ).rejects.toThrow(/projectId invalido/);
    });
  });
});
