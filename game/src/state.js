// state.js — match state and the rules of Lantern Ledger.
//
// Three lanterns burn between you and the rival, each with a suit and a
// damage value. On your turn you play one card into a lantern (paying its
// energy cost), bank a card for energy and a fresh draw, or pass. After six
// actions each, every lantern is settled: the stronger side deals that
// lantern's damage. Matching a lantern's suit glows for +4; pairs, triples,
// one-suit trios and runs add combo power. First keeper to snuff the other
// out — or the healthier keeper after six rounds — wins the ledger.

import { SUITS, cardCost, lanePower, makeRng, shuffledDeck } from './cards.js';

export const MAX_LIFE = 38;
export const MAX_ENERGY = 10;
export const HAND_SIZE = 7;
export const ACTIONS_PER_ROUND = 6;
export const MAX_ROUNDS = 6;
export const LANE_CAPACITY = 3;

export function createMatch(seed, difficulty = 'sharp') {
  const rng = makeRng(seed);
  const match = {
    seed,
    difficulty,
    rng,
    deck: shuffledDeck(rng),
    discard: [],
    round: 1,
    turn: 'you',
    firstPlayer: 'you',
    actions: { you: 0, rival: 0 },
    life: { you: MAX_LIFE, rival: MAX_LIFE },
    energy: { you: 6, rival: 6 },
    hands: { you: [], rival: [] },
    lanes: [],
    lanternsWon: { you: 0, rival: 0 },
    log: [],
    phase: 'title',
    winner: null,
    lastSettlement: null,
  };
  drawCards(match, 'you', HAND_SIZE);
  drawCards(match, 'rival', HAND_SIZE);
  lightLanterns(match);
  return match;
}

export function lightLanterns(match) {
  const suits = [...SUITS];
  for (let i = suits.length - 1; i > 0; i -= 1) {
    const j = Math.floor(match.rng() * (i + 1));
    [suits[i], suits[j]] = [suits[j], suits[i]];
  }
  const values = [5, 7, 9];
  match.lanes = values.map((damage, index) => ({
    lanternSuit: suits[index].id,
    damage,
    you: [],
    rival: [],
  }));
}

export function drawCards(match, side, count) {
  for (let n = 0; n < count; n += 1) {
    if (match.deck.length === 0) {
      if (match.discard.length === 0) return;
      match.deck = match.discard.splice(0);
      for (let i = match.deck.length - 1; i > 0; i -= 1) {
        const j = Math.floor(match.rng() * (i + 1));
        [match.deck[i], match.deck[j]] = [match.deck[j], match.deck[i]];
      }
    }
    match.hands[side].push(match.deck.pop());
  }
}

export function sortHand(hand) {
  const order = Object.fromEntries(SUITS.map((suit, i) => [suit.id, i]));
  hand.sort((a, b) => order[a.suit] - order[b.suit] || a.rank - b.rank);
  return hand;
}

export function canPlay(match, side, card, laneIndex) {
  return match.phase === 'play'
    && match.turn === side
    && match.lanes[laneIndex][side].length < LANE_CAPACITY
    && match.energy[side] >= cardCost(card);
}

function takeFromHand(match, side, cardId) {
  const index = match.hands[side].findIndex((card) => card.id === cardId);
  if (index < 0) return null;
  return match.hands[side].splice(index, 1)[0];
}

// One action: { kind: 'play', cardId, lane } | { kind: 'bank', cardId } | { kind: 'pass' }
export function applyAction(match, side, action) {
  if (match.phase !== 'play' || match.turn !== side) return null;
  let played = null;
  if (action.kind === 'play') {
    const card = match.hands[side].find((c) => c.id === action.cardId);
    if (!card || !canPlay(match, side, card, action.lane)) return null;
    played = takeFromHand(match, side, action.cardId);
    match.energy[side] -= cardCost(played);
    match.lanes[action.lane][side].push(played);
  } else if (action.kind === 'bank') {
    played = takeFromHand(match, side, action.cardId);
    if (!played) return null;
    match.discard.push(played);
    match.energy[side] = Math.min(MAX_ENERGY, match.energy[side] + 2);
    drawCards(match, side, 1);
  } else if (action.kind === 'pass') {
    match.energy[side] = Math.min(MAX_ENERGY, match.energy[side] + 1);
  } else {
    return null;
  }
  match.actions[side] += 1;
  advanceTurn(match);
  return played;
}

