/** One short "what to hit" hint per enemy, shown where a first-time player reads the enemy. */
export const FOE_HINTS: Record<string, string> = {
  motherMorel: 'Hit her past the Stalk: Volley, Pierce or tricks.',
  shieldback: 'Braced: big hits and Pierce work best.',
  silverfish: 'Slippery: many small hits work best.',
  clothesMoth: 'Keep someone sturdy at the back, or leave only one creature in its row.',
  webSpider: 'Let a creature you do not need for attacking stand in front.',
  potSpider: 'Put a creature in its row, then hit it with everything.',
  houseRat: 'It goes where you are fewest. Keep one creature in every row.',
  deathwatch: 'Blocking does not stop it. Beat it before the clock tolls.',
  mousetrap: 'Send in someone sturdy or cheap first, or break it with an attack.',
  cinder: 'When she marks a row, put a guard or a sturdy creature in front there.',
};

/** Log lines worth keeping in view: snatches, growth, magpie calls, knockouts and falls. */
export const isKeyEvent = (line: string) => /snatches|\bgrows\b|calls a magpie|The trap is spent|marks the|swipes every row|tolls|springs up|is knocked out|driven off|falls\./.test(line);
