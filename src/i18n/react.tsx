/** The page language for React islands, so nested components need no prop drilling. */
import { createContext, useContext } from 'react';
import type { Lang } from './lang';
import { UI, type Dictionary } from './ui';

const LangContext = createContext<Lang>('en');

export const LangProvider = LangContext.Provider;

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT(): Dictionary {
  return UI[useContext(LangContext)];
}
