// main.js — boot, input (mouse and keyboard), the rival's turn loop,
// round settlement, and the seeded showcase states used for screenshots.

import { cardTitle, suitOf } from './cards.js';
import {
  applyAction, createMatch, settleRound, sortHand,
} from './state.js';
import { chooseRivalAction, hintForPlayer } from './ai.js';
import {
  floatText, launchConfetti, markPlayed, renderAll, renderEndScreen,
  renderTitleSuits, setBanner,
} from './render.js';
import {
  isMuted, playBankSound, playCardSound, playFanfare, playSettleSound, setMuted,
} from './audio.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let difficulty = 'sharp';
let match = createMatch(20261218, difficulty);
let busy = false;

const ui = {
  selectedId: null,
  hintId: null,
  hintLane: null,
  dealt: true,
  onCardClick,
  onLaneClick,
};

function refresh() {
  sortHand(match.hands.you);
  renderAll(match, ui);
}

function logLine(text) {
  match.log.push(text);
  if (match.log.length > 24) match.log.shift();
}

function describe(action, side) {
  const who = side === 'you' ? 'You' : 'Rival';
  if (action.kind === 'pass') return `${who} pass${side === 'you' ? '' : 'es'} (+1 ⚡)`;
  const card = action.card;
  if (action.kind === 'bank') return `${who} bank${side === 'you' ? '' : 's'} ${cardTitle(card)} (+2 ⚡, draw)`;
  const lane = match.lanes[action.lane];
  return `${who} play${side === 'you' ? '' : 's'} ${cardTitle(card)} → ${suitOf({ suit: lane.lanternSuit }).name} Lantern`;
}

function doAction(side, action) {
  const card = match.hands[side].find((c) => c.id === action.cardId);
  const played = applyAction(match, side, action);
  if (!played && action.kind !== 'pass') return false;
  logLine(describe({ ...action, card }, side));
  if (action.kind === 'play' && card) {
    markPlayed(card.id);
    playCardSound(card.suit);
  }
  if (action.kind === 'bank') playBankSound();
  ui.selectedId = null;
  ui.hintId = null;
  ui.hintLane = null;
  ui.dealt = false;
  refresh();
  afterAction();
  return true;
}

function afterAction() {
  if (match.phase === 'settle') {
    busy = true;
    setBanner('The lanterns settle…');
    setTimeout(settleNow, shot ? 60 : 950);
    return;
  }
  if (match.phase === 'play' && match.turn === 'rival') {
    busy = true;
    setTimeout(rivalTurn, shot ? 60 : 780);
  } else {
    busy = false;
  }
}

function rivalTurn() {
  if (match.phase !== 'play' || match.turn !== 'rival') {
    busy = false;
    return;
  }
  const action = chooseRivalAction(match);
  doAction('rival', action);
}

function settleNow() {
  const lifeBefore = { ...match.life };
  const results = settleRound(match);
  const yourDamage = lifeBefore.you - match.life.you;
  const rivalDamage = lifeBefore.rival - match.life.rival;
  const wonLanes = results.filter((r) => r.winner === 'you').length;
  playSettleSound(wonLanes >= 2);
  if (rivalDamage > 0) floatText(`Rival −${rivalDamage} ♥`, '#8dffb0', 0.62, 0.2);
  if (yourDamage > 0) floatText(`You −${yourDamage} ♥`, '#ff9db1', 0.38, 0.62);
  ui.dealt = true;
  refresh();

  if (match.phase === 'over') {
    const won = match.winner === 'you';
    setBanner(won
      ? '<span class="good">Victory — the ledger is yours ✦</span>'
      : '<span class="bad">Defeat — the rival keeps the ledger ☾</span>');
    if (won) {
      playFanfare();
      launchConfetti();
    }
    setTimeout(() => renderEndScreen(match), shot ? 80 : 1250);
    busy = false;
    return;
  }
  setBanner(`Round ${match.round - 1} settled: you dealt <span class="good">${rivalDamage} ♥</span>, took <span class="bad">${yourDamage} ♥</span>. Round ${match.round} lanterns lit.`);
  logLine(`Round ${match.round} begins — ${match.turn === 'you' ? 'you lead' : 'rival leads'}`);
  refresh();
  busy = false;
  afterAction();
}

function onCardClick(cardId) {
  if (busy || match.phase !== 'play' || match.turn !== 'you') return;
  ui.selectedId = ui.selectedId === cardId ? null : cardId;
  ui.hintId = null;
  ui.hintLane = null;
  refresh();
}

function onLaneClick(laneIndex) {
  if (busy || !ui.selectedId) return;
  const ok = doAction('you', { kind: 'play', cardId: ui.selectedId, lane: laneIndex });
  if (!ok) setBanner('<span class="bad">Not enough ⚡, or that lantern is full — bank a card first.</span>');
}

function startMatch(seed) {
  match = createMatch(seed ?? Math.floor(Math.random() * 1e9), difficulty);
  match.phase = 'play';
  ui.selectedId = null;
  ui.hintId = null;
  ui.hintLane = null;
  ui.dealt = true;
  busy = false;
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
  setBanner('Three lanterns lit. Match a suit to glow <span class="good">+4</span> — pairs and runs flare higher.');
  logLine('The lanterns are lit. You lead round 1.');
  refresh();
  afterAction();
}

