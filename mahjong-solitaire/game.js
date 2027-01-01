const F = ['🀄', '🀅', '🀆', '🀀', '🀁', '🀂', '🀃', '🀇', '🀈', '🀉', '🀐', '🀑', '🀒', '🀙', '🀚', '🀛', '🀢', '🀥'];
const CFG = {
  easy: { cols: 5.5, rows: 3.5, mult: 1 },
  normal: { cols: 7, rows: 4.5, mult: 1.5 },
  hard: { cols: 7, rows: 5.5, mult: 2 },
};
const MAX_EFFECTS = 64;


const board = document.querySelector('#board');
const effectLayer = document.querySelector('#effect-layer');
const confetti = document.querySelector('#confetti');
const msg = document.querySelector('#message');
const titleScreen = document.querySelector('#title-screen');
const gameScreen = document.querySelector('.game-shell');
const options = document.querySelector('#options');
const levelButtons = document.querySelectorAll('#levels button');
const soundButton = document.querySelector('#sound');
const restartDialog = document.querySelector('#restart-dialog');
const clearDialog = document.querySelector('#dialog');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

let tiles = [];
let selected = null;
let history = [];
let score = 0;
let seconds = 0;
let timer = 0;
let started = false;
let locked = false;
let combo = 0;

let totalTiles = 0;
let audioContext = null;
let lastLevel = readSetting('mahjong-level');
let level = lastLevel || 'easy';
let feedbackOn = readSetting('mahjong-feedback') === 'on';

if (!Object.hasOwn(CFG, level)) level = 'easy';


const $ = selector => document.querySelector(selector);
const scenes = ['桜の庭園', '紅葉の五重塔', '雪の温泉街', '夏の海', '月夜の竹林', '錦鯉の池'];
let scene, treasure, peak, round = 0;
let progress = {};
function readSetting(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeSetting(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
try { progress = JSON.parse(readSetting('mahjong-album')) || {}; } catch {}
if (typeof progress !== 'object' || Array.isArray(progress)) progress = {};
progress.count = Number.isInteger(progress.count) && progress.count >= 0 ? progress.count : 0;
function paint(node, i) {
  node.style.backgroundPosition = (i % 3 * 50) + '% ' + Math.floor(i / 3) * 100 + '%';
}
function albumCount() {
  $('#album').textContent = '風景帳 ' + Math.min(6, progress.count) + ' / 6';
}
function preview(i) {
  paint($('#preview'), i);
  $('#caption').textContent = scenes[i];
}
$('#album').onclick = () => {
  if (locked) return;
  $('#pictures').replaceChildren();
  $('#preview').hidden = !progress.count;
  if (progress.count) preview((progress.count - 1) % 6);
  else $('#caption').textContent = '全部消すと、ここに絵が残ります。';
  scenes.forEach((name, i) => {
    const b = document.createElement('button');
    b.disabled = i >= progress.count;
    if (b.disabled) b.textContent = '？';
    else { b.className = 'painting'; paint(b, i); b.setAttribute('aria-label', name); b.onclick = () => preview(i); }
    $('#pictures').append(b);
  });
  const r = progress[level];
  $('#best').textContent = r ? levelName() + ' の記録　' + r.score.toLocaleString() + '点・' + r.time + '秒・' + r.peak + 'コンボ' : '';
  $('#gallery').showModal();
};
const ranking = $('#ranking');
const rankButtons = document.querySelectorAll('#rank-levels button');
const rankDate = new Intl.DateTimeFormat('ja-JP', {year:'numeric', month:'2-digit', day:'2-digit'});

function scoresFor(difficulty) {
  const best = progress[difficulty];
  if (Array.isArray(best?.top)) return best.top;
  // Earlier versions saved only the best score, without its date.
  return Number.isSafeInteger(best?.score) && best.score > 0 ? [{score:best.score, date:null}] : [];
}

function rankOf(rows, points) {
  return rows.findIndex(row => row.score === points) + 1;
}

function showScores(difficulty) {
  for (const button of rankButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.rank === difficulty));
  }
  const rows = scoresFor(difficulty);
  const body = $('#rank-rows');
  body.replaceChildren();
  for (const entry of rows) {
    const row = body.insertRow();
    const place = rankOf(rows, entry.score);
    row.dataset.place = place;
    row.insertCell().textContent = place + '位';
    row.insertCell().textContent = entry.score.toLocaleString('ja-JP') + '点';
    row.insertCell().textContent = entry.date || '―';
  }
  $('#rank-empty').hidden = rows.length > 0;
  $('#rank-list').scrollTop = 0;
}

$('#ranking-open').onclick = () => {
  if (locked) return;
  showScores(level);
  ranking.showModal();
};
for (const button of rankButtons) button.onclick = () => showScores(button.dataset.rank);
$('#ranking-close').onclick = () => ranking.close();

function clearHints() {
  board.querySelectorAll('.hint').forEach(b => b.classList.remove('hint'));
}
function paused() { return options.open || ranking.open || !titleScreen.hidden || document.hidden || $('#gallery').open || !restartDialog.hidden; }
document.addEventListener('click', event => {
  const tapped = event.target.closest('.tile.hint');
  const partner = tapped && [...board.querySelectorAll('.hint')].find(t => t !== tapped);
  clearHints();
  // Keep the second tile easy to find after the first tap rerenders the board.
  if (partner) setTimeout(() => {
    if (!locked && selected === Number(tapped.dataset.id)) {
      board.querySelector('[data-id="' + partner.dataset.id + '"]')?.classList.add('hint');
    }
  });
}, true);
document.addEventListener('visibilitychange', clearHints);
$('#gallery').onclose = clearHints;


