interface DisplayIdOptions {
  prefix?: string;
}

const READABLE_ID_PATTERN = /^#?[A-Za-z]{2,}-[A-Za-z0-9]{2,}$/;

export const formatDisplayId = (
  id: string | null | undefined,
  options: DisplayIdOptions = {}
): string => {
  if (!id) return '-';

  const value = id.trim();
  if (!value) return '-';

  // Keep short or already human-readable IDs as-is.
  if (value.length <= 12 || value.startsWith('#') || READABLE_ID_PATTERN.test(value)) {
    return value;
  }

  const normalized = value.replace(/[^a-zA-Z0-9]/g, '');
  const suffix = (normalized || value).slice(-6).toUpperCase();
  const label = options.prefix || 'ID';

  return `${label}-${suffix}`;
};