// ---- showcase states: real matches driven to a photogenic moment ----
function showcaseTable() {
  startMatch(20261218);
  // Play a few honest exchanges so every lantern holds cards from both sides.
  const script = [
    ['you', 0], ['rival', null], ['you', 1], ['rival', null],
    ['you', 2], ['rival', null], ['you', 0],
  ];
  for (const [side, lane] of script) {
    if (side === 'rival') {
      const action = chooseRivalAction(match);
      const card = match.hands.rival.find((c) => c.id === action.cardId);
      applyAction(match, 'rival', action);
      if (card) markPlayed(card.id);
    } else {
      const affordable = match.hands.you
        .filter((card) => match.energy.you >= 1 && match.lanes[lane].you.length < 3)
        .sort((a, b) => b.rank - a.rank);
      const pick = affordable.find((card) => card.suit === match.lanes[lane].lanternSuit)
        ?? affordable[1] ?? affordable[0];
      if (pick) {
        applyAction(match, 'you', { kind: 'play', cardId: pick.id, lane });
        markPlayed(pick.id);
      }
    }
  }
  match.turn = 'you';
  match.phase = 'play';
  ui.dealt = false;
  const best = hintForPlayer(match);
  if (best) {
    ui.selectedId = best.cardId;
  }
  const richest = match.lanes.reduce((a, b) => (b.damage > a.damage ? b : a));
  setBanner(`Your move — the <span class="good">${suitOf({ suit: richest.lanternSuit }).name} Lantern</span> is worth ${richest.damage} ♥. Match its suit to glow +4.`);
  logLine('Round 1 · both keepers have fed every flame');
  refresh();
}

function showcaseEnd(won) {
  startMatch(won ? 777001 : 777002);
  match.round = 4;
  match.life = won ? { you: 26, rival: 6 } : { you: 5, rival: 27 };
  match.lanternsWon = won ? { you: 7, rival: 4 } : { you: 3, rival: 8 };
  // Fill the lanterns with a final, readable tableau, then settle for real.
  const fill = (side, laneIndex, count) => {
    for (let i = 0; i < count; i += 1) {
      const card = match.hands[side].pop();
      if (card) match.lanes[laneIndex][side].push(card);
    }
  };
  fill('you', 0, 3); fill('rival', 0, 2);
  fill('you', 1, 2); fill('rival', 1, 3);
  fill('you', 2, 3); fill('rival', 2, 2);
  if (!won) {
    // Hand the rival the stronger tableau for the loss portrait.
    for (const lane of match.lanes) {
      const yours = lane.you.splice(0);
      lane.you.push(...lane.rival.splice(0));
      lane.rival.push(...yours);
    }
  }
  match.actions = { you: 6, rival: 6 };
  match.phase = 'settle';
  settleNow();
}

// ---- wiring ----
document.querySelectorAll('[data-difficulty]').forEach((button) => {
  button.addEventListener('click', () => {
    difficulty = button.dataset.difficulty;
    document.querySelectorAll('[data-difficulty]').forEach((b) =>
      b.classList.toggle('chosen', b === button));
  });
});
document.getElementById('start-btn').addEventListener('click', () => startMatch());
document.getElementById('again-btn').addEventListener('click', () => startMatch());
document.getElementById('help-btn').addEventListener('click', () =>
  document.getElementById('help-screen').classList.remove('hidden'));
document.getElementById('help-close').addEventListener('click', () =>
  document.getElementById('help-screen').classList.add('hidden'));
document.getElementById('sound-btn').addEventListener('click', (event) => {
  setMuted(!isMuted());
  event.target.textContent = isMuted() ? 'Sound off' : 'Sound on';
});
document.getElementById('bank-btn').addEventListener('click', () => {
  if (!busy && ui.selectedId) doAction('you', { kind: 'bank', cardId: ui.selectedId });
});
document.getElementById('pass-btn').addEventListener('click', () => {
  if (!busy && match.turn === 'you') doAction('you', { kind: 'pass' });
});
document.getElementById('hint-btn').addEventListener('click', showHint);

function showHint() {
  if (busy || match.phase !== 'play' || match.turn !== 'you') return;
  const best = hintForPlayer(match);
  if (!best) {
    setBanner('No affordable play — bank a card for ⚡.');
    return;
  }
  ui.selectedId = best.cardId;
  ui.hintId = best.cardId;
  ui.hintLane = best.lane;
  const card = match.hands.you.find((c) => c.id === best.cardId);
  const lane = match.lanes[best.lane];
  setBanner(`Hint: <span class="good">${cardTitle(card)}</span> into the ${suitOf({ suit: lane.lanternSuit }).name} Lantern (${lane.damage} ♥).`);
  refresh();
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'h') document.getElementById('help-screen').classList.toggle('hidden');
  if (key === 'm') document.getElementById('sound-btn').click();
  if (match.phase === 'title' && (key === 'enter' || key === ' ')) startMatch();
  if (busy || match.phase !== 'play' || match.turn !== 'you') return;
  const sorted = sortHand([...match.hands.you]);
  if (/^[1-9]$/.test(key)) {
    const card = sorted[Number(key) - 1];
    if (card) onCardClick(card.id);
  } else if (key === 'q') onLaneClick(0);
  else if (key === 'w') onLaneClick(1);
  else if (key === 'e') onLaneClick(2);
  else if (key === 'b' && ui.selectedId) doAction('you', { kind: 'bank', cardId: ui.selectedId });
  else if (key === ' ') { event.preventDefault(); doAction('you', { kind: 'pass' }); }
  else if (key === '?') showHint();
});

// ---- boot ----
renderTitleSuits();
refresh();
if (shot === 'title') {
  // Title overlay over a lit table.
  match.phase = 'play';
  refresh();
  match.phase = 'title';
} else if (shot === 'table') {
  showcaseTable();
} else if (shot === 'win') {
  showcaseEnd(true);
} else if (shot === 'loss') {
  showcaseEnd(false);
} else {
  setBanner('Light the lanterns when you are ready, Keeper.');
}
