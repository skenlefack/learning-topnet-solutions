'use client';
// ============================================================================
// Data of the home page read on the server (categories, latest courses,
// paths, top 5 paths), so that its sections are in the HTML sent to search engines.
// Sections fall back to loading it themselves when it is missing.
// ============================================================================
import { createContext, useContext } from 'react';
import type { PopularPath } from '@/lib/popular-paths';

export interface LandingInitialData {
  categories: any[] | null;
  courses: any[] | null;
  paths: any[] | null;
  popularPaths: PopularPath[] | null;
}

const LandingDataContext = createContext<LandingInitialData>({ categories: null, courses: null, paths: null, popularPaths: null });

export function LandingDataProvider({ value, children }: { value: LandingInitialData; children: React.ReactNode }) {
  return <LandingDataContext.Provider value={value}>{children}</LandingDataContext.Provider>;
}

export const useLandingData = () => useContext(LandingDataContext);
