import { useEffect, useState } from 'react';

/** 防抖值 Hook：value 变化后延迟 delay 毫秒再更新，用于搜索联想等高频输入。 */
export function useDebouncedValue<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