function shuffle(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function positions() {
  const {cols, rows} = CFG[level];
  board.dataset.cols = cols;
  board.dataset.rows = rows;
  const result = [];
  // Origins are in half tiles, dimensions in whole tiles. Reflect the entire
  // structure together so the supports and gaps stay aligned.
  const flipX = Math.random() < .5;
  const flipY = Math.random() < .5;
  function block(z, x2, y2, width, height) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x2 + 2*x, v = y2 + 2*y;
        result.push({x2:flipX ? 2*cols-2-u : u, y2:flipY ? 2*rows-2-v : v, z});
      }
    }
  }
  // Stagger rows by half a tile to keep the footprint compact.
  if (level === 'easy') {
    // Stairs: 14 + 12 + 6 + 4.
    block(0, 1, 0, 4, 1);
    block(0, 0, 2, 5, 2);
    block(1, 3, 1, 4, 3);
    block(2, 2, 2, 3, 2);
    block(3, 3, Math.random() < .5 ? 1 : 3, 2, 2);
  } else if (level === 'normal') {
    // Bridge: 26 + 24 + 12 + 8 + 2.
    block(0, 1, 0, 6, 1);
    block(0, 0, 2, 7, 2);
    block(0, 1, 6, 6, 1);
    block(1, 0, 1, 3, 4);
    block(1, 8, 1, 3, 4);
    const deck = Math.random() < .5 ? 2 : 3;
    block(2, 1, deck, 6, 2);
    block(3, 3, deck+1, 4, 2);
    block(4, 5, deck+2, 2, 1);
  } else {
    // Crossing ridges: 32 + 30 + 20 + 10 + 8 + 6 + 2.
    block(0, 1, 0, 6, 1);
    block(0, 0, 2, 7, 3);
    block(0, 1, 8, 5, 1);
    block(1, 0, 0, 6, 5);
    block(2, 3, 1, 4, 5);
    const bar = Math.random() < .5 ? 3 : 5;
    block(3, 2, bar, 5, 2);
    block(4, 3, bar-1, 4, 2);
    block(5, 4, bar, 3, 2);
    block(6, 5, bar+1, 2, 1);
  }
  return result;
}

function overlap(a, b) {
  return a.x2 < b.x2 + 2 && a.x2 + 2 > b.x2 && a.y2 < b.y2 + 2 && a.y2 + 2 > b.y2;
}

function free(tile, list = tiles) {
  if (!tile.active) return false;
  const active = list.filter(other => other.active && other.id !== tile.id);
  const above = active.some(other => other.z > tile.z && overlap(tile, other));
  const vertical = other => tile.y2 < other.y2 + 2 && tile.y2 + 2 > other.y2;
  const left = active.some(other => other.z === tile.z && vertical(other) && other.x2 < tile.x2 && other.x2 + 2 >= tile.x2);
  const right = active.some(other => other.z === tile.z && vertical(other) && other.x2 > tile.x2 && tile.x2 + 2 >= other.x2);
  return !above && (!left || !right);
}

function assign(list, faces = F) {
  const simulation = list.map(tile => ({ ...tile, active: true }));
  const pairs = [];
  while (simulation.some(tile => tile.active)) {
    const candidates = shuffle(simulation.filter(tile => free(tile, simulation)));
    if (candidates.length < 2) return false;
    candidates[0].active = false;
    candidates[1].active = false;
    pairs.push([candidates[0].id, candidates[1].id]);
  }
  shuffle(pairs).forEach((pair, index) => pair.forEach(id => {
    list.find(tile => tile.id === id).face = faces[index % faces.length];
  }));
  return pairs;
}

// Draw the face itself so a platform emoji font cannot add a second tiny tile.
const labels = ['中','發','白','東','南','西','北','1萬','2萬','3萬','竹の1','竹の2','竹の3','丸の1','丸の2','丸の3','梅','菊'];
function faceLabel(face) { return labels[F.indexOf(face)]; }

function picture(face) {
  const i = F.indexOf(face);
  const ink = ['#ab1022','#006042','#123667','#101f36'];
  let color = ink[Math.min(i,3)];
  let art;
  const glyph = (value,y,size) => `<text x="32" y="${y}" font-size="${size}" text-anchor="middle" stroke="currentColor" stroke-width="1.2">${value}</text>`;
  if (i < 7) {
    art = glyph(labels[i],56,53);
  } else if (i < 16) {
    const suit = Math.floor((i-7)/3);
    color = ink[suit];
    art = glyph(1+(i-7)%3,suit === 0 ? 44 : 48, suit === 0 ? 52 : 56);
    art += [
      '<text x="32" y="73" font-size="29" font-weight="700" text-anchor="middle">萬</text>',
      '<path d="M16 55h8v7h-8zM16 64h8v9h-8zM28 51h8v11h-8zM28 64h8v9h-8zM40 55h8v7h-8zM40 64h8v9h-8z"/>',
      '<circle cx="32" cy="63" r="11"/><circle cx="32" cy="63" r="5" fill="white"/><circle cx="32" cy="63" r="2.6" fill="#ae1228"/>'
    ][suit];
  } else {
    const plum = i === 16;
    color = plum ? '#9b134e' : '#45268c';
    const petals = plum ? 5 : 12;
    art = Array.from({length:petals}, (_,n) =>
      `<ellipse cx="32" cy="20" rx="${plum ? 12 : 4}" ry="14" transform="rotate(${360*n/petals} 32 38)"/>`).join('')
      + '<circle cx="32" cy="38" r="9" fill="#ffca3e" stroke="white" stroke-width="3"/>';
  }
  return `<svg viewBox="0 0 64 76" fill="currentColor" style="color:${color}" aria-hidden="true">${art}</svg>`;
}

function activeTiles() {
  return tiles.filter(tile => tile.active);
}

function availablePairs() {
  const groups = new Map();
  activeTiles().filter(tile => free(tile)).forEach(tile => groups.set(tile.face, (groups.get(tile.face) || 0) + 1));
  return [...groups.values()].reduce((sum, count) => sum + Math.floor(count / 2), 0);
}

