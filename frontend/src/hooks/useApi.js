import { useState, useEffect, useCallback } from 'react';
import { api } from '@/api/client';

export function useApi(endpoint, { deps = [], interval = 0, enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(!!endpoint);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    if (!enabled || !endpoint) return;
    try {
      const result = await api.get(endpoint);
      setData(result);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [endpoint, enabled]);

  useEffect(() => {
    fetchData();
    if (interval > 0) {
      const id = setInterval(fetchData, interval * 1000);
      return () => clearInterval(id);
    }
  }, [fetchData, ...deps]);

  return { data, loading, error, refetch: fetchData };
}
