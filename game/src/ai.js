// ai.js — the rival keeper. It reads the table the way a person would:
// which lanterns it is winning, by how much, what a card would add, what
// the card costs, and (on Master) what you could answer with.

import { cardCost, lanePower, marginalPower } from './cards.js';
import { LANE_CAPACITY, cloneMatch, applyAction, laneScore } from './state.js';

// How good the whole table looks for `side`: lanterns weighted by damage,
// margins valued with diminishing returns so overkill is wasteful.
export function evaluateTable(match, side) {
  const foe = side === 'you' ? 'rival' : 'you';
  let score = 0;
  match.lanes.forEach((lane, index) => {
    const mine = laneScore(match, index, side).power;
    const theirs = laneScore(match, index, foe).power;
    const margin = mine - theirs;
    const swing = lane.damage * 2.2;
    if (margin > 0) score += swing + Math.min(margin, 10) * 0.35;
    else if (margin < 0) score -= swing + Math.min(-margin, 10) * 0.35;
    else score += lane[side].length > 0 ? 0.4 : 0;
    // A lane with room left is an option; a full lane is a locked verdict.
    if (lane[side].length < LANE_CAPACITY && margin <= 0) score += 0.3;
  });
  score += (match.life[side] - match.life[foe]) * 1.6;
  score += match.energy[side] * 0.55;
  score += match.hands[side].reduce((sum, card) => sum + card.rank, 0) * 0.06;
  return score;
}

function legalActions(match, side) {
  const actions = [];
  for (const card of match.hands[side]) {
    if (match.energy[side] >= cardCost(card)) {
      match.lanes.forEach((lane, index) => {
        if (lane[side].length < LANE_CAPACITY) {
          actions.push({ kind: 'play', cardId: card.id, lane: index });
        }
      });
    }
    actions.push({ kind: 'bank', cardId: card.id });
  }
  actions.push({ kind: 'pass' });
  return actions;
}

function scoreAction(match, side, action, difficulty) {
  const foe = side === 'you' ? 'rival' : 'you';
  const before = evaluateTable(match, side);
  const sim = cloneMatch(match);
  const card = match.hands[side].find((c) => c.id === action.cardId);
  applyAction(sim, side, action);
  let score = evaluateTable(sim, side) - before;

  if (action.kind === 'play' && card) {
    const lane = match.lanes[action.lane];
    const gained = marginalPower(lane[side], card, lane.lanternSuit);
    score += gained * 0.22;
    score -= cardCost(card) * 0.5;
    // Denial: answering a lantern the foe is about to bank is worth extra.
    const foePower = lanePower(lane[foe], lane.lanternSuit).power;
    const myPower = lanePower(lane[side], lane.lanternSuit).power;
    if (foePower > myPower && myPower + gained > foePower) score += lane.damage * 0.5;
    // Keep sovereigns for late rounds unless they flip a big lantern now.
    const actionsLeft = 6 - match.actions[side];
    if (card.rank >= 13 && actionsLeft > 2 && lane.damage < 9) score -= 1.4;
    if (card.suit === lane.lanternSuit) score += 0.8;
  }
  if (action.kind === 'bank' && card) {
    score += match.energy[side] <= 2 ? 1.6 : 0.2;
    score -= card.rank * 0.08;
  }
  if (action.kind === 'pass') score -= 0.9;

  // Master looks one move deep: your best reply is priced into the move.
  if (difficulty === 'master' && sim.phase === 'play' && sim.turn === foe) {
    let bestReply = -Infinity;
    for (const reply of legalActions(sim, foe)) {
      const replySim = cloneMatch(sim);
      const replyBefore = evaluateTable(replySim, foe);
      applyAction(replySim, foe, reply);
      bestReply = Math.max(bestReply, evaluateTable(replySim, foe) - replyBefore);
    }
    if (bestReply > -Infinity) score -= bestReply * 0.65;
  }
  return score;
}

export function chooseRivalAction(match) {
  const difficulty = match.difficulty;
  const actions = legalActions(match, 'rival');
  let best = null;
  let bestScore = -Infinity;
  for (const action of actions) {
    let score = scoreAction(match, 'rival', action, difficulty);
    // Casual keeper daydreams; Sharp and Master play the table they see.
    if (difficulty === 'casual') score += (match.rng() - 0.5) * 7;
    if (difficulty === 'sharp') score += (match.rng() - 0.5) * 0.7;
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best ?? { kind: 'pass' };
}

// A readable hint for the player: the same evaluation, explained in words.
export function hintForPlayer(match) {
  const actions = legalActions(match, 'you')
    .filter((action) => action.kind === 'play');
  let best = null;
  let bestScore = -Infinity;
  for (const action of actions) {
    const score = scoreAction(match, 'you', action, 'sharp');
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best;
}