function advanceTurn(match) {
  const done = match.actions.you >= ACTIONS_PER_ROUND
    && match.actions.rival >= ACTIONS_PER_ROUND;
  if (done) {
    match.phase = 'settle';
    return;
  }
  const other = match.turn === 'you' ? 'rival' : 'you';
  match.turn = match.actions[other] < ACTIONS_PER_ROUND ? other : match.turn;
  // Breathing room: whoever is about to act gathers a little energy.
  match.energy[match.turn] = Math.min(MAX_ENERGY, match.energy[match.turn] + 2);
}

export function laneScore(match, laneIndex, side) {
  const lane = match.lanes[laneIndex];
  return lanePower(lane[side], lane.lanternSuit);
}

// Settle all three lanterns, apply damage, and either end the match or
// light the next round. Returns the settlement for the render layer.
export function settleRound(match) {
  const results = match.lanes.map((lane, index) => {
    const yours = laneScore(match, index, 'you');
    const rivals = laneScore(match, index, 'rival');
    let winner = null;
    let damage = 0;
    if (yours.power !== rivals.power) {
      winner = yours.power > rivals.power ? 'you' : 'rival';
      const margin = Math.abs(yours.power - rivals.power);
      damage = lane.damage + Math.min(3, Math.floor(margin / 7));
      const loser = winner === 'you' ? 'rival' : 'you';
      match.life[loser] -= damage;
      match.lanternsWon[winner] += 1;
    } else {
      match.life.you = Math.min(MAX_LIFE, match.life.you + 1);
      match.life.rival = Math.min(MAX_LIFE, match.life.rival + 1);
    }
    return { lane: index, yours, rivals, winner, damage };
  });
  match.lastSettlement = results;

  const snuffed = match.life.you <= 0 || match.life.rival <= 0;
  if (snuffed || match.round >= MAX_ROUNDS) {
    match.phase = 'over';
    if (match.life.you !== match.life.rival) {
      match.winner = match.life.you > match.life.rival ? 'you' : 'rival';
    } else if (match.lanternsWon.you !== match.lanternsWon.rival) {
      match.winner = match.lanternsWon.you > match.lanternsWon.rival ? 'you' : 'rival';
    } else {
      match.winner = 'rival';
    }
    return results;
  }

  for (const lane of match.lanes) {
    match.discard.push(...lane.you, ...lane.rival);
  }
  match.round += 1;
  match.actions = { you: 0, rival: 0 };
  match.firstPlayer = match.firstPlayer === 'you' ? 'rival' : 'you';
  match.turn = match.firstPlayer;
  match.energy.you = Math.min(MAX_ENERGY, match.energy.you + 3);
  match.energy.rival = Math.min(MAX_ENERGY, match.energy.rival + 3);
  drawCards(match, 'you', HAND_SIZE - match.hands.you.length);
  drawCards(match, 'rival', HAND_SIZE - match.hands.rival.length);
  lightLanterns(match);
  match.phase = 'play';
  return results;
}

export function cloneMatch(match) {
  const copy = {
    ...match,
    deck: [...match.deck],
    discard: [...match.discard],
    actions: { ...match.actions },
    life: { ...match.life },
    energy: { ...match.energy },
    hands: { you: [...match.hands.you], rival: [...match.hands.rival] },
    lanes: match.lanes.map((lane) => ({
      ...lane, you: [...lane.you], rival: [...lane.rival],
    })),
    lanternsWon: { ...match.lanternsWon },
    log: [...match.log],
  };
  return copy;
}
