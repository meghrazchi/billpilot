export function withHexAlpha(color: string | null | undefined, alphaHex = '1f', fallback = '#003366'): string {
  const base = color ?? fallback;
  return `${base}${alphaHex}`;
}
