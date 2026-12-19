export type ClassValue =
  | ClassValue[]
  | Record<string, boolean | null | undefined>
  | string
  | number
  | boolean
  | null
  | undefined;

/**
 * 合并 className：过滤假值，支持字符串、数字、数组与对象映射。
 * 不依赖 tailwind-merge；同一属性冲突时由调用方保证后面的类覆盖前面的类。
 */
export function cn(...inputs: ClassValue[]): string {
  const classes: string[] = [];

  const append = (value: ClassValue): void => {
    if (!value) return;
    if (typeof value === 'string' || typeof value === 'number') {
      classes.push(String(value));
      return;
    }
    if (typeof value === 'boolean') {
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) append(item);
      return;
    }
    for (const key of Object.keys(value)) {
      if (value[key]) classes.push(key);
    }
  };

  for (const input of inputs) append(input);
  return classes.join(' ');
}
