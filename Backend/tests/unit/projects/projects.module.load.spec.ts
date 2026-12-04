import { MODULE_METADATA } from '@nestjs/common/constants';

/**
 * Carregar o arquivo do módulo já roda o `MongooseModule.forFeature([...])` do topo dele. Um import colocado abaixo
 * desse trecho deixa o símbolo ainda não inicializado no CommonJS ("Cannot access ... before initialization") e o
 * servidor não sobe; os testes dos serviços, que instanciam as classes direto, não pegam isso.
 */
describe('ProjectsModule (carregar o arquivo)', () => {
  it('carrega sem erro e registra os controladores e serviços novos', async () => {
    const { ProjectsModule } = await import('@src/projects/projects.module');
    const controllers = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, ProjectsModule) as Array<{
      name: string;
    }>;
    const providers = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, ProjectsModule) as Array<{
      name: string;
    }>;
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, ProjectsModule) as unknown[];

    expect(controllers.map((c) => c.name)).toEqual(
      expect.arrayContaining(['DayPlanController', 'WeeklyReviewController']),
    );
    expect(providers.map((p) => p.name)).toEqual(
      expect.arrayContaining(['DayPlanService', 'WeeklyReviewService']),
    );
    expect(imports.every((item) => item !== undefined)).toBe(true);
  });
});