let messageTimer;
function setMessage(text, tone = '') {
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    if (selected === null && !board.classList.contains('stuck')) msg.textContent = '';
  }, 2600);
  msg.textContent = text;
  if (tone) msg.dataset.tone = tone;
  else delete msg.dataset.tone;
}

function updateSoundButton() {
  soundButton.setAttribute('aria-pressed', String(feedbackOn));
  soundButton.querySelector('span').textContent = feedbackOn ? '🔊' : '🔇';
  soundButton.title = feedbackOn ? '効果音と振動：オン' : '効果音と振動：オフ';
}

function ensureAudio() {
  if (!feedbackOn) return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  if (!audioContext) audioContext = new AudioContext();
  if (audioContext.state === 'suspended') audioContext.resume();
  return audioContext;
}

function tone(frequency, duration = .07, type = 'sine', volume = .025, delay = 0) {
  const audio = ensureAudio();
  if (!audio) return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const startAt = audio.currentTime + delay;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  gain.gain.setValueAtTime(.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + .008);
  gain.gain.exponentialRampToValueAtTime(.0001, startAt + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + .02);
}

function playSound(kind, value = 1) {
  if (!feedbackOn) return;
  if (kind === 'select') tone(420, .045, 'sine', .018);
  if (kind === 'invalid') tone(155, .09, 'triangle', .018);
  if (kind === 'mismatch') { tone(260, .07, 'triangle', .018); tone(215, .09, 'triangle', .014, .06); }
  if (kind === 'match') {
    const base = Math.min(790, 480 + value * 55);
    tone(base, .1, 'sine', .03);
    tone(base * 1.5, .13, 'sine', .022, .055);
    if (value >= 3) tone(base * 2, .16, 'sine', .014, .11);
  }
  if (kind === 'reveal') tone(690, .09, 'sine', .014);
  if (kind === 'shuffle') { tone(280, .08, 'triangle', .018); tone(360, .1, 'triangle', .016, .08); }
  if (kind === 'undo') tone(330, .08, 'sine', .016);
  if (kind === 'clear') {
    [523, 659, 784, 1047].forEach((frequency, index) => tone(frequency, .28, 'sine', .026, index * .09));
  }
}

function vibrate(pattern) {
  if (feedbackOn && !reduceMotion.matches && navigator.vibrate) navigator.vibrate(pattern);
}

const sharedTools = [$('#type-size'), soundButton, $('#album'), $('#ranking-open')];
function levelName() {
  const button = $('#levels [data-level="' + level + '"]');
  return button.querySelector('strong').textContent + '・' + button.querySelector('span').textContent;
}

function showTitle(focusHeading = true) {
  clearInterval(timer);
  resetGlow();
  stopClimb();
  round++;
  locked = started = false;
  selected = null;
  tiles = [];
  history = [];
  seconds = 0;
  board.querySelectorAll('.tile').forEach(node => node.remove());
  gameScreen.hidden = true;
  gameScreen.inert = false;
  restartDialog.hidden = clearDialog.hidden = true;
  titleScreen.hidden = false;
  $('#title-tools').append(...sharedTools);
  albumCount();
  for (const button of levelButtons) {
    button.querySelector('small')?.remove();
    if (button.dataset.level === lastLevel) {
      const tag = document.createElement('small');
      tag.textContent = '前回';
      button.append(tag);
    }
  }
  if (focusHeading) $('#level-heading').focus({preventScroll:true});
  window.scrollTo(0,0);
}

// Precompute blockers once per shape. Trials only change which tiles remain.
function blockers(list) {
  const graph = list.map(t => {
    const above = [], left = [], right = [];
    for (const u of list) {
      if (u.z > t.z && overlap(t, u)) above.push(u.id);
      if (u.z === t.z && Math.abs(u.y2 - t.y2) < 2) {
        if (u.x2 === t.x2 - 2) left.push(u.id);
        if (u.x2 === t.x2 + 2) right.push(u.id);
      }
    }
    return {above, left, right, holds:[]};
  });
  graph.forEach(({above,left,right},id) => {
    for (const blocker of [...above,...left,...right]) graph[blocker].holds.push(id);
  });
  return graph;
}

function openTiles(graph, removed, out) {
  out.length = 0;
  const present = id => !removed[id];
  for (let id = 0; id < graph.length; id++) {
    if (removed[id]) continue;
    const {above, left, right} = graph[id];
    if (!above.some(present) && (!left.some(present) || !right.some(present))) out.push(id);
  }
}

// Build the solution before assigning faces. Prefer linking separated stacks,
// especially a tile holding down several others and a distant lower partner.
function planRoute(list, graph, supports, strength) {
  const removed = new Uint8Array(list.length);
  const open = [], route = [];
  while (route.length * 2 < list.length) {
    openTiles(graph, removed, open);
    if (open.length < 2) return null;
    // The compact base has fewer tiles to link with the upper ridges.
    const upper = level === 'hard' && Math.random() < .6 ? open.filter(id => list[id].z > 0) : [];
    const pool = upper.length ? upper : open;
    const a = pool[Math.floor(Math.random()*pool.length)];
    const first = list[a];
    let b, best = -1;
    for (const id of open) {
      if (id === a) continue;
      const other = list[id];
      const distance = Math.abs(first.x2 - other.x2) + Math.abs(first.y2 - other.y2);
      const link = (first.z === 0 && supports[id] >= 2) || (other.z === 0 && supports[a] >= 2);
      const distant = level === 'hard' && distance >= 6 && (first.z === 0) !== (other.z === 0);
      const weight = Math.random() + strength * (distance / 24 + (link ? .35 : 0) + (distant ? 1.1 : 0));
      if (weight > best) { best = weight; b = id; }
    }
    route.push([a,b]);
    removed[a] = removed[b] = 1;
  }
  return route;
}

