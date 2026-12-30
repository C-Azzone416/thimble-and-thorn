import type { RunState } from '../src/game/run';

// Old trader saves omit the stock kind until loadRun migrates them.
type LegacyTraderScreen = Omit<Extract<RunState['screen'], { type: 'trader' }>, 'stock'> & {
  stock: { defId: string; price: number; sold: boolean; kind?: never }[];
};
export type StoredRun = Omit<RunState, 'screen'> & { screen: RunState['screen'] | LegacyTraderScreen };
