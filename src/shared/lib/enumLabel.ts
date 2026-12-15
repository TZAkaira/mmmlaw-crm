import { copy } from '@/shared/copy';

type EnumCategory = keyof typeof copy.enumLabels;

export function enumLabel(category: EnumCategory, value: string): string {
  const map = copy.enumLabels[category] as Record<string, string> | undefined;
  return map?.[value] ?? value;
}
