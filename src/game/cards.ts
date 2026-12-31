import type { CardDef, CardInstance } from './types';

// All player cards. Names, keywords and currency are this game's own.
// Art keys refer to files in src/art; cards without art get a placeholder.

export const CARDS: Record<string, CardDef> = {};

function add(def: CardDef) {
  CARDS[def.id] = def;
}

// ---------- Starting creatures ----------
add({
  id: 'tansy', name: 'Tansy', kind: 'creature', cost: 1, species: 'Wren', rarity: 'start', art: 'tansy',
  layer: 'canopy', attack: 2, health: 2, keywords: ['scurry', 'volley'], wake: { time: 'dawn', attack: 1 },
  text: 'Scurry. Volley. Dawn-wake: +1 attack.',
  flavor: 'She found the red wool first. She has not let anyone forget it.',
});
add({
  id: 'sloe', name: 'Sloe', kind: 'creature', cost: 2, species: 'Stoat', rarity: 'start', art: 'sloe',
  layer: 'undergrowth', attack: 3, health: 3, keywords: ['den'], wake: { time: 'dusk', attack: 2 },
  text: 'Den. Dusk-wake: +2 attack.',
  flavor: 'Quick, quiet, and never where you left her.',
});
add({
  id: 'fennick', name: 'Fennick', kind: 'creature', cost: 1, species: 'Dormouse', rarity: 'start',
  layer: 'canopy', attack: 1, health: 2, onPlay: { type: 'draw', amount: 1 },
  text: 'When played, draw a card.',
  flavor: 'Wakes up just long enough to be useful.',
});
add({
  id: 'pebble', name: 'Pebble', kind: 'creature', cost: 2, species: 'Toad', rarity: 'start',
  layer: 'roots', attack: 1, health: 6, keywords: ['thickSkin'],
  text: 'Thick skin.',
  flavor: 'Has sat under the same root for eleven summers.',
});
add({
  id: 'hob', name: 'Hob', kind: 'creature', cost: 2, species: 'Hedgehog', rarity: 'start',
  layer: 'undergrowth', attack: 2, health: 4, keywords: ['prickly'],
  text: 'Prickly.',
  flavor: 'Rolls up for nobody.',
});

// ---------- Starting gear and tricks ----------
add({
  id: 'pinLance', name: 'Pin Lance', kind: 'gear', cost: 1, species: 'Found thing · Weapon', rarity: 'start', art: 'pinLance',
  gear: { attack: 2, keywords: ['pierce'] },
  text: 'Equip a creature. +2 attack and Pierce.',
  flavor: 'A sewing pin, a hazel twig, and a great deal of red thread.',
});
add({
  id: 'thimbleHelm', name: 'Thimble Helm', kind: 'gear', cost: 1, species: 'Found thing · Armour', rarity: 'start', art: 'thimbleHelm',
  gear: { health: 3, guard: 1 },
  text: 'Equip a creature. +3 health. Ignores the first hit it takes.',
  flavor: 'Too big for a mouse. Just right for a toad.',
});
add({
  id: 'dewfall', name: 'Morning Dew', kind: 'trick', cost: 0, species: 'Trick', rarity: 'start', art: 'dewfall',
  trick: { type: 'healAlly', amount: 3, dawnRow: true },
  text: 'Heal a creature 3. In a dawn fight, heal every creature in its row.',
  flavor: 'The forest wakes up wet, and so does everyone in it.',
});
add({
  id: 'thrownAcorn', name: 'Thrown Acorn', kind: 'trick', cost: 1, species: 'Trick', rarity: 'start',
  trick: { type: 'damageEnemy', amount: 3 },
  text: 'Deal 3 damage to an enemy.',
  flavor: 'Not every acorn is for spending.',
});

