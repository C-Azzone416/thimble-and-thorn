import ash from '../art/ash.svg';
import buttonShield from '../art/buttonShield.svg';
import woolCloak from '../art/woolCloak.svg';
import latchHammer from '../art/latchHammer.svg';
import bottlecapBuckler from '../art/bottlecapBuckler.svg';
import hazelSling from '../art/hazelSling.svg';
import thrownAcorn from '../art/thrownAcorn.svg';
import forage from '../art/forage.svg';
import rallyCall from '../art/rallyCall.svg';
import brambleSnare from '../art/brambleSnare.svg';
import hedgeMend from '../art/hedgeMend.svg';
import gust from '../art/gust.svg';
import barnRat from '../art/barnRat.svg';
import bindweed from '../art/bindweed.svg';
import bracken from '../art/bracken.svg';
import burdock from '../art/burdock.svg';
import clover from '../art/clover.svg';
import delve from '../art/delve.svg';
import dewfall from '../art/dewfall.svg';
import fennick from '../art/fennick.svg';
import glint from '../art/glint.svg';
import hob from '../art/hob.svg';
import hush from '../art/hush.svg';
import pebble from '../art/pebble.svg';
import pinLance from '../art/pinLance.svg';
import sloe from '../art/sloe.svg';
import sorrel from '../art/sorrel.svg';
import tansy from '../art/tansy.svg';
import thimbleHelm from '../art/thimbleHelm.svg';
import thistledown from '../art/thistledown.svg';
import wick from '../art/wick.svg';
import moss from '../art/moss.svg';
import fern from '../art/fern.svg';
import quill from '../art/quill.svg';
import rowan from '../art/rowan.svg';
import windfall from '../art/windfall.svg';
import weasel from '../art/weasel.svg';
import shieldback from '../art/shieldback.svg';
import puffcap from '../art/puffcap.svg';
import stalk from '../art/stalk.svg';
import magpie from '../art/magpie.svg';
import motherMorel from '../art/motherMorel.svg';
import type { CardDef, Layer } from '../game/types';

// Painted art is keyed by card id (or a card's `art` key). Everything else gets a
// quiet layered placeholder so the frame still reads; real paintings replace these later.

const ART: Record<string, string> = {
  ash, bracken, burdock, clover, delve, dewfall,
  fennick, hob, hush, pebble, pinLance, sloe,
  sorrel, tansy, thimbleHelm, thistledown, wick,
  buttonShield, woolCloak, latchHammer, bottlecapBuckler, hazelSling,
  thrownAcorn, forage, rallyCall, brambleSnare, hedgeMend, gust,
  moss, fern, quill, rowan, windfall,
};

// Act 3's pictures are found by file name: `name.svg` in src/art.
const files = import.meta.glob<string>('../art/*.svg', { eager: true, query: '?url', import: 'default' });
export function pictureUrl(name: string): string | null {
  return files[`../art/${name}.svg`] ?? null;
}

// Enemy art is keyed by enemy def id. Fight tokens show it; enemies without an entry have no portrait.
const ENEMY_ART: Record<string, string> = { barnRat, bindweed, glint, magpie, weasel, shieldback, puffcap, stalk, motherMorel };

export function artUrl(key: string | undefined): string | null {
  return key ? (ART[key] ?? pictureUrl(key)) : null;
}

export function enemyArtUrl(defId: string): string | null {
  return ENEMY_ART[defId] ?? pictureUrl(defId);
}

// Board cards crop the sides of a picture. These creatures look out from one side of theirs,
// so the crop leans that way (0 left, 100 right) and keeps the face whole.
const FOCUS: Record<string, number> = {
  rowan: 92, moss: 85, quill: 70, sorrel: 60, fern: 62, tansy: 35, sloe: 28, ash: 28, delve: 15,
  weasel: 100, magpie: 78, silverfish: 30, cinder: 12, barnRat: 3,
};
export const artFocus = (key: string): number | undefined => FOCUS[key];

const SKIES: Record<Layer | 'gear' | 'trick', [string, string, string]> = {
  canopy: ['#f0dcae', '#a9c09a', '#5d7d59'],
  undergrowth: ['#d9c995', '#7f9a5c', '#33472a'],
  roots: ['#b49a7c', '#6a5240', '#2a1f18'],
  gear: ['#d8d6cc', '#9a988e', '#4f4d47'],
  trick: ['#e9d9bf', '#9fb7b8', '#45606b'],
};

export function CardArt({ def }: { def: CardDef }) {
  const url = artUrl(def.art ?? def.id);
  if (url) return <img src={url} alt="" draggable={false} data-art={def.art ?? def.id} />;
  const key = def.kind === 'creature' ? def.layer! : def.kind;
  const [top, mid, low] = SKIES[key];
  const id = `sky-${def.id}`;
  return (
    <svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset=".6" stopColor={mid} />
          <stop offset="1" stopColor={low} />
        </linearGradient>
      </defs>
      <rect width="200" height="150" fill={`url(#${id})`} />
      <circle cx="150" cy="30" r="40" fill="#fff6dc" opacity=".35" />
      <path d="M0 120 C40 108 90 116 130 110 C160 106 185 112 200 108 V150 H0Z" fill={low} opacity=".85" />
      <text x="100" y="86" textAnchor="middle" fontFamily="'IM Fell English', Georgia, serif" fontSize="22" fill="#fff8e8" opacity=".9">
        {def.species.split(' · ')[0]}
      </text>
      <text x="100" y="106" textAnchor="middle" fontFamily="'Alegreya Sans', sans-serif" fontSize="10" letterSpacing="2" fill="#fff8e8" opacity=".7">
        PAINTING TO COME
      </text>
    </svg>
  );
}
