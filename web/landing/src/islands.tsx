/**
 * The interactive parts of the home page. The page is prerendered whole (pages/Home.tsx),
 * but only these islands are hydrated, each into its own root (entry-home.tsx),
 * so static sections (Hero, LimitsFaq, Close, SiteFooter) never ship as JavaScript.
 */
import type { ReactNode } from 'react';
import { Pipeline } from './components/Pipeline.tsx';
import { SanokProof } from './components/SanokProof.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { Workbench } from './components/Workbench.tsx';

export const ISLANDS = {
  theme: () => <ThemeToggle />,
  workbench: () => <Workbench />,
  pipeline: () => <Pipeline />,
  proof: () => <SanokProof />,
} as const satisfies Record<string, () => ReactNode>;

export type IslandName = keyof typeof ISLANDS;

export const islandId = (name: string) => `island-${name}`;

/** Prerenders one island in its hydration root. */
export function Island({ name }: { name: IslandName }) {
  return (
    <div id={islandId(name)} className="contents">
      {ISLANDS[name]()}
    </div>
  );
}
