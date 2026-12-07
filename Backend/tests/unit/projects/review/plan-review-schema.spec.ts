import { Model, model } from 'mongoose';
import {
  ProjectPlanReview,
  ProjectPlanReviewSchema,
} from '../../../../src/projects/schemas/project-plan-review.schema';

describe('ProjectPlanReview schema', () => {
  const Review = model<ProjectPlanReview>(
    'PlanReviewSchemaSpec',
    ProjectPlanReviewSchema,
  ) as Model<ProjectPlanReview>;

  it('aceita a pesquisa de método sem resumo (summary vazio)', () => {
    const doc = new Review({
      projectId: '6b15fcc58ab09ab00647b03b',
      kind: 'method',
      summary: '',
      diffs: [],
      method: 'Texto da pesquisa',
      sources: [{ title: 'a', url: 'https://a.com' }],
      fresh: true,
    });
    expect(doc.validateSync()).toBeUndefined();
  });
});
