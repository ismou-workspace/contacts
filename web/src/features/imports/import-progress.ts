import { createContext, type ReactNode } from 'react';

/** The pill of an import under way, above the bar of whichever page is shown. */
export const ImportProgressContext = createContext<ReactNode>(null);
