// What can grow on the trunk of a tree (core/guests.js), and the three dials every tree has for it.
import { chickenOfTheWoods } from './chicken-of-the-woods.js';
import { lionsMane } from './lions-mane.js';
import { oysterMushroom } from './oyster-mushroom.js';
import { turkeyTail } from './turkey-tail.js';

export const GUESTS = [null, turkeyTail, oysterMushroom, chickenOfTheWoods, lionsMane];

const own = (s) => ({ kind: 0, amount: 30, growth: 0.75, ...s.guest }), only = { guest: GUESTS.map((_, i) => i).slice(1) };
export const guestDials = [
  { key: 'guest', name: 'On its trunk grows', dropdown: Object.fromEntries(GUESTS.map((g, i) => [g?.name ?? 'Nothing', i])), get: (s) => own(s).kind, set: (s, v) => { s.guest = { ...own(s), kind: Number(v) }; } },
  { key: 'guestAmount', name: 'How many mushrooms', min: 1, max: 160, step: 1, only, get: (s) => own(s).amount, set: (s, v) => { s.guest = { ...own(s), amount: Math.round(v) }; } },
  { key: 'guestGrowth', name: 'Their growth', min: 0, max: 1, step: 0.01, only, get: (s) => own(s).growth, set: (s, v) => { s.guest = { ...own(s), growth: v }; } },
];

/** The bag of such a guest for assets.guest (core/guests.js), its pictures loaded or not. */
export const guestOf = (kind, blooms) => { const g = GUESTS[kind]; return { kind, key: g.name, spec: g.bloomStalks, foliage: g.foliage, bed: g.params.bed, ...blooms }; };
