// render.js — painting the table: keeper bars, hands, lanterns, overlays.
// Pure presentation; every rule lives in state.js and every choice in ai.js.

import { SUITS, cardCost, cardTitle, marginalPower, rankLabel, suitOf } from './cards.js';
import { MAX_LIFE, laneScore } from './state.js';

const $ = (id) => document.getElementById(id);

export function cardElement(card, options = {}) {
  const suit = suitOf(card);
  const el = document.createElement('div');
  el.className = 'card card-face';
  el.style.setProperty('--suit', suit.color);
  el.style.setProperty('--suit-deep', shade(suit.color));
  el.dataset.cardId = card.id;
  el.title = `${cardTitle(card)} · cost ${cardCost(card)} energy`;
  el.innerHTML = `
    <span class="cost">⚡${cardCost(card)}</span>
    <span class="corner tl"><span class="rank">${rankLabel(card.rank)}</span>
      <span class="glyph">${suit.glyph}</span></span>
    <span class="big-glyph">${suit.glyph}</span>
    <span class="card-name">${cardTitle(card)}</span>
    ${options.glow ? '<span class="glow-tag">glows here +4</span>' : ''}
    <span class="corner br"><span class="rank">${rankLabel(card.rank)}</span>
      <span class="glyph">${suit.glyph}</span></span>`;
  return el;
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - 70);
  const g = Math.max(0, ((n >> 8) & 255) - 70);
  const b = Math.max(0, (n & 255) - 70);
  return `rgb(${r},${g},${b})`;
}

export function cardBackElement() {
  const el = document.createElement('div');
  el.className = 'card card-back';
  el.textContent = '✦';
  return el;
}

function renderKeeperBar(match, side) {
  const prefix = side === 'you' ? 'your' : 'rival';
  $(`${prefix}-life`).textContent = `♥ ${Math.max(0, match.life[side])}`;
  $(`${prefix}-life-fill`).style.width =
    `${Math.max(0, Math.min(100, (match.life[side] / MAX_LIFE) * 100))}%`;
  $(`${prefix}-energy`).textContent = `⚡ ${match.energy[side]}`;
  $(`${prefix}-lanterns`).textContent = `Lanterns ${match.lanternsWon[side]}`;
}

export function renderHands(match, ui) {
  const rivalHand = $('rival-hand');
  rivalHand.innerHTML = '';
  match.hands.rival.forEach((card, index) => {
    const el = cardBackElement();
    el.style.setProperty('--tilt', `${(index - (match.hands.rival.length - 1) / 2) * 2.2}deg`);
    if (ui.dealt) {
      el.classList.add('dealt');
      el.style.setProperty('--delay', `${index * 0.06}s`);
    }
    rivalHand.append(el);
  });

  const yourHand = $('your-hand');
  yourHand.innerHTML = '';
  match.hands.you.forEach((card, index) => {
    const el = cardElement(card);
    el.style.setProperty('--tilt', `${(index - (match.hands.you.length - 1) / 2) * 2.4}deg`);
    if (ui.dealt) {
      el.classList.add('dealt');
      el.style.setProperty('--delay', `${0.15 + index * 0.06}s`);
    }
    if (ui.selectedId === card.id) el.classList.add('selected');
    if (ui.hintId === card.id) el.classList.add('hinted');
    if (match.energy.you < cardCost(card)) el.classList.add('unaffordable');
    el.addEventListener('click', () => ui.onCardClick(card.id));
    yourHand.append(el);
  });
}