// At step i, A/B and a later tile C are free, but A covers D.
// Matching A/B leaves the solution intact. Matching B/C can strand A/D.
// Assign whole pairs together so the face counts and the solution never change.
function arrangeFaces(graph, route, limit) {
  const kinds = shuffle(F.map((_, i) => i));
  const deck = shuffle(route.map((_,i) => kinds[i % (level === 'easy' ? 12 : F.length)]));
  const step = new Uint8Array(graph.length);
  route.forEach(([a,b], i) => { step[a] = step[b] = i; });
  const after = ids => ids.reduce((last,id) => Math.max(last, step[id]+1), 0);
  const ready = graph.map(g => Math.max(after(g.above), Math.min(after(g.left), after(g.right))));
  const used = new Set();
  for (let j = route.length-1; j > 0 && used.size < limit; j--) {
    for (const d of route[j]) {
      const c = route[j].find(id => id !== d);
      const choices = graph[d].above.map(id => step[id]).filter(i =>
        i >= ready[c] && !used.has(deck[i]) && !used.has(deck[j]));
      if (!choices.length) continue;
      const i = choices[Math.floor(Math.random()*choices.length)];
      // Move the latest duplicate, leaving any third pair as early as possible.
      let same = deck.length-1;
      while (same >= 0 && (same === i || deck[same] !== deck[i])) same--;
      if (same < 0) continue;
      [deck[j],deck[same]] = [deck[same],deck[j]];
      used.add(deck[i]);
      break;
    }
  }
  const faces = new Uint8Array(graph.length);
  route.forEach(([a,b],i) => { faces[a] = faces[b] = deck[i]; });
  return {faces, linked:used.size};
}

// Only tiles directly blocked by a or b can open after that move.
function gainForPair(graph, removed, available, a, b) {
  removed[a] = removed[b] = 1;
  const present = id => !removed[id];
  let gain = 0;
  for (const blocker of [a,b]) {
    for (const id of graph[blocker].holds) {
      if (removed[id] || available[id]) continue;
      if (blocker === b && graph[a].holds.includes(id)) continue;
      const {above,left,right} = graph[id];
      if (!above.some(present) && (!left.some(present) || !right.some(present))) gain++;
    }
  }
  removed[a] = removed[b] = 0;
  return gain;
}

// Replay the solution, or simulate random or maximum-opening play.
function trial(graph, faces, route, greedy = false) {
  const available = new Uint8Array(graph.length);
  const removed = new Uint8Array(graph.length);
  const open = [], groups = Array.from({length:F.length}, () => []);
  let forced = 0, opening = 0;
  for (let step = 0; step < graph.length / 2; step++) {
    openTiles(graph, removed, open);
    for (const group of groups) group.length = 0;
    let choices = 0, combinations = 0, best = -1, a, b;
    if (greedy) for (const id of open) available[id] = 1;
    for (const id of open) {
      const group = groups[faces[id]];
      combinations += group.length;
      if (group.length % 2) choices++;
      if (!route) {
        for (const other of group) {
          // Random tie-breaking never outweighs one extra opening.
          const value = Math.random() + (greedy ? gainForPair(graph, removed, available, other, id) : 0);
          if (value > best) { best = value; a = other; b = id; }
        }
      }
      group.push(id);
    }
    if (!choices) return null;
    if (!step) opening = choices;
    if (combinations === 1) forced++;
    if (route) [a,b] = route[step];
    removed[a] = removed[b] = 1;
  }
  return {opening, forced};
}

const difficulty = {
  easy:   {strength:.15, trials:4, target:2.6, randomTarget:2, late:5, links:2},
  normal: {strength:.55, trials:4, target:.3, randomTarget:0, late:9, links:2},
  hard:   {strength:.9, trials:7, target:0, randomTarget:0, late:12, links:6},
};

function selectDeal(list) {
  const {strength, trials, target, randomTarget, late, links} = difficulty[level];
  const graph = blockers(list);
  const supports = new Uint8Array(list.length);
  for (const {above} of graph) for (const id of above) supports[id]++;
  // Prefer the target number of greedy wins, avoid forced runs and
  // keep tiles covering each other in the final 18 tiles of the solution.
  let best = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const route = planRoute(list, graph, supports, strength);
    if (!route) continue;
    const {faces, linked} = arrangeFaces(graph, route, links);
    const stats = trial(graph, faces, route);
    if (stats.opening < 2) continue;
    const end = new Set(route.slice(-9).flat());
    let stacked = 0;
    for (const id of end) if (graph[id].above.some(u => end.has(u))) stacked++;
    let wins = 0, randomWins = 0;
    for (let i = 0; i < trials; i++) {
      if (trial(graph, faces, null, true)) wins++;
      if (i < 3 && trial(graph, faces)) randomWins++;
    }
    const loss = Math.abs(wins-target) + Math.abs(randomWins-randomTarget)*.3
      + Math.max(0, links-linked)*.3
      + Math.max(0, stats.forced/route.length-.22)*20
      + Math.max(0, late-stacked)*.5;
    if (!best || loss < best.loss) best = {loss, route, faces};
    if (loss === 0 || (attempt >= 3 && best && best.loss <= .5)) break;
  }
  return best;
}

function dealMountain() {
  let best;
  do {
    tiles = positions().map((position, id) => ({...position, id, active:true}));
    best = selectDeal(tiles);
  } while (!best);
  for (const t of tiles) t.face = F[best.faces[t.id]];
  setFaceUpTiles(tiles);
  return best.route;
}

// Draw once per deal or shuffle. A legal move is always visible, even if
// a partially cleared stack already has more than half its upper tiles free.
function setFaceUpTiles(remaining) {
  const hidden = [];
  let upper = 0, visible = 0;
  for (const tile of remaining) {
    tile.wasFree = free(tile, remaining);
    tile.faceUp = tile.z === 0 || tile.wasFree;
    if (!tile.z) continue;
    upper++;
    if (tile.faceUp) visible++;
    else hidden.push(tile);
  }
  const extra = Math.max(0, Math.ceil(upper / 2) - visible);
  for (const tile of shuffle(hidden).slice(0, extra)) tile.faceUp = true;
}

