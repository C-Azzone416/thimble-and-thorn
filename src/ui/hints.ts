/** One short "what to hit" hint per enemy, shown where a first-time player reads the enemy. */
export const FOE_HINTS: Record<string, string> = {
  motherMorel: 'Hit her past the Stalk: Volley, Pierce or tricks.',
  shieldback: 'Braced: big hits and Pierce work best.',
};

/** Log lines worth keeping in view: snatches, growth, magpie calls, knockouts and falls. */
export const isKeyEvent = (line: string) => /snatches|\bgrows\b|calls a magpie|is knocked out|driven off|falls\./.test(line);
