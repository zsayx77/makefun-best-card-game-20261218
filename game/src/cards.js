// cards.js — the four suits, the deck, and what a card is worth in a lane.

export const SUITS = [
  { id: 'ember', name: 'Ember', glyph: '◆', color: '#ff7a3c', soft: '#ffd9c2', motto: 'burns bright' },
  { id: 'tide', name: 'Tide', glyph: '●', color: '#38b6ff', soft: '#c9ecff', motto: 'never still' },
  { id: 'thorn', name: 'Thorn', glyph: '▲', color: '#4ade80', soft: '#cdf5da', motto: 'holds fast' },
  { id: 'star', name: 'Star', glyph: '★', color: '#ffc93c', soft: '#ffefbd', motto: 'guides home' },
];

export const RANK_NAMES = {
  11: 'Page', 12: 'Warden', 13: 'Regent', 14: 'Sovereign',
};

export function suitOf(card) {
  return SUITS.find((suit) => suit.id === card.suit);
}

export function rankLabel(rank) {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function cardTitle(card) {
  const suit = suitOf(card);
  const face = RANK_NAMES[card.rank];
  return face ? `${face} of ${suit.name}` : `${card.rank} of ${suit.name}`;
}

// Energy cost grows with rank: cheap sparks early, sovereigns are an investment.
export function cardCost(card) {
  if (card.rank <= 5) return 1;
  if (card.rank <= 9) return 2;
  if (card.rank <= 13) return 3;
  return 4;
}

// A seeded generator so a match can be replayed and screenshots are stable.
export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function shuffledDeck(rng) {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank += 1) {
      deck.push({ id: `${suit.id}-${rank}`, suit: suit.id, rank });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Power of one side of a lane: raw rank, +4 when the card's suit matches the
// lantern, plus combo bonuses that reward planning over brute force.
export function lanePower(cards, lanternSuit) {
  let power = 0;
  const notes = [];
  for (const card of cards) {
    power += card.rank;
    if (card.suit === lanternSuit) power += 4;
  }
  const ranks = cards.map((card) => card.rank);
  const suits = cards.map((card) => card.suit);
  const counts = new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  for (const count of counts.values()) {
    if (count === 2) { power += 5; notes.push('Pair +5'); }
    if (count >= 3) { power += 12; notes.push('Triple +12'); }
  }
  if (cards.length === 3 && new Set(suits).size === 1) {
    power += 6;
    notes.push('One suit +6');
  }
  const sorted = [...new Set(ranks)].sort((a, b) => a - b);
  if (sorted.length === 3 && sorted[2] - sorted[0] === 2) {
    power += 6;
    notes.push('Run +6');
  }
  return { power, notes };
}

// What playing `card` into a lane would add, for previews and for the rival.
export function marginalPower(cards, card, lanternSuit) {
  const before = lanePower(cards, lanternSuit).power;
  const after = lanePower([...cards, card], lanternSuit).power;
  return after - before;
}
