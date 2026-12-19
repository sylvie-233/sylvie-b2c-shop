import type { Ref, RefCallback } from 'react';

/** 合并多个 ref（对象 ref 与回调 ref 均可） */
export function mergeRefs<T>(...refs: Array<Ref<T> | undefined | null>): RefCallback<T> {
  return (value: T | null) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === 'function') {
        ref(value);
      } else {
        (ref as { current: T | null }).current = value;
      }
    }
  };
}
