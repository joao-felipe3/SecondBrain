import { MODULE_METADATA } from '@nestjs/common/constants';

/**
 * Carregar o arquivo do módulo já roda o `MongooseModule.forFeature([...])` do topo dele. Um import colocado abaixo
 * desse trecho deixa o símbolo ainda não inicializado ("Cannot access ... before initialization") e o servidor não
 * sobe; os testes dos serviços não pegam isso.
 */
describe('GamificationModule (carregar o arquivo)', () => {
  it('carrega sem erro e registra controladores, serviços e o listener', async () => {
    const { GamificationModule } = await import('@src/gamification/gamification.module');
    const names = (key: string) =>
      (Reflect.getMetadata(key, GamificationModule) as Array<{ name: string }>).map((c) => c.name);
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, GamificationModule) as unknown[];

    expect(names(MODULE_METADATA.CONTROLLERS)).toEqual(
      expect.arrayContaining([
        'CharacterController',
        'GameController',
        'RewardsController',
        'CyclesController',
        'LootController',
      ]),
    );
    expect(names(MODULE_METADATA.PROVIDERS)).toEqual(
      expect.arrayContaining([
        'GameLedgerService',
        'CharacterService',
        'GameBackfillService',
        'GameEventsListener',
        'HpService',
        'ConsistencyService',
        'RewardsService',
        'CyclesService',
        'LootService',
      ]),
    );
    expect(imports.every((item) => item !== undefined)).toBe(true);
  });

  it('está registrado no AppModule', async () => {
    const { AppModule } = await import('@src/app.module');
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) as Array<{ name?: string }>;
    expect(imports.map((m) => m?.name)).toContain('GamificationModule');
  });
});