function laneSideElement(match, laneIndex, side, label) {
  const lane = match.lanes[laneIndex];
  const foe = side === 'you' ? 'rival' : 'you';
  const mine = laneScore(match, laneIndex, side);
  const theirs = laneScore(match, laneIndex, foe);
  const wrap = document.createElement('div');
  wrap.className = 'lane-side';
  if (mine.power > theirs.power) wrap.classList.add('leading');
  if (mine.power < theirs.power) wrap.classList.add('trailing');

  const head = document.createElement('div');
  head.className = 'side-label';
  head.innerHTML = `<span>${label}</span><span class="power">${mine.power}</span>`;
  wrap.append(head);

  const cards = document.createElement('div');
  cards.className = 'lane-cards';
  for (const card of lane[side]) {
    const el = cardElement(card, { glow: card.suit === lane.lanternSuit });
    if (ui_lastPlayed(match) === card.id) el.classList.add('played-flip');
    cards.append(el);
  }
  for (let slot = lane[side].length; slot < 3; slot += 1) {
    const empty = document.createElement('div');
    empty.className = 'empty-slot';
    empty.textContent = '·';
    cards.append(empty);
  }
  wrap.append(cards);

  const notes = document.createElement('div');
  notes.className = 'combo-notes';
  notes.textContent = mine.notes.join(' · ');
  wrap.append(notes);
  return wrap;
}

// The render layer remembers the freshest card so it can flip in once.
let lastPlayedId = null;
export function markPlayed(cardId) {
  lastPlayedId = cardId;
}
function ui_lastPlayed() {
  return lastPlayedId;
}

export function renderTable(match, ui) {
  const table = $('table');
  table.innerHTML = '';
  const selected = match.hands.you.find((card) => card.id === ui.selectedId);

  match.lanes.forEach((lane, index) => {
    const suit = SUITS.find((s) => s.id === lane.lanternSuit);
    const el = document.createElement('article');
    el.className = 'lane';
    el.style.setProperty('--lane-color', suit.color);
    el.style.setProperty('--lane-glow', `${suit.color}40`);
    const settlement = match.lastSettlement?.[index];
    if (match.phase === 'settle' || match.phase === 'over') {
      if (settlement?.winner === 'you') el.classList.add('won-you');
      if (settlement?.winner === 'rival') el.classList.add('won-rival');
    }
    const canTarget = selected && match.turn === 'you' && match.phase === 'play'
      && lane.you.length < 3 && match.energy.you >= cardCost(selected);
    if (canTarget) el.classList.add('targetable');
    if (ui.hintLane === index) el.classList.add('hinted');

    const head = document.createElement('div');
    head.className = 'lantern-head';
    head.innerHTML = `
      <span class="lantern-flame" aria-hidden="true">🔥</span>
      <span class="lantern-name" style="color:${suit.color}">
        <span class="glyph">${suit.glyph}</span>${suit.name} Lantern</span>
      <span class="lantern-damage">${lane.damage} ♥ damage</span>`;
    el.append(head);
    el.append(laneSideElement(match, index, 'rival', 'Rival'));
    el.append(laneSideElement(match, index, 'you', 'You'));

    const preview = document.createElement('div');
    preview.className = 'lane-preview';
    if (canTarget) {
      const gained = marginalPower(lane.you, selected, lane.lanternSuit);
      const glow = selected.suit === lane.lanternSuit ? ' · suit glow +4' : '';
      preview.textContent = `Play here: +${gained} power${glow} · cost ⚡${cardCost(selected)}`;
    } else if (settlement && (match.phase === 'settle' || match.phase === 'over')) {
      preview.textContent = settlement.winner
        ? `${settlement.winner === 'you' ? 'You take' : 'Rival takes'} this lantern · ${settlement.damage} ♥`
        : 'Tied — both keepers heal 1 ♥';
      preview.style.color = settlement.winner === 'rival' ? '#ff9db1' : '#8dffb0';
    }
    el.append(preview);
    el.addEventListener('click', () => ui.onLaneClick(index));
    table.append(el);
  });
}

