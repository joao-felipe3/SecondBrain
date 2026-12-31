/** O servidor aceita até 950 mil caracteres por foto, já em texto. */
const MAX_CHARS = 900_000;
/** Maior lado e qualidade, do melhor para o mais leve. */
const ATTEMPTS: Array<[number, number]> = [
  [1600, 0.85],
  [1600, 0.7],
  [1200, 0.7],
  [900, 0.6],
];

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler esta foto.'));
    reader.readAsDataURL(file);
  });
}

/** Lê a foto para cifrar. As grandes, como as da câmera, são reduzidas aqui mesmo no aparelho. */
export async function readPhoto(file: File): Promise<string> {
  if (file.size * (4 / 3) < MAX_CHARS - 100) return readAsDataUrl(file);
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    for (const [side, quality] of ATTEMPTS) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(picture.width * scale);
      canvas.height = Math.round(picture.height * scale);
      const paint = canvas.getContext('2d');
      if (!paint) break;
      paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= MAX_CHARS) return url;
    }
  } finally {
    picture.close();
  }
  throw new Error('Não foi possível reduzir esta foto.');
}
