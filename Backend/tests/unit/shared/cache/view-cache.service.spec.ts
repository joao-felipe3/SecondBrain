import { CacheService } from '@src/shared/cache/cache.service';
import { ViewCache } from '@src/shared/cache/view-cache.service';

describe('ViewCache', () => {
  let views: ViewCache;
  let compute: jest.Mock;

  beforeEach(() => {
    views = new ViewCache(new CacheService());
    let n = 0;
    compute = jest.fn(async () => ({ run: ++n }));
  });

  it('guarda a leitura até alguma etiqueta dela ser invalidada', async () => {
    expect(await views.getOrCompute('gantt:p1', ['view:gantt'], compute)).toEqual({ run: 1 });
    expect(await views.getOrCompute('gantt:p1', ['view:gantt'], compute)).toEqual({ run: 1 });
    expect(compute).toHaveBeenCalledTimes(1);

    views.invalidate(['view:gantt']);
    expect(await views.getOrCompute('gantt:p1', ['view:gantt'], compute)).toEqual({ run: 2 });
  });

  it('etiqueta alheia não derruba a leitura', async () => {
    await views.getOrCompute('gantt:p1', ['view:gantt'], compute);
    views.invalidate(['view:character']);
    await views.getOrCompute('gantt:p1', ['view:gantt'], compute);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('o que muda durante o cálculo já sai velho', async () => {
    const racing = jest.fn(async () => {
      views.invalidate(['view:gantt']); // uma gravação chega no meio do cálculo
      return 'calculado antes da gravação';
    });
    await views.getOrCompute('gantt:p1', ['view:gantt'], racing);
    await views.getOrCompute('gantt:p1', ['view:gantt'], compute);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('erro no cálculo não fica guardado', async () => {
    const failing = jest.fn(async () => {
      throw new Error('projeto não encontrado');
    });
    await expect(views.getOrCompute('gantt:x', ['view:gantt'], failing)).rejects.toThrow();
    expect(await views.getOrCompute('gantt:x', ['view:gantt'], compute)).toEqual({ run: 1 });
  });

  it('outro processo (ou a subida anterior) não serve leitura pelo Redis', async () => {
    const shared = new CacheService();
    await new ViewCache(shared).getOrCompute('gantt:p1', ['view:gantt'], async () => 'antigo');
    expect(await new ViewCache(shared).getOrCompute('gantt:p1', ['view:gantt'], compute)).toEqual({
      run: 1,
    });
  });
});
