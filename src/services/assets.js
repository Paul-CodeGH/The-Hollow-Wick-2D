import { ASSET_MANIFEST } from '../config.js';

export async function loadAssets(ImageClass = globalThis.Image) {
  if (!ImageClass) return {};
  const entries = await Promise.all(Object.entries(ASSET_MANIFEST).map(async ([id, source]) => {
    try {
      const image = await new Promise((resolve, reject) => {
        const candidate = new ImageClass();
        candidate.addEventListener?.('load', () => resolve(candidate), { once: true });
        candidate.addEventListener?.('error', () => reject(new Error(`Failed to load ${source}`)), { once: true });
        candidate.onload = candidate.onload ?? (() => resolve(candidate));
        candidate.onerror = candidate.onerror ?? (() => reject(new Error(`Failed to load ${source}`)));
        candidate.src = source;
      });
      return [id, image];
    } catch (error) {
      console.warn(`[assets] ${error.message}; Canvas fallback will be used.`);
      return [id, null];
    }
  }));
  return Object.fromEntries(entries);
}
