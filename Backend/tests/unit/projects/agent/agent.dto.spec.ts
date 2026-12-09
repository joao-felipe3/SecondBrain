import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ApproveAgentRunDto } from '../../../../src/projects/agent/agent.dto';

describe('ApproveAgentRunDto', () => {
  it('aceita aprovar as cinquenta fontes que cabem no índice do projeto', async () => {
    const dto = plainToInstance(ApproveAgentRunDto, {
      webSources: Array.from({ length: 50 }, (_, i) => `https://example.org/source-${i}`),
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejeita mais fontes do que o limite do índice por projeto', async () => {
    const dto = plainToInstance(ApproveAgentRunDto, {
      webSources: Array.from({ length: 51 }, (_, i) => `https://example.org/source-${i}`),
    });

    const errors = await validate(dto);
    expect(errors.some((error) => error.property === 'webSources')).toBe(true);
  });
});
