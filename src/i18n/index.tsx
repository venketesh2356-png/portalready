import { Fragment, useSyncExternalStore } from 'react';
import { createTranslator, type Translator } from './translate';

export type Language = 'en' | 'hi';

const STORAGE_KEY = 'portalready-language';
const english: Translator = (text) => text;

let current: { language: Language; tr: Translator } = { language: 'en', tr: english };
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export async function setLanguage(language: Language): Promise<void> {
  // Hindi text is only downloaded by people who choose it
  const tr = language === 'hi' ? createTranslator((await import('./hi')).hi) : english;
  current = { language, tr };
  document.documentElement.lang = language;
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Private browsing can block storage; the choice then lasts for this visit
  }
  listeners.forEach((listener) => listener());
}

/** Applies ?lang= from a link, or the language chosen on the last visit. */
export async function restoreLanguage(): Promise<void> {
  let wanted = new URLSearchParams(window.location.search).get('lang');
  if (wanted !== 'hi' && wanted !== 'en') {
    try {
      wanted = localStorage.getItem(STORAGE_KEY);
    } catch {
      wanted = null;
    }
  }
  if (wanted !== 'hi') return;
  try {
    await setLanguage('hi');
  } catch (err) {
    console.warn('Could not load Hindi, so the app stays in English', err);
  }
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, () => current.language);
}

/** Returns the translate function; it changes when the language does, so it is safe in memo deps. */
export function useTr(): Translator {
  return useSyncExternalStore(subscribe, () => current.tr);
}

/** Shows text in which **double stars** mark the bold parts. */
export function Rich({ text }: { text: string }) {
  return text.split('**').map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
