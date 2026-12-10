import createCache from '@emotion/cache';
import type { EmotionCache } from '@emotion/cache';

export interface EmotionCacheWithFlush {
  cache: EmotionCache;
  flush: () => string[];
}

export default function createEmotionCache(): EmotionCacheWithFlush {
  const cache = createCache({ key: 'css', prepend: true });
  cache.compat = true;

  const prevInsert = cache.insert;
  let inserted: string[] = [];

  cache.insert = (...args: Parameters<EmotionCache['insert']>) => {
    const serialized = args[1];
    if (cache.inserted[serialized.name] === undefined) {
      inserted.push(serialized.name);
    }
    return prevInsert(...args);
  };

  const flush = () => {
    const prevInserted = inserted;
    inserted = [];
    return prevInserted;
  };

  return { cache, flush };
}