function newGame() {
  titleScreen.hidden = true;
  gameScreen.hidden = false;
  gameScreen.inert = false;
  $('#game-tools').append($('#type-size'), soundButton);
  $('.setup-card').append($('#album'), $('#ranking-open'));
  $('#level-name').textContent = levelName();
  $('.rules').open = false;
  window.scrollTo(0,0);
  resetGlow();
  stopClimb();
  round++;
  clearHints();
  albumCount();
  scene = progress.count % scenes.length;
  paint($('#view'), scene);
  peak = 0;

  clearInterval(timer);

  dealMountain();
  treasure = shuffle([...new Set(tiles.map(t => t.face))])[0];
  selected = null;
  history = [];
  score = 0;
  seconds = 0;
  combo = 0;
  started = false;
  locked = false;
  totalTiles = tiles.length;
  clearDialog.hidden = true;
  restartDialog.hidden = true;
  effectLayer.replaceChildren();
  confetti.replaceChildren();
  $('#blossoms').replaceChildren();
  const boardNumber = Math.floor(100000 + Math.random() * 900000);
  document.querySelector('#board-id').textContent = `山 #${boardNumber}`;

  board.classList.remove('endgame', 'shuffling');
  setMessage('同じ絵を2枚選ぼう');
  render();
  board.focus({preventScroll:true});
}

function render() {
  const focused = document.activeElement?.dataset.id;
  board.querySelectorAll('.tile').forEach(element => element.remove());
  const cols = Number(board.dataset.cols);
  const rows = Number(board.dataset.rows);
  // Rotate the positions in CSS only. Game coordinates and legal moves stay unchanged.
  const tileWidth = 98 / cols;
  const tileHeight = 98 / rows;
  board.style.setProperty('--w', tileWidth + '%');
  board.style.setProperty('--h', tileHeight + '%');
  const revealedElements = [];
  let revealIndex = 0;

  activeTiles().forEach(tile => {
    const available = free(tile);
    const opened = available && !tile.wasFree;
    const reveal = available && !tile.faceUp;
    tile.wasFree = available;
    if (available) tile.faceUp = true;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = tile.id;
    button.dataset.layer = tile.z;
    button.className = `tile ${available ? 'free' : 'blocked'}${selected === tile.id ? ' selected' : ''}${reveal ? ' reveal' : ''}`;
    if (!available && tile.faceUp) button.classList.add('preview-face');
    if (available && tile.face === treasure) button.classList.add('gold');
    button.style.setProperty('--x', (1 + tile.x2 * tileWidth / 2) + '%');
    button.style.setProperty('--y', (1 + tile.y2 * tileHeight / 2) + '%');
    button.style.setProperty('--z', 10 + tile.z * 20 + tile.y2);
    button.style.setProperty('--side-depth', `${4 + tile.z * .8}px`);
    button.style.setProperty('--shadow-y', `${8 + tile.z * 1.5}px`);
    button.style.setProperty('--shadow-blur', `${7 + tile.z}px`);
    button.style.setProperty('--shuffle-order', Math.floor(Math.random() * 8));
    if (reveal) button.style.setProperty('--reveal-delay', `${Math.min(revealIndex++, 8) * 38}ms`);
    button.setAttribute('aria-pressed', String(selected === tile.id));
    const description = tile.faceUp ? faceLabel(tile.face) : '裏向き牌';
    button.setAttribute('aria-label', available
      ? `取得可能な${description}${tile.face === treasure ? '、宝牌で得点3倍' : ''}`
      : `取得不可の${description}、${tile.z + 1}層目`);
    button.innerHTML = tile.faceUp
      ? `<span class="face" aria-hidden="true">${picture(tile.face)}${selected === tile.id ? '<i class="selection-mark">✓</i>' : ''}</span>`
      : '<span class="face back" aria-hidden="true"></span>';
    button.onclick = () => choose(tile, button);
    board.append(button);
    if (opened) revealedElements.push(button);
  });

  const sample = $('#sample');
  sample.hidden = selected === null;
  sample.innerHTML = selected === null ? '' : picture(tiles[selected].face);
  if (focused !== undefined) {
    const next = board.querySelector('[data-id="' + focused + '"]') || board.querySelector('.free');
    next?.focus({preventScroll:true});
  }
  updateHUD();
  if (revealedElements.length && started) {
    revealedElements.slice(0, 8).forEach((element, index) => {
      setTimeout(() => revealWave(element), reduceMotion.matches ? 0 : index * 38);
    });
    playSound('reveal');
  }
}

function updateScore() {
  const points = score.toLocaleString('ja-JP');
  if ($('#total-score').textContent !== points + '点') {
    $('#total-score').textContent = points + '点';
    $('#score').textContent = points;
  }
}

function updateHUD() {
  const remaining = activeTiles().length;
  document.querySelector('#remaining').textContent = remaining;
  const pairs = availablePairs();
  $('#pairs').textContent = pairs;
  const stuck = remaining > 0 && pairs === 0;
  board.classList.toggle('stuck', stuck);
  $('#hint').hidden = stuck;
  $('#rescue').hidden = !stuck;
  if (stuck) setMessage('手詰まりです', 'notice');
  $('#view').style.opacity = remaining ? 0 : 1;
  updateScore();
  document.querySelector('#progress-bar').style.width = `${totalTiles ? (totalTiles - remaining) / totalTiles * 100 : 0}%`;
  document.querySelector('#undo').disabled = !history.length || locked;
  board.classList.toggle('endgame', remaining > 0 && remaining <= 12);
  showTime();
}

