// Modelos da IA que a Forja de Missões oferece. O valor vazio é o modelo padrão do servidor (`GEMINI_MODEL`).
export const FORGE_MODELS = [
  {
    value: '',
    label: 'Modelo padrão (grátis)',
    hint: 'Não gasta créditos. Se ele falhar, o servidor usa um modelo de reserva barato.',
  },
  {
    value: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    hint: 'Boa qualidade e rápido. Gasta créditos.',
  },
  {
    value: 'gemini-3.5-flash',
    label: 'Gemini 3.5 Flash',
    hint: 'Geração anterior do Flash. Gasta créditos.',
  },
  {
    value: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro',
    hint: 'O de melhor raciocínio, mais lento e mais caro. Tem limite de chamadas por dia; depois dele, volta ao padrão.',
  },
];

export const forgeModelLabel = (value: string) =>
  FORGE_MODELS.find((model) => model.value === value)?.label ?? value;
