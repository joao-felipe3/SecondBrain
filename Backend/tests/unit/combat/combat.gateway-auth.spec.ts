import type { Socket } from 'socket.io';
import { CombatGateway } from '../../../src/combat/combat.gateway';
import type { CombatRealtimeBus } from '../../../src/combat/services/combat-realtime.bus';
import type { CombatService } from '../../../src/combat/services/combat.service';

describe('CombatGateway e a sessão exigida', () => {
  const before = process.env.AUTH_REQUIRED;
  const getState = jest.fn().mockResolvedValue({ hp: 1 });
  const client = { handshake: { query: {} }, join: jest.fn(), emit: jest.fn(), disconnect: jest.fn() };
  const gateway = new CombatGateway(
    { getState } as unknown as CombatService,
    {} as unknown as CombatRealtimeBus,
  );

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    if (before === undefined) delete process.env.AUTH_REQUIRED;
    else process.env.AUTH_REQUIRED = before;
  });

  it('ligada, derruba a conexão sem mandar o estado', async () => {
    process.env.AUTH_REQUIRED = 'true';
    await gateway.handleConnection(client as unknown as Socket);
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('desligada, conecta como hoje', async () => {
    delete process.env.AUTH_REQUIRED;
    await gateway.handleConnection(client as unknown as Socket);
    expect(client.disconnect).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith('combat:state', { hp: 1 });
  });
});
