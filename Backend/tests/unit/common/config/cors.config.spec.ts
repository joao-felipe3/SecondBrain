import { corsOptions } from '@src/common/config/cors.config';

describe('CORS configuration', () => {
  it('allows the Nuxt development server origins', () => {
    expect(corsOptions.origin).toContain('http://localhost:3001');
    expect(corsOptions.origin).toContain('http://127.0.0.1:3001');
  });
});
