/** O que o cliente do MCP fica sabendo de cada ferramenta: se só lê, se cria ou se muda o que existe. */
export const READ = { readOnlyHint: true, openWorldHint: false } as const;
export const CREATE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
export const CHANGE = { readOnlyHint: false, destructiveHint: true, openWorldHint: false } as const;
