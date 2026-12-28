import { useEffect, useState } from 'react';

/** Width over height of each picture, once it is read: the wall keeps every photo whole. */
export function usePhotoRatios(urls: readonly string[]): ReadonlyMap<string, number> {
  const [ratios, setRatios] = useState<ReadonlyMap<string, number>>(new Map());
  const list = JSON.stringify(urls);
  useEffect(() => {
    let left = false;
    for (const url of JSON.parse(list) as string[]) {
      const image = new Image();
      image.onload = () => {
        if (left || !image.naturalHeight) return;
        setRatios((known) => new Map(known).set(url, image.naturalWidth / image.naturalHeight));
      };
      image.src = url;
    }
    return () => {
      left = true;
    };
  }, [list]);
  return ratios;
}
