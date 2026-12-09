// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
  data: Uint8Array,
  options?: { pagerender?: (page: PdfPage) => Promise<string>; max?: number },
) => Promise<{ text: string; numpages: number }>;

interface PdfPage {
  getTextContent: () => Promise<{ items: { str: string; transform: number[] }[] }>;
}

export class MaterialExtractError extends Error {}

export interface ExtractedMaterial {
  pages: string[];
}

/** Lê o texto de uma página do PDF, quebrando linha quando a posição vertical muda. */
async function renderPage(page: PdfPage): Promise<string> {
  const content = await page.getTextContent();
  let lastY: number | undefined;
  let out = '';
  for (const item of content.items) {
    const y = item.transform[5];
    out += lastY === undefined || lastY === y ? item.str : `\n${item.str}`;
    lastY = y;
  }
  const marker = '\u000c';
  return out + marker;
}

export function isPdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString('latin1') === '%PDF-';
}

/** Extrai o texto por página de PDF, `.txt` ou `.md`. Sem IA, sem custo. */
export async function extractMaterialText(
  buffer: Buffer,
  name: string,
  options: { maxPages?: number } = {},
): Promise<ExtractedMaterial> {
  const lower = name.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const text = buffer.toString('utf8');
    if (!text.trim()) throw new MaterialExtractError('Arquivo vazio.');
    return { pages: [text] };
  }
  if (!isPdf(buffer)) throw new MaterialExtractError('Formato não suportado: envie PDF, TXT ou MD.');
  let result: { text: string };
  try {
    // cópia em Uint8Array: o pdf.js antigo do pdf-parse lê o ArrayBuffer inteiro do Buffer (que no Node pode ser
    // um bloco compartilhado) e acusa "bad XRef entry" em PDFs válidos
    result = await pdfParse(new Uint8Array(buffer), {
      pagerender: renderPage,
      ...(options.maxPages !== undefined ? { max: options.maxPages } : {}),
    });
  } catch {
    throw new MaterialExtractError('Não foi possível ler o PDF (corrompido ou protegido).');
  }
  // cada página termina com o marcador: o último pedaço, depois dele, é sempre vazio
  const pages = result.text
    .split('\u000c')
    .slice(0, -1)
    .map((p) => p.trim());
  if (pages.every((p) => p.length === 0)) {
    throw new MaterialExtractError('PDF sem texto selecionável (escaneado). OCR fica para depois.');
  }
  return { pages };
}
