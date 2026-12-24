/**
 * Translations are keyed by the English text itself. In a key, {} stands for a value
 * filled in at run time; the translation places those values with {1}, {2} and so on.
 */
export type Dictionary = Record<string, string>;

export type Translator = (text: string) => string;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function createTranslator(dictionary: Dictionary): Translator {
  const patterns = Object.entries(dictionary)
    .filter(([key]) => key.includes('{}'))
    // Longest first, so a specific sentence wins over a short general one
    .sort(([a], [b]) => b.length - a.length)
    .map(([key, value]) => ({
      regex: new RegExp(`^${key.split('{}').map(escapeRegExp).join('([\\s\\S]*?)')}$`),
      value,
    }));

  const lookUp = (text: string): string | undefined =>
    Object.hasOwn(dictionary, text) ? dictionary[text] : undefined;

  return (text) => {
    const exact = lookUp(text);
    if (exact !== undefined) return exact;
    for (const { regex, value } of patterns) {
      const match = regex.exec(text);
      if (match) {
        return value.replace(/\{(\d)\}/g, (_, n: string) => {
          const part = match[Number(n)] ?? '';
          return lookUp(part) ?? part;
        });
      }
    }
    // Showing English is better than showing nothing
    return text;
  };
}