export function renderAll(match, ui) {
  $('round-label').textContent = `Round ${match.round} of 6`;
  $('deck-label').textContent = `Deck ${match.deck.length}`;
  renderKeeperBar(match, 'you');
  renderKeeperBar(match, 'rival');
  renderHands(match, ui);
  renderTable(match, ui);
  $('log').textContent = match.log.slice(-3).join('   ·   ');
  const yourTurn = match.phase === 'play' && match.turn === 'you';
  $('bank-btn').disabled = !yourTurn || !ui.selectedId;
  $('pass-btn').disabled = !yourTurn;
  $('hint-btn').disabled = !yourTurn;
  $('turn-label').textContent = turnText(match, ui);
  $('your-mood').textContent = yourTurn
    ? (ui.selectedId ? 'now choose a lantern — or bank it' : 'pick a card, then a lantern')
    : 'waiting on the rival…';
  $('rival-mood').textContent = match.phase === 'play' && match.turn === 'rival'
    ? 'the rival is choosing…'
    : 'watching your hand…';
}

function turnText(match, ui) {
  if (match.phase === 'title') return 'Light the lanterns to begin';
  if (match.phase === 'settle') return 'The lanterns settle…';
  if (match.phase === 'over') return match.winner === 'you' ? 'The ledger is yours' : 'The rival keeps the ledger';
  const left = 6 - match.actions.you;
  return match.turn === 'you'
    ? `Your turn · ${left} action${left === 1 ? '' : 's'} left this round`
    : 'Rival turn…';
}

export function setBanner(html) {
  $('banner').innerHTML = html;
}

export function floatText(text, color, xRatio = 0.5, yRatio = 0.42) {
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.color = color;
  el.style.left = `${xRatio * window.innerWidth - 40}px`;
  el.style.top = `${yRatio * window.innerHeight}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 1600);
}

export function renderTitleSuits() {
  $('title-suits').innerHTML = SUITS.map((suit) =>
    `<span class="suit-chip" style="--suit:${suit.color}"><b>${suit.glyph}</b> ${suit.name} — ${suit.motto}</span>`,
  ).join('');
}

export function renderEndScreen(match) {
  const won = match.winner === 'you';
  $('end-kicker').textContent = won ? 'Every flame bows to you' : 'The flames go dark';
  $('end-title').textContent = won ? 'Victory ✦' : 'Defeat ☾';
  $('end-story').textContent = won
    ? `The Rival Keeper sets down their pen. Your lanterns burned truer — ${Math.max(0, match.life.you)} ♥ still glowing against their ${Math.max(0, match.life.rival)} ♥.`
    : `The rival closes the ledger on your name. You end at ${Math.max(0, match.life.you)} ♥ to their ${Math.max(0, match.life.rival)} ♥ — bank earlier, and save a sovereign for the 9-damage flame.`;
  $('end-stats').innerHTML = `
    <span class="stat-box"><b>${match.lanternsWon.you}</b>lanterns you won</span>
    <span class="stat-box"><b>${match.lanternsWon.rival}</b>lanterns rival won</span>
    <span class="stat-box"><b>${match.round}</b>rounds played</span>
    <span class="stat-box"><b>${Math.max(0, match.life.you)} ♥</b>your final life</span>`;
  $('end-screen').classList.remove('hidden');
}

export function launchConfetti() {
  const canvas = $('confetti');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#ff7a3c', '#38b6ff', '#4ade80', '#ffc93c', '#ffe9bb'];
  const pieces = Array.from({ length: 170 }, (_, i) => ({
    x: Math.random() * canvas.width,
    y: -30 - Math.random() * canvas.height * 0.4,
    w: 6 + Math.random() * 7,
    h: 9 + Math.random() * 10,
    vy: 2 + Math.random() * 3.4,
    vx: (Math.random() - 0.5) * 1.6,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.22,
    color: colors[i % colors.length],
  }));
  const started = performance.now();
  function frame(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const piece of pieces) {
      piece.y += piece.vy;
      piece.x += piece.vx;
      piece.rot += piece.vr;
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rot);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
      ctx.restore();
    }
    if (now - started < 3400) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(frame);
}
