import { useState, useEffect, useCallback } from 'react';
import { getStorage, setStorage } from '@/lib/utils';

export function useStorage<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    getStorage<T>(key, initialValue).then(v => { setValue(v); setLoaded(true); });
  }, [key]);

  const set = useCallback(async (v: T | ((prev: T) => T)) => {
    setValue(prev => {
      const next = typeof v === 'function' ? (v as (prev: T) => T)(prev) : v;
      setStorage(key, next);
      return next;
    });
  }, [key]);

  return [value, set, loaded] as const;
}