// ---------- Draftable creatures ----------
add({
  id: 'wick', name: 'Wick', kind: 'creature', cost: 2, species: 'Red squirrel', rarity: 'common',
  layer: 'canopy', attack: 3, health: 2, keywords: ['scurry'],
  text: 'Scurry.',
  flavor: 'Runs the high branches like a road.',
});
add({
  id: 'bracken', name: 'Bracken', kind: 'creature', cost: 2, species: 'Hare', rarity: 'common',
  layer: 'undergrowth', attack: 2, health: 3, keywords: ['den'],
  text: 'Den.',
  flavor: 'Fights best with a friend on either side.',
});
add({
  id: 'ash', name: 'Ash', kind: 'creature', cost: 1, species: 'Shrew', rarity: 'common',
  layer: 'roots', attack: 2, health: 1, keywords: ['scurry'], wake: { time: 'night', attack: 1 },
  text: 'Scurry. Night-wake: +1 attack.',
  flavor: 'Small, furious, always hungry.',
});
add({
  id: 'clover', name: 'Clover', kind: 'creature', cost: 2, species: 'Rabbit', rarity: 'common',
  layer: 'roots', attack: 2, health: 4, keywords: ['den'],
  text: 'Den.',
  flavor: 'Brings her cousins. All of them.',
});
add({
  id: 'delve', name: 'Delve', kind: 'creature', cost: 3, species: 'Mole', rarity: 'uncommon',
  layer: 'roots', attack: 2, health: 5, keywords: ['burrow'], onPlay: { type: 'damageLayers', amount: 1, layers: ['roots', 'undergrowth'] },
  text: 'Burrow. When played, deal 1 damage to each enemy in the roots and the undergrowth.',
  flavor: 'The ground shifts, and something gives way.',
});
add({
  id: 'hush', name: 'Hush', kind: 'creature', cost: 3, species: 'Little owl', rarity: 'uncommon',
  layer: 'canopy', attack: 3, health: 4, keywords: ['volley'], wake: { time: 'night', attack: 2 },
  text: 'Volley. Night-wake: +2 attack.',
  flavor: 'You never hear her land.',
});
add({
  id: 'thistledown', name: 'Sedge', kind: 'creature', cost: 1, species: 'Harvest mouse', rarity: 'common',
  layer: 'undergrowth', attack: 1, health: 1, keywords: ['scurry'], onPlay: { type: 'draw', amount: 1 },
  text: 'Scurry. When played, draw a card.',
  flavor: 'Climbs a stalk of grass like a ladder.',
});
add({
  id: 'sorrel', name: 'Sorrel', kind: 'creature', cost: 2, species: 'Bank vole', rarity: 'common',
  layer: 'roots', attack: 2, health: 2, keywords: ['volley'],
  text: 'Volley.',
  flavor: 'Sorrel never aims at the bully. Only at whoever hides behind it.',
});

// ---------- Draftable gear ----------
add({
  id: 'buttonShield', name: 'Button Shield', kind: 'gear', cost: 1, species: 'Found thing · Armour', rarity: 'common',
  gear: { health: 2, keywords: ['thickSkin'] },
  text: 'Equip a creature. +2 health and Thick skin.',
  flavor: 'Four holes, and not one of them goes all the way through a badger.',
});
add({
  id: 'woolCloak', name: 'Wool Cloak', kind: 'gear', cost: 1, species: 'Found thing · Cloak', rarity: 'common',
  gear: { attack: 1, health: 1, keywords: ['scurry'] },
  text: 'Equip a creature. +1 attack, +1 health and Scurry.',
  flavor: 'Unravelled from a lost mitten, rewoven by a wren.',
});
add({
  id: 'latchHammer', name: 'Latch Hammer', kind: 'gear', cost: 2, species: 'Found thing · Weapon', rarity: 'uncommon',
  gear: { attack: 3 },
  text: 'Equip a creature. +3 attack.',
  flavor: 'It held a gate shut for forty years. Now it opens things.',
});
add({
  id: 'bottlecapBuckler', name: 'Bottlecap Buckler', kind: 'gear', cost: 0, species: 'Found thing · Armour', rarity: 'common',
  gear: { health: 2 },
  text: 'Equip a creature. +2 health.',
  flavor: 'Crimped edges, very fashionable.',
});
add({
  id: 'hazelSling', name: 'Hazel Sling', kind: 'gear', cost: 1, species: 'Found thing · Weapon', rarity: 'common',
  gear: { attack: 1, keywords: ['volley'] },
  text: 'Equip a creature. +1 attack and Volley.',
  flavor: 'A forked twig and a strip of a lost balloon.',
});

// ---------- Draftable tricks ----------
add({
  id: 'forage', name: 'Forage', kind: 'trick', cost: 1, species: 'Trick', rarity: 'common',
  trick: { type: 'draw', amount: 2 },
  text: 'Draw 2 cards.',
  flavor: 'There is always something under the leaves.',
});
add({
  id: 'rallyCall', name: 'Rally Call', kind: 'trick', cost: 1, species: 'Trick', rarity: 'common',
  trick: { type: 'rallyRow', amount: 1 },
  text: 'Choose a creature. It and every creature in its row get +1 attack for this fight.',
  flavor: 'One whistle, and the whole row stands taller.',
});
add({
  id: 'brambleSnare', name: 'Bramble Snare', kind: 'trick', cost: 1, species: 'Trick', rarity: 'common',
  trick: { type: 'snare' },
  text: 'Choose an enemy. It does not strike this turn.',
  flavor: 'Thorns work for whoever sets them.',
});
add({
  id: 'hedgeMend', name: 'Hedge Mend', kind: 'trick', cost: 1, species: 'Trick', rarity: 'common',
  trick: { type: 'mendBurdock', amount: 5 },
  text: 'Burdock heals 5.',
  flavor: 'Moss on the cut, and a stern word.',
});
add({
  id: 'gust', name: 'Gust', kind: 'trick', cost: 1, species: 'Trick', rarity: 'uncommon',
  trick: { type: 'damageRow', amount: 2, layer: 'canopy' },
  text: 'Deal 2 damage to every enemy in the canopy.',
  flavor: 'The wind is on our side today.',
});

