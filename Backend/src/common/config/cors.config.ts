export const corsOptions = {
  origin: [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    'http://localhost:8080',
  ],
  credentials: true,
  // x-client-id: a aba que gravou, para ela não buscar de novo o que acabou de mudar (Onda C)
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-Id'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  maxAge: 3600,
};