function showTime() {
  document.querySelector('#time').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function start() {
  if (started) return;
  started = true;
  timer = setInterval(() => {
    if (paused()) return;
    seconds++;
    showTime();
  }, 1000);
}

function choose(tile, element) {
  if (locked) return;
  if (board.classList.contains("stuck")) return updateHUD();
  if (!free(tile)) {
    element.classList.add('invalid');
    setMessage('ふさがれています', 'notice');
    playSound('invalid');
    setTimeout(() => element.classList.remove('invalid'), 340);
    return;
  }

  start();
  if (selected === null) {
    selected = tile.id;
    setMessage('「' + faceLabel(tile.face) + '」をもう1枚');
    playSound('select');
    render();
    return;
  }

  const first = tiles.find(item => item.id === selected);
  if (first.id === tile.id) {
    selected = null;
    setMessage('');
    playSound('select');
    render();
    return;
  }

  if (first.face !== tile.face) {
    selected = tile.id;
    setMessage('「' + faceLabel(tile.face) + '」をもう1枚', 'notice');
    playSound('mismatch');
    render();
    const fresh = board.querySelector(`[data-id="${tile.id}"]`);
    fresh?.classList.add('mismatch');
    return;
  }

  locked = true;
  history.push({ tiles: tiles.map(t => ({ ...t })), score, combo, peak });
  const gold = tile.face === treasure;
  const final = activeTiles().length === 2;
  const currentRound = round;

  combo++;
  peak = Math.max(combo, peak);
  const gain = Math.round(100 * combo * CFG[level].mult * (gold ? 3 : 1));
  score += gain;
  selected = null;
  const pair = [first, tile].map(item => board.querySelector(`[data-id="${item.id}"]`));
  pair.forEach((node, index) => {
    const a = relativeCenter(node), b = relativeCenter(pair[1-index]);
    node.style.setProperty('--dx', (b.x-a.x)/2+'px');
    node.style.setProperty('--dy', (b.y-a.y)/2+'px');
    node.classList.add('matched');
    node.style.setProperty('--vanish-rotate', `${index ? 7 : -7}deg`);
  });
  showMatchEffects(pair, final ? 6 : gold ? 5 : combo, gold);
  if (gold && feedbackOn) tone(1250,.24,'sine',.022,.14);
  playSound('match', combo);
  vibrate(combo >= 3 ? [18, 32, 22] : 18);
  updateScore();
  setMessage('');
  setTimeout(() => {
    if (round !== currentRound) return;
    first.active = tile.active = false;
    locked = false;

    clearHints();
    render();
    if (final) complete();
  }, reduceMotion.matches ? 40 : 500);
}

function effectTier(value) {
  if (value >= 5) return 4;
  if (value >= 3) return 3;
  if (value >= 2) return 2;
  return 1;
}

function addEffect(className, life = 900) {
  while (effectLayer.children.length >= MAX_EFFECTS) effectLayer.firstElementChild.remove();
  const element = document.createElement('i');
  element.className = className;
  effectLayer.append(element);
  setTimeout(() => element.remove(), life);
  return element;
}

function relativeCenter(element) {
  const boardRect = board.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  return { x: (rect.left + rect.right) / 2 - boardRect.left, y: (rect.top + rect.bottom) / 2 - boardRect.top };
}

let glowTimer;
function resetGlow() {
  clearTimeout(glowTimer);
  delete board.dataset.glow;
}

function showMatchEffects(pair, value, gold) {
  resetGlow();
  if (reduceMotion.matches) return;
  board.dataset.glow = gold ? 'gold' : String(effectTier(value));
  glowTimer = setTimeout(resetGlow, 880);
  const tier = effectTier(value);
  const hue = gold ? 43 : [0, 202, 170, 147, 47][tier];
  const [a, b] = pair.map(relativeCenter);
  const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;

  const link = addEffect('match-link');
  link.style.left = `${a.x}px`;
  link.style.top = `${a.y}px`;
  link.style.width = `${distance}px`;
  link.style.setProperty('--angle', `${angle}deg`);

  const ring = addEffect('match-ring');
  ring.style.left = `${center.x}px`;
  ring.style.top = `${center.y}px`;
  ring.style.setProperty('--effect-hue', hue);
  ring.style.setProperty('--ring-size', `${62 + tier * 7}px`);
  ring.style.setProperty('--ring-width', `${3 + tier}px`);
  ring.style.setProperty('--ring-scale', 1.75 + tier * .18);

  const sparkCount = gold ? 24 : 8 + tier * 3;
  const radius = Math.min(145, Math.min(board.clientWidth, board.clientHeight) * .32);
  for (let index = 0; index < sparkCount; index++) {
    const spark = addEffect('match-spark');
    if (gold && index % 2 === 0) spark.classList.add('comet');
    else if (index % 3 !== 1 || gold) spark.classList.add('star');
    spark.style.left = `${center.x}px`;
    spark.style.top = `${center.y}px`;
    spark.style.setProperty('--a', `${index * 360 / sparkCount + Math.random() * 8}deg`);
    spark.style.setProperty('--d', `${radius * (.35 + tier * .085 + Math.random() * .29)}px`);
    spark.style.setProperty('--effect-hue', hue);
    spark.style.setProperty('--spark-size', `${7 + Math.random() * 5 + tier * 1.6}px`);
  }
}

function revealWave(element) {
  if (!element?.isConnected || reduceMotion.matches) return;
  const center = relativeCenter(element);
  const wave = addEffect('reveal-wave', 600);
  wave.style.left = `${center.x}px`;
  wave.style.top = `${center.y}px`;
}

function useAid(cost) {
  score = Math.max(0, score - cost);
  combo = 0;
  resetGlow();
  // Undo only reverses pairs. Older snapshots must retain every later penalty.
  for (const previous of history) {
    previous.score = Math.max(0, previous.score - cost);
    previous.combo = 0;
  }
  updateScore();
}

function hint() {
  if (locked) return;
  const available = activeTiles().filter(tile => free(tile));
  const chosen = available.find(t => t.id === selected);
  const first = [chosen, ...available].find(t => t && available.some(u => u !== t && u.face === t.face));
  if (!first) return updateHUD();
  const pair = available.find(t => t !== first && t.face === first.face);
  useAid(50);
  clearHints();
  for (const tile of [first, pair]) board.querySelector('[data-id="' + tile.id + '"]').classList.add('hint');
  setMessage(first === chosen ? '黄色をもう1枚' : '黄色の2枚を選択', 'success');
  playSound('reveal');
}

function undo() {
  if (locked) return;
  const previous = history.pop();
  if (!previous) return;
  resetGlow();
  tiles = previous.tiles;
  peak = previous.peak;
  score = previous.score;
  combo = previous.combo;
  selected = null;
  setMessage('');
  playSound('undo');
  render();
}

function reshuffle() {
  if (locked) return;
  const remaining = activeTiles();
  // Keep the remaining face counts, including the number of treasure pairs.
  const faces = shuffle(F.flatMap(face => Array(remaining.filter(t => t.face === face).length / 2).fill(face)));
  let placed = false;
  for (let i = 0; i < 24 && !placed; i++) placed = assign(remaining, faces);
  if (!placed) {
    // Rebuild in even rows that can be removed from the outside in.
    const cols = 2 * Math.floor(CFG[level].cols / 2);
    const rows = Math.floor(CFG[level].rows);
    const size = cols * rows;
    remaining.forEach((t, i) => Object.assign(t, {x2: 1 + 2*(i%cols), y2: 2*Math.floor(i%size/cols), z: Math.floor(i/size)}));
    let k = 0;
    for (let i = 0; i < remaining.length; i += cols) {
      const row = remaining.slice(i,i+cols);
      while (row.length) {
        const face = faces[k++];
        row.shift().face = face;
        row.pop().face = face;
      }
    }
  }
  useAid(100);
  selected = null;
  setFaceUpTiles(remaining);
  render();
  board.classList.remove('shuffling');
  void board.offsetWidth;
  board.classList.add('shuffling');
  setTimeout(() => board.classList.remove('shuffling'), 650);
  setMessage(placed ? '図柄を並べ替えました' : '積み直しました');
  playSound('shuffle');
}

let leaving = false;
function requestChange(toTitle) {
  if (locked) return;
  options.close();
  if (!started && activeTiles().length === totalTiles) {
    if (toTitle) showTitle();
    else newGame();
    return;
  }
  leaving = toTitle;
  $('#restart-title').textContent = leaving ? 'タイトルに戻りますか？' : '新しい山にしますか？';
  $('#restart-confirm').textContent = leaving ? 'タイトルへ' : '新しい山へ';
  gameScreen.inert = true;
  restartDialog.hidden = false;
  $('#restart-cancel').focus();
}

function cancelChange() {
  gameScreen.inert = false;
  restartDialog.hidden = true;
  $('#menu-open').focus();
  clearHints();
}

function celebrateRank(place, budget) {
  const layer = $('#blossoms');
  const gold = place === 1;
  const count = Math.min(budget, gold ? 28 : 16);
  for (let i = 0; i < count; i++) {
    const spark = document.createElement('b');
    if (gold) {
      const second = i % 2;
      spark.className = 'firework';
      spark.style.left = second ? '69%' : '32%';
      spark.style.top = second ? '48%' : '34%';
      spark.style.setProperty('--angle', (Math.floor(i / 2) * 360 / 14 + second * 12) + 'deg');
      spark.style.setProperty('--reach', (i % 4 < 2 ? 29 : 21) + 'cqw');
      spark.style.animationDelay = second ? '.38s' : '.04s';
    } else {
      spark.className = 'award-star';
      spark.style.left = (8 + (i % 4) * 22 + Math.random() * 10) + '%';
      spark.style.top = (10 + Math.floor(i / 4) * 19 + Math.random() * 9) + '%';
      spark.style.animationDelay = (i % 5 * .1) + 's';
    }
    layer.append(spark);
    setTimeout(() => spark.remove(), 1600);
  }
  return count;
}

function showerPetals(place = 0) {
  if (reduceMotion.matches) return;
  const podium = place >= 1 && place <= 3;
  const budget = Math.min(42, MAX_EFFECTS - effectLayer.childElementCount);
  const count = podium ? budget - celebrateRank(place, budget) : budget;
  for (let i = 0; i < count; i++) {
    const petal = document.createElement('i');
    petal.style.left = ((i + Math.random()) / count * 100) + '%';
    petal.style.setProperty('--size', (10 + Math.random() * 13) + 'px');
    petal.style.setProperty('--sway', (i % 2 ? 1 : -1) * (20 + Math.random() * 62) + 'px');
    petal.style.setProperty('--spin', (130 + Math.random() * 340) + 'deg');
    petal.style.animationDelay = (Math.random() * .38 - .22) + 's';
    const layer = !podium && i % 3 === 0 ? $('#blossoms') : confetti;
    layer.append(petal);
    setTimeout(() => petal.remove(), 1600);
  }
}

let climbFrame = 0;
let awardTimer = 0;
const climb = $('#rank-climb');

function stopClimb() {
  cancelAnimationFrame(climbFrame);
  clearTimeout(awardTimer);
  climb.hidden = true;
  climb.replaceChildren();
  clearDialog.classList.remove('climbing', 'landed');
}

// Only animate a snapshot. The result is already saved, even if the player skips.
function climbRanking(previous, place) {
  if (!previous.length || reduceMotion.matches) {
    showerPetals(place);
    return;
  }
  clearDialog.classList.add('climbing');
  climb.hidden = false;
  climb.style.setProperty('--slots', Math.min(5, previous.length + 1));
  const finalIndex = place ? place - 1 : previous.length;
  const passes = previous.length - finalIndex;
  const duration = passes ? 420 + passes * 125 : 0;
  const rows = [...previous, {score}].map((entry, i) => {
    const row = document.createElement('div');
    const rank = document.createElement('span');
    const points = document.createElement('strong');
    points.textContent = entry.score.toLocaleString('ja-JP') + '点';
    const tag = document.createElement('span');
    if (i === previous.length) {
      row.className = 'current-score';
      tag.textContent = '今回';
    }
    row.append(rank, tag, points);
    climb.append(row);
    return {row, rank, oldPlace:rankOf(previous, entry.score), lower:entry.score < score};
  });
  const current = rows.pop();
  const start = performance.now() + 180;
  const firstOffset = Math.max(0, previous.length - 4);
  const lastOffset = passes <= 2 ? firstOffset : Math.max(0, finalIndex - 2);
  function draw(now) {
    const t = !duration || reduceMotion.matches ? 1 : Math.min(1, Math.max(0, (now-start)/duration));
    const progress = t*t*(3-2*t);
    const position = previous.length - passes * progress;
    const offset = firstOffset + (lastOffset-firstOffset) * progress;
    const move = (row, index) => {
      row.style.transform = 'translateY(' + ((index-offset)*100) + '%)';
    };
    rows.forEach(({row,rank,oldPlace,lower}, i) => {
      // Move each overtaken row down exactly one slot.
      const shift = Math.max(0, Math.min(1, i+1-position));
      move(row, i+shift);
      const number = oldPlace + (shift >= .5 && lower ? 1 : 0);
      const label = number <= 10 ? number + '位' : '圏外';
      if (rank.textContent !== label) rank.textContent = label;
      row.style.opacity = Math.abs(1-2*shift);
    });
    move(current.row, position);
    const number = Math.round(position)+1;
    const label = number <= 10 ? number + '位' : '圏外';
    if (current.rank.textContent !== label) current.rank.textContent = label;
    if (t < 1) {
      climbFrame = requestAnimationFrame(draw);
      return;
    }
    clearDialog.classList.add('landed');
    awardTimer = setTimeout(() => {
      stopClimb();
      showerPetals(place);
    }, reduceMotion.matches ? 0 : 900);
  }
  draw(performance.now());
}

let completedRound = -1;
function complete() {
  if (completedRound === round) return;
  completedRound = round;
  const previous = scoresFor(level);
  const top = [{score, date:rankDate.format(new Date())}, ...previous]
    .sort((a, b) => b.score - a.score).slice(0, 10);
  const place = rankOf(top, score);
  $('#finish-rank').hidden = !place;
  clearDialog.classList.toggle('podium', place >= 1 && place <= 3);
  clearDialog.dataset.award = ['none', 'gold', 'silver', 'bronze'][place] || 'none';
  $('#finish-rank span').textContent = place ? 'ランキング ' + place + '位' : '';

  const best = progress[level];
  const records = [];
  if (best && peak > best.peak) records.push('最大コンボ更新！');
  if (best && seconds < best.time) records.push('最短時間を更新！');
  if (best && score > best.score) records.push('最高得点を更新！');
  progress[level] = {top, score: Math.max(score, best?.score || 0), time: Math.min(seconds, best?.time ?? Infinity), peak: Math.max(peak, best?.peak || 0)};
  paint($('#reward'), scene);
  $('#scene-name').textContent = scenes[scene] + (progress.count < 6 ? ' を風景帳に追加' : '');
  progress.count++;
  albumCount();
  if (!writeSetting('mahjong-album', JSON.stringify(progress))) records.push('保存できないため、今回だけ表示します');
  $('#records').textContent = records.join('　');

  clearInterval(timer);

  locked = true;
  playSound('clear');
  vibrate([28, 45, 28]);
  document.querySelector('#result').textContent = `${Math.floor(seconds / 60)}分${seconds % 60}秒・${score.toLocaleString('ja-JP')}点`;
  awardTimer = setTimeout(() => {
    gameScreen.inert = true;
    clearDialog.hidden = false;
    climbRanking(previous, place);
    clearDialog.querySelector('section').scrollTop = 0;
    $('#again').focus({preventScroll:true});
  }, reduceMotion.matches ? 40 : 620);
}

$('#title-tiles').innerHTML = [7,16,14].map(i => '<span>' + picture(F[i]) + '</span>').join('');
for (const button of levelButtons) {
  button.onclick = () => {
    level = lastLevel = button.dataset.level;
    writeSetting('mahjong-level', level);
    newGame();
  };
}

soundButton.onclick = () => {
  feedbackOn = !feedbackOn;
  writeSetting('mahjong-feedback', feedbackOn ? 'on' : 'off');
  updateSoundButton();
  if (feedbackOn) playSound('select');
};

function setLarge(value) {
  document.documentElement.classList.toggle('large', value);
  $('#type-size').setAttribute('aria-pressed', String(value));
  $('#type-size').textContent = value ? '文字 標準' : '文字 大';
}
setLarge(readSetting('mahjong-large') === 'on');
$('#type-size').onclick = () => {
  const large = !document.documentElement.classList.contains('large');
  setLarge(large);
  writeSetting('mahjong-large', large ? 'on' : 'off');
};

document.querySelector('#hint').onclick = () => hint();
document.querySelector('#undo').onclick = undo;
$('#menu-open').onclick = () => {
  if (locked) return;
  options.showModal();
  options.scrollTop = 0;
  $('#menu-close').focus();
};
$('#menu-close').onclick = () => options.close();
options.onclose = clearHints;
$('#rescue').onclick = reshuffle;
$('#shuffle').onclick = () => { options.close(); reshuffle(); };
$('#restart').onclick = () => requestChange(false);
$('#to-title').onclick = () => requestChange(true);
$('#restart-cancel').onclick = cancelChange;
$('#restart-confirm').onclick = () => leaving ? showTitle() : newGame();
$('#again').onclick = newGame;
$('#clear-title-button').onclick = () => showTitle();
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !restartDialog.hidden) cancelChange();
});

updateSoundButton();
showTitle(false);