add({ id: 'moss', name: 'Moss', kind: 'creature', cost: 1, species: 'Woodlouse', rarity: 'common', area: 'wildwood', layer: 'roots', attack: 1, health: 4, keywords: ['thickSkin'], text: 'Thick skin.' });
add({ id: 'fern', name: 'Fern', kind: 'creature', cost: 0, species: 'Wood mouse', rarity: 'common', area: 'wildwood', layer: 'undergrowth', attack: 1, health: 1, keywords: ['scurry'], text: 'Scurry.' });
add({ id: 'quill', name: 'Quill', kind: 'creature', cost: 2, species: 'Song thrush', rarity: 'uncommon', area: 'wildwood', layer: 'canopy', attack: 2, health: 2, keywords: ['volley'], onPlay: { type: 'damageRear', amount: 1 }, text: 'Volley. When played, deal 1 damage to the rear-most enemy in its row.' });
add({ id: 'rowan', name: 'Rowan', kind: 'creature', cost: 3, species: 'Pine marten', rarity: 'uncommon', area: 'wildwood', layer: 'canopy', attack: 3, health: 4, keywords: ['pierce'], text: 'Pierce.' });
add({ id: 'windfall', name: 'Windfall', kind: 'trick', cost: 1, species: 'Trick', rarity: 'uncommon', area: 'wildwood', trick: { type: 'damageCrowdedRears', amount: 2 }, text: 'Deal 2 damage to the rear-most enemy of each row that has 2 or more enemies.' });

// ---------- The Old House ----------
add({ id: 'crickle', name: 'Crickle', kind: 'creature', cost: 2, species: 'House cricket', rarity: 'common', area: 'house', layer: 'undergrowth', attack: 1, health: 3, onPlay: { type: 'rallyRow', amount: 1 }, text: 'When played, every creature in its row gets +1 attack for this fight.', flavor: 'One tune, played on the warm brick.' });
add({ id: 'umber', name: 'Umber', kind: 'creature', cost: 3, species: 'Long-eared bat', rarity: 'uncommon', area: 'house', layer: 'canopy', attack: 3, health: 3, keywords: ['scurry', 'pierce'], text: 'Scurry. Pierce.', flavor: 'Hears a pin drop, and goes back for it.' });
add({ id: 'sardineTin', name: 'Sardine Tin', kind: 'gear', cost: 2, species: 'Found thing · Armour', rarity: 'uncommon', area: 'house', gear: { guard: 2 }, text: 'Equip a creature. Ignores the first 2 hits it takes.', flavor: 'Still smells of the sea, whatever that is.' });
add({ id: 'dustSheet', name: 'Dust Sheet', kind: 'trick', cost: 1, species: 'Trick', rarity: 'common', area: 'house', trick: { type: 'guardAlly' }, text: 'Choose a creature. It ignores the next hit it takes.', flavor: 'If it cannot see you, you are a chair.' });
add({ id: 'struckMatch', name: 'Struck Match', kind: 'trick', cost: 2, species: 'Trick', rarity: 'uncommon', area: 'house', trick: { type: 'damageFoeRow', amount: 2 }, text: 'Choose an enemy. Deal 2 damage to it and to every other enemy in its row.', flavor: 'Hold it by the other end.' });

export const STARTING_DECK: string[] = [
  'tansy', 'sloe', 'fennick', 'fennick', 'pebble', 'hob', 'pinLance', 'thimbleHelm', 'dewfall', 'thrownAcorn',
];

export function draftableCards(): CardDef[] {
  return Object.values(CARDS).filter((c) => c.rarity !== 'start' && !c.area);
}

export function cardDef(id: string): CardDef {
  const def = CARDS[id];
  if (!def) throw new Error(`Unknown card ${id}`);
  return def;
}

/**
 * The card as it plays, with a rest-stop upgrade applied.
 * Upgrades: creatures +1/+1, gear +1 to its main stat, tricks hit or heal 1–2 more,
 * cost-1 tricks without a number become free.
 */
export function effectiveDef(card: CardInstance): CardDef {
  const base = cardDef(card.defId);
  if (!card.upgraded) return base;
  const def: CardDef = { ...base, name: `${base.name}+` };
  if (def.kind === 'creature') {
    def.attack = (def.attack ?? 0) + 1;
    def.health = (def.health ?? 0) + 1;
    def.text = `${def.text} Seasoned: +1 attack, +1 health.`.trim();
  } else if (def.kind === 'gear' && def.gear) {
    def.gear = { ...def.gear };
    if (def.gear.attack) def.gear.attack += 1;
    else def.gear.health = (def.gear.health ?? 0) + 1;
    def.text = `${def.text} Seasoned: +1 more.`;
  } else if (def.kind === 'trick' && def.trick) {
    const t = { ...def.trick };
    if ('amount' in t) {
      const bump = t.type === 'healAlly' || t.type === 'mendBurdock' ? 2 : 1;
      t.amount += bump;
      def.text = `${def.text} Seasoned: +${bump}.`;
    } else {
      def.cost = 0;
      def.text = `${def.text} Seasoned: costs 0.`;
    }
    def.trick = t;
  }
  return def;
}
