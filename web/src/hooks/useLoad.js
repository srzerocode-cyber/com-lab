// โหลดข้อมูลพร้อมสถานะ กำลังโหลด ผิดพลาด และโหลดใหม่
import { useCallback, useEffect, useRef, useState } from 'react';

export function useLoad(load, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const latest = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableLoad = useCallback(load, deps);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const data = await stableLoad();
      if (id === latest.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (id === latest.current) setState((old) => ({ data: old.data, loading: false, error }));
    }
  }, [stableLoad]);

  useEffect(() => {
    setState({ data: null, loading: true, error: null });
    reload();
    const counter = latest;
    return () => {
      counter.current++; // ผลที่มาช้าของข้อมูลเก่าจะถูกทิ้ง
    };
  }, [reload]);

  return { ...state, reload };
}
