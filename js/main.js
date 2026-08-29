// ============================================================
//  CyberVillage — main.js  v1.0
//  Virtual resolution: 1280×720 (16:9), letterboxed/pillarboxed
//  All game coords are in virtual space.
// ============================================================

const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// ─── Virtual Resolution ──────────────────────────────────────
const VW = 1280;   // virtual width
const VH = 720;    // virtual height

// ─── Canvas / Viewport Setup ─────────────────────────────────
let scale = 1, offsetX = 0, offsetY = 0;

function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  ctx.imageSmoothingEnabled = false;

  // True full-screen: fill edge-to-edge with zero black bars
  const scaleX = canvas.width  / VW;
  const scaleY = canvas.height / VH;
  scale   = Math.max(scaleX, scaleY);
  offsetX = Math.floor((canvas.width  - VW * scale) / 2);
  offsetY = Math.floor((canvas.height - VH * scale) / 2);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// ─── Asset Manifest ──────────────────────────────────────────
const ASSETS = {
  grass      : 'assets/tiles/grass.png',       // 32×32
  dirt       : 'assets/tiles/dirt.png',         // 32×32
  dirt2      : 'assets/tiles/dirt2.png',        // 32×32
  market     : 'assets/objects/house/market.png',      // 156×135
  watchtower : 'assets/objects/house/watchtower.png',  // 147×157
  barn       : 'assets/objects/house/barn.png',        // 154×149
  house      : 'assets/objects/house/house.png',       // 116×112
  well       : 'assets/objects/decor/well.png',        // 43×54
  barrel     : 'assets/objects/decor/barrel.png',      // 28×42
  torch      : 'assets/objects/decor/torch.png',       // 16×40
  cart       : 'assets/objects/decor/cart.png',        // 41×38
  tentR      : 'assets/objects/decor/tent_red.png',    // 73×65
  tentB      : 'assets/objects/decor/tent_blue.png',   // 64×61
  towerPad   : 'assets/objects/decor/tower_pad.png',   // 62×61
  characters : 'assets/characters/roguelikeChar_transparent.png',
};

// ─── Character Spritesheet ────────────────────────────────────
const CHAR_STEP = 17;
const CHAR_SIZE = 16;
function charTile(col, row) { return { sx: col * CHAR_STEP, sy: row * CHAR_STEP }; }

const CHARACTERS = [
  { row: 3, name: 'DRUID',   desc: 'Nature Mage',   accent: '#4caf50', shadow: '#1a3d1a' },
  { row: 5, name: 'MONK',    desc: 'Holy Wanderer', accent: '#ff9800', shadow: '#3d2800' },
  { row: 6, name: 'WARRIOR', desc: 'Swordfighter',  accent: '#c8873a', shadow: '#3d2010' },
  { row: 7, name: 'FIGHTER', desc: 'Iron Soldier',  accent: '#90a4ae', shadow: '#1a2530' },
];

// ─── Game State ──────────────────────────────────────────────
let gameState    = 'select';
let selectedChar = 2;
let hoveredChar  = -1;

// ─── Player State ────────────────────────────────────────────
const PLAYER_SPEED = 120;  // virtual pixels per second

const player = {
  x:          780,   // virtual X (center)
  y:          340,   // virtual Y (bottom of sprite)
  moving:     false,
  walkTime:   0,     // elapsed time while walking (drives bob)
  facingLeft: false,
};

// Camera offset in virtual coords
const camera = { x: 0, y: 0 };

// Keys currently held
const keys = {};

// ─── Collision boxes for scene objects (virtual, x/y = top-left) ─
const COLLIDERS = [
  // Left palisade wall
  { x: 55, y: 0,   w: 25, h: 600 },
  // Bottom palisade fence (left segment)
  { x: 80, y: 568, w: 620, h: 40 },
  // Bottom palisade fence (right segment)
  { x: 860, y: 568, w: 400, h: 40 },
  // Top buildings row
  { x: 110, y: 60,  w: 320, h: 155 },  // market
  { x: 470, y: 60,  w: 340, h: 155 },  // barn
  { x: 820, y: 60,  w: 350, h: 155 },  // house right
  // Bottom-right house
  { x: 870, y: 400, w: 340, h: 150 },
  // Well
  { x: 355, y: 420, w: 50,  h: 60  },
  // Cart
  { x: 230, y: 400, w: 55,  h: 50  },
  // Market canopy stall
  { x: 583, y: 370, w: 120, h: 80  },
];

// ─── Card Layout (in virtual pixels) ─────────────────────────
const CARD_W   = 220;
const CARD_H   = 360;
const CARD_GAP = 24;
const CARD_Y   = 90;   // top of cards in virtual Y
const CARD_X0  = Math.floor((VW - (CHARACTERS.length * CARD_W + (CHARACTERS.length - 1) * CARD_GAP)) / 2);

function cardLeft(i)  { return CARD_X0 + i * (CARD_W + CARD_GAP); }

function charIndexAt(vx, vy) {
  if (vy < CARD_Y || vy > CARD_Y + CARD_H) return -1;
  for (let i = 0; i < CHARACTERS.length; i++) {
    const cx = cardLeft(i);
    if (vx >= cx && vx < cx + CARD_W) return i;
  }
  return -1;
}

// ─── Image Loader ────────────────────────────────────────────
function loadImages(manifest) {
  const promises = Object.entries(manifest).map(([key, src]) =>
    new Promise(resolve => {
      const img   = new Image();
      img.onload  = () => resolve({ key, img });
      img.onerror = () => { console.warn(`[AssetLoader] Failed: ${src}`); resolve({ key, img: null }); };
      img.src     = src;
    })
  );
  return Promise.all(promises).then(results => {
    const map = {};
    results.forEach(({ key, img }) => { map[key] = img; });
    return map;
  });
}

// ─── Coordinate helpers ───────────────────────────────────────
// Convert virtual coords → actual canvas coords
function vx(x) { return offsetX + x * scale; }
function vy(y) { return offsetY + y * scale; }
function vs(s) { return s * scale; }           // scale a size

// ─── Ground: tile the virtual 1280×720 area ──────────────────
// Road layout (in virtual tile coords, TILE=32):
//   Upper Village Street: cols 5..39, rows 7..9 (y = 224..320)
//   Downward Road: cols 22..26 (x = 704..864), rows 9..23 (leads through bottom gate)
//   Top buildings sit cleanly at y = 205 (above the road)
const TILE = 32;
const COLS = Math.ceil(VW / TILE);  // 40
const ROWS = Math.ceil(VH / TILE);  // 23

const STONE_SET = new Set();
(function buildPaths() {
  // 1. Upper horizontal village street (spans from left palisade all the way across)
  for (let c = 0; c < COLS; c++) {
    STONE_SET.add(`${c},7`);
    STONE_SET.add(`${c},8`);
    STONE_SET.add(`${c},9`);
  }
  // 2. Downward road branching to the bottom gate (cols 22, 23, 24, 25)
  for (let r = 9; r < ROWS; r++) {
    STONE_SET.add(`22,${r}`);
    STONE_SET.add(`23,${r}`);
    STONE_SET.add(`24,${r}`);
    STONE_SET.add(`25,${r}`);
  }
})();

// ─── Seeded pseudo-random (deterministic scatter) ─────────────
function seededRand(seed) {
  let s = seed;
  return function() {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

// ─── Grass decoration data (pre-computed) ─────────────────────
const GRASS_DECOR = [];
(function buildGrassDecor() {
  const rand = seededRand(42);
  for (let row = 0; row < ROWS + 1; row++) {
    for (let col = 0; col < COLS + 1; col++) {
      if (STONE_SET.has(`${col},${row}`)) continue;
      const baseX = col * TILE;
      const baseY = row * TILE;
      for (let k = 0; k < 3; k++) {
        const type = Math.floor(rand() * 5); // 0=pebble, 1=weed, 2=tuft, 3=dark patch, 4=clover
        const ox   = rand() * TILE;
        const oy   = rand() * TILE;
        GRASS_DECOR.push({ x: baseX + ox, y: baseY + oy, type });
      }
    }
  }
})();

// ─── Cobblestone decoration data (pre-computed) ───────────────
const STONE_DECOR = [];
(function buildStoneDecor() {
  const rand = seededRand(77);
  for (let row = 0; row < ROWS + 1; row++) {
    for (let col = 0; col < COLS + 1; col++) {
      if (!STONE_SET.has(`${col},${row}`)) continue;
      const baseX = col * TILE;
      const baseY = row * TILE;
      const count = 2 + Math.floor(rand() * 3);
      for (let k = 0; k < count; k++) {
        const ox    = 3 + rand() * (TILE - 6);
        const oy    = 3 + rand() * (TILE - 6);
        const rw    = 5 + rand() * 10;
        const rh    = 4 + rand() * 7;
        const shade = rand() > 0.45;
        STONE_DECOR.push({ x: baseX + ox, y: baseY + oy, rw, rh, shade });
      }
    }
  }
})();

// ─── drawGround ───────────────────────────────────────────────
function drawGround(images) {
  // 1. Base tile layer
  for (let row = 0; row < ROWS + 1; row++) {
    for (let col = 0; col < COLS + 1; col++) {
      const key = `${col},${row}`;
      const dx  = vx(col * TILE);
      const dy  = vy(row * TILE);
      const dw  = vs(TILE) + 1;
      const dh  = vs(TILE) + 1;
      if (STONE_SET.has(key)) {
        const tileImg = ((col + row) % 2 === 0) ? images.dirt : images.dirt2;
        if (tileImg) ctx.drawImage(tileImg, dx, dy, dw, dh);
        else { ctx.fillStyle = '#d98c52'; ctx.fillRect(dx, dy, dw, dh); }
      } else {
        if (images.grass) ctx.drawImage(images.grass, dx, dy, dw, dh);
        else { ctx.fillStyle = '#84b84c'; ctx.fillRect(dx, dy, dw, dh); }
      }
    }
  }

  // 2. Cobblestone overlay on road with 3D stone shading
  for (const s of STONE_DECOR) {
    const cx2 = vx(s.x);
    const cy2 = vy(s.y);
    const rw  = vs(s.rw);
    const rh  = vs(s.rh);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(cx2 + vs(2), cy2 + vs(2), rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body
    ctx.fillStyle = s.shade ? '#d89b6e' : '#bd7848';
    ctx.beginPath();
    ctx.ellipse(cx2, cy2, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    // Highlight
    ctx.fillStyle = s.shade ? 'rgba(255,230,195,0.45)' : 'rgba(255,210,165,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx2 - vs(1.2), cy2 - vs(1), rw * 0.55, rh * 0.45, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Path edge vignettes for organic road boundaries
  const roadTopY = vy(TILE * 7);
  const roadBotY = vy(TILE * 10);
  const grdTop = ctx.createLinearGradient(0, roadTopY - vs(8), 0, roadTopY + vs(8));
  grdTop.addColorStop(0, 'rgba(0,0,0,0)');
  grdTop.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grdTop;
  ctx.fillRect(vx(TILE * 5), roadTopY - vs(8), vs(VW - TILE * 5), vs(16));

  const grdBot = ctx.createLinearGradient(0, roadBotY + vs(8), 0, roadBotY - vs(8));
  grdBot.addColorStop(0, 'rgba(0,0,0,0)');
  grdBot.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grdBot;
  ctx.fillRect(vx(TILE * 5), roadBotY - vs(8), vs(VW - TILE * 5), vs(16));

  // 4. Grass decorations (weeds, pebbles, rich multi-tone grass tufts)
  ctx.save();
  for (const d of GRASS_DECOR) {
    const px = vx(d.x);
    const py = vy(d.y);
    if (d.type === 0) {
      // Pebble
      ctx.fillStyle = 'rgba(140,120,90,0.6)';
      ctx.beginPath();
      ctx.ellipse(px, py, vs(2.2), vs(1.5), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.type === 1) {
      // Blade of weed
      ctx.strokeStyle = 'rgba(75,120,35,0.65)';
      ctx.lineWidth   = vs(1.2);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - vs(2), py - vs(5)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + vs(2), py - vs(4)); ctx.stroke();
    } else if (d.type === 2) {
      // Grass tuft cluster
      ctx.fillStyle = 'rgba(105,155,50,0.6)';
      ctx.fillRect(px, py, vs(3.5), vs(2));
      ctx.fillRect(px + vs(1.5), py - vs(2), vs(2), vs(2));
      ctx.fillStyle = 'rgba(65,110,30,0.4)';
      ctx.fillRect(px - vs(1), py - vs(1), vs(1.5), vs(3));
    } else if (d.type === 3) {
      // Soft shadow patch
      ctx.fillStyle = 'rgba(50,90,25,0.2)';
      ctx.beginPath();
      ctx.ellipse(px, py, vs(6), vs(3.5), 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Tiny clover
      ctx.fillStyle = 'rgba(145,195,65,0.7)';
      ctx.beginPath();
      ctx.arc(px, py - vs(1.5), vs(1.5), 0, Math.PI * 2);
      ctx.arc(px - vs(1.2), py, vs(1.2), 0, Math.PI * 2);
      ctx.arc(px + vs(1.2), py, vs(1.2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ─── Sprite draw: bottom-centre anchored with drop shadow ─────
function spr(img, cx, baseY, imgScale, fallback, fw, fh) {
  const dw = Math.round((img ? img.width  : fw) * imgScale * scale);
  const dh = Math.round((img ? img.height : fh) * imgScale * scale);
  const dx = Math.round(vx(cx) - dw / 2);
  const dy = Math.round(vy(baseY) - dh);
  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(vx(cx), vy(baseY), dw * 0.46, Math.max(vs(5), dh * 0.07), 0, 0, Math.PI * 2);
  ctx.fill();
  if (img) {
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = fallback || '#ff00ff';
    ctx.fillRect(dx, dy, dw, dh);
  }
}

// ─── Left Vertical Palisade / Log Fence ────────────────────────
function drawLeftPalisade(x, y1, y2) {
  const postW = vs(14);
  const postH = vs(34);
  const startY = vy(y1);
  const endY   = vy(y2);
  const count  = Math.ceil((endY - startY) / (postH * 0.85));

  // Vertical support rails
  ctx.fillStyle = '#6e3816';
  ctx.fillRect(vx(x) - vs(2), startY, vs(6), endY - startY);
  ctx.fillStyle = '#4e250e';
  ctx.fillRect(vx(x) + vs(4), startY, vs(4), endY - startY);

  // Overlapping pointed logs
  for (let i = 0; i < count; i++) {
    const py = startY + i * (postH * 0.85);
    const px = vx(x) + (i % 2 === 0 ? vs(1) : -vs(2));
    // Log shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(px + vs(2), py + vs(2), postW, postH);
    // Log bark
    ctx.fillStyle = i % 3 === 0 ? '#8a4b22' : (i % 3 === 1 ? '#9c5427' : '#783e1a');
    ctx.fillRect(px, py, postW, postH);
    // Wood highlight
    ctx.fillStyle = 'rgba(255,190,140,0.25)';
    ctx.fillRect(px + vs(2), py, vs(3), postH);
    // Pointed spike top
    ctx.fillStyle = '#8a4b22';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + postW / 2, py - vs(8));
    ctx.lineTo(px + postW, py);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5c2d10';
    ctx.beginPath();
    ctx.moveTo(px + postW / 2, py - vs(8));
    ctx.lineTo(px + postW, py);
    ctx.lineTo(px + postW / 2 + vs(1), py);
    ctx.closePath();
    ctx.fill();
  }

  // Leaning wooden stakes along the palisade
  drawPlank(x + 18, y1 + 90, 0.35, 45, 8);
  drawPlank(x + 15, y1 + 220, -0.4, 40, 8);
  drawPlank(x + 16, y1 + 380, 0.3, 42, 8);
  drawPlank(x + 18, y1 + 500, -0.35, 45, 8);
}

// ─── Bottom Palisade Fence with Open Gate ─────────────────────
function drawBottomPalisade(x1, x2, baseY, gateX1, gateX2) {
  const fy     = vy(baseY);
  const startX = vx(x1);
  const endX   = vx(x2);
  const gx1    = vx(gateX1);
  const gx2    = vx(gateX2);

  // 1. Stone foundation footing
  ctx.fillStyle = '#6b7280';
  ctx.fillRect(startX, fy + vs(2), gx1 - startX, vs(10));
  ctx.fillRect(gx2,    fy + vs(2), endX - gx2,   vs(10));
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(startX, fy + vs(7), gx1 - startX, vs(5));
  ctx.fillRect(gx2,    fy + vs(7), endX - gx2,   vs(5));

  // 2. Horizontal support rails
  const railH = vs(6);
  ctx.fillStyle = '#7a3e19';
  ctx.fillRect(startX, fy - vs(28), gx1 - startX, railH);
  ctx.fillRect(gx2,    fy - vs(28), endX - gx2,   railH);
  ctx.fillRect(startX, fy - vs(12), gx1 - startX, railH);
  ctx.fillRect(gx2,    fy - vs(12), endX - gx2,   railH);

  // 3. Pointed wooden palisade stakes (varied heights)
  const stakeW  = vs(10);
  const step    = vs(11);
  const rand    = seededRand(99);

  function drawStakeSegment(fromX, toX) {
    const count = Math.ceil((toX - fromX) / step);
    for (let i = 0; i < count; i++) {
      const px = fromX + i * step;
      if (px + stakeW > toX + vs(2)) break;
      const heightVar = Math.floor(rand() * 12) - 6;
      const stakeH    = vs(42 + heightVar);
      const topY      = fy - stakeH;

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(px + vs(2), topY + vs(2), stakeW, stakeH);
      // Wood body
      ctx.fillStyle = i % 2 === 0 ? '#9c5427' : '#85431b';
      ctx.fillRect(px, topY, stakeW, stakeH);
      // Highlight
      ctx.fillStyle = 'rgba(255,200,150,0.28)';
      ctx.fillRect(px + vs(1.5), topY, vs(2.5), stakeH);
      // Pointed top
      ctx.fillStyle = '#9c5427';
      ctx.beginPath();
      ctx.moveTo(px, topY);
      ctx.lineTo(px + stakeW / 2, topY - vs(9));
      ctx.lineTo(px + stakeW, topY);
      ctx.closePath();
      ctx.fill();
      // Point shadow
      ctx.fillStyle = '#5c2a0d';
      ctx.beginPath();
      ctx.moveTo(px + stakeW / 2, topY - vs(9));
      ctx.lineTo(px + stakeW, topY);
      ctx.lineTo(px + stakeW / 2 + vs(1), topY);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawStakeSegment(startX, gx1);
  drawStakeSegment(gx2, endX);

  // 4. Heavy gate posts and top lintel beam
  const postW = vs(14);
  const postH = vs(56);
  // Left gate post
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(gx1 - postW + vs(2), fy - postH + vs(2), postW, postH);
  ctx.fillStyle = '#613010';
  ctx.fillRect(gx1 - postW, fy - postH, postW, postH);
  ctx.fillStyle = 'rgba(255,190,140,0.25)';
  ctx.fillRect(gx1 - postW + vs(2), fy - postH, vs(3), postH);

  // Right gate post
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(gx2 + vs(2), fy - postH + vs(2), postW, postH);
  ctx.fillStyle = '#613010';
  ctx.fillRect(gx2, fy - postH, postW, postH);
  ctx.fillStyle = 'rgba(255,190,140,0.25)';
  ctx.fillRect(gx2 + vs(2), fy - postH, vs(3), postH);

  // Top gate lintel beam connecting posts
  ctx.fillStyle = '#54290c';
  ctx.fillRect(gx1 - postW, fy - postH - vs(4), (gx2 - gx1) + postW * 2, vs(7));
  ctx.fillStyle = 'rgba(255,200,150,0.2)';
  ctx.fillRect(gx1 - postW, fy - postH - vs(4), (gx2 - gx1) + postW * 2, vs(2));
}

// ─── Draw Green/Yellow Market Canopy Stall ─────────────────────
function drawMarketCanopy(cx, baseY, w, h) {
  const tx = vx(cx) - vs(w) / 2;
  const ty = vy(baseY) - vs(h);
  const tw = vs(w);
  const th = vs(h);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(vx(cx), vy(baseY), tw * 0.52, vs(8), 0, 0, Math.PI * 2);
  ctx.fill();

  // Striped body
  const stripeCount = 6;
  const sw = tw / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#428038' : '#7ac448';
    ctx.fillRect(tx + i * sw, ty + th * 0.32, sw, th * 0.68);
  }

  // Triangular pitched roof
  ctx.fillStyle = '#428038';
  ctx.beginPath();
  ctx.moveTo(tx, ty + th * 0.35);
  ctx.lineTo(tx + tw / 2, ty);
  ctx.lineTo(tx + tw, ty + th * 0.35);
  ctx.closePath();
  ctx.fill();

  // Highlight stripes on roof
  ctx.fillStyle = '#7ac448';
  ctx.beginPath();
  ctx.moveTo(tx + tw * 0.2, ty + th * 0.35);
  ctx.lineTo(tx + tw / 2, ty);
  ctx.lineTo(tx + tw * 0.4, ty + th * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tx + tw * 0.6, ty + th * 0.35);
  ctx.lineTo(tx + tw / 2, ty);
  ctx.lineTo(tx + tw * 0.8, ty + th * 0.35);
  ctx.closePath();
  ctx.fill();

  // Scalloped decorative valance edge
  const scallops = 6;
  const scW = tw / scallops;
  ctx.fillStyle = '#316327';
  ctx.beginPath();
  for (let i = 0; i < scallops; i++) {
    const sx2 = tx + i * scW + scW / 2;
    const sy2 = ty + th * 0.35 + vs(5);
    ctx.arc(sx2, sy2, scW / 2, 0, Math.PI);
  }
  ctx.closePath();
  ctx.fill();

  // Sturdy wooden corner poles
  ctx.fillStyle = '#5c3114';
  ctx.fillRect(tx + vs(3), ty + th * 0.35, vs(5), th * 0.65 + vs(15));
  ctx.fillRect(tx + tw - vs(8), ty + th * 0.35, vs(5), th * 0.65 + vs(15));
}

// ─── Draw Green/White Striped Awning for Right Building ────────
function drawStallAwning(cx, baseY, w, h) {
  const tx = vx(cx) - vs(w) / 2;
  const ty = vy(baseY) - vs(h);
  const tw = vs(w);
  const th = vs(h);

  // Awning shadow
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(vx(cx), vy(baseY), tw * 0.48, vs(6), 0, 0, Math.PI * 2);
  ctx.fill();

  // Striped roof (sage green & off-white)
  const stripeCount = 6;
  const sw = tw / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#5a824e' : '#e6ebd8';
    ctx.fillRect(tx + i * sw, ty, sw, th * 0.7);
  }

  // Wooden counter shelf
  ctx.fillStyle = '#7a421d';
  ctx.fillRect(tx - vs(2), ty + th * 0.7, tw + vs(4), vs(6));

  // Support posts
  ctx.fillStyle = '#542b11';
  ctx.fillRect(tx + vs(4), ty + th * 0.7, vs(4), th * 0.3 + vs(10));
  ctx.fillRect(tx + tw - vs(8), ty + th * 0.7, vs(4), th * 0.3 + vs(10));
}

// ─── Draw Hanging Wooden Tavern / Shop Sign ───────────────────
function drawHangingSign(x, y) {
  const sx = vx(x);
  const sy = vy(y);
  // Iron wall bracket
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(sx, sy, vs(22), vs(3));
  ctx.fillRect(sx + vs(2), sy - vs(4), vs(3), vs(10));
  // Hanging chains
  ctx.fillStyle = '#555';
  ctx.fillRect(sx + vs(5), sy + vs(3), vs(1.5), vs(6));
  ctx.fillRect(sx + vs(18), sy + vs(3), vs(1.5), vs(6));
  // Wooden sign board
  ctx.fillStyle = '#8a4b22';
  ctx.fillRect(sx + vs(3), sy + vs(9), vs(18), vs(14));
  ctx.fillStyle = '#d98a58';
  ctx.fillRect(sx + vs(4), sy + vs(10), vs(16), vs(12));
  // Sign emblem
  ctx.fillStyle = '#613010';
  ctx.fillRect(sx + vs(8), sy + vs(13), vs(8), vs(6));
}

// ─── Draw Wooden Plank (debris / building material) ───────────
function drawPlank(x, y, angle, length, width) {
  ctx.save();
  ctx.translate(vx(x), vy(y));
  ctx.rotate(angle);
  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-vs(length/2) + vs(1.5), -vs(width/2) + vs(1.5), vs(length), vs(width));
  // Plank body
  ctx.fillStyle = '#9c592d';
  ctx.fillRect(-vs(length/2), -vs(width/2), vs(length), vs(width));
  // Top highlight
  ctx.fillStyle = 'rgba(255,210,160,0.3)';
  ctx.fillRect(-vs(length/2), -vs(width/2), vs(length), vs(width*0.35));
  // Grain line
  ctx.fillStyle = '#6b3917';
  ctx.fillRect(-vs(length/2), vs(width*0.1), vs(length), vs(width*0.2));
  ctx.restore();
}

// ─── Draw 3D Shaded Pebble / Rock ─────────────────────────────
function drawPebble(x, y, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(vx(x) + vs(1.5), vy(y) + vs(1.5), vs(r * 1.1), vs(r * 0.75), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9e8568';
  ctx.beginPath();
  ctx.ellipse(vx(x), vy(y), vs(r), vs(r * 0.75), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,245,210,0.45)';
  ctx.beginPath();
  ctx.ellipse(vx(x) - vs(r * 0.3), vy(y) - vs(r * 0.25), vs(r * 0.45), vs(r * 0.35), 0, 0, Math.PI * 2);
  ctx.fill();
}

// ─── Draw Woodcutter Firewood Stack & Logs ────────────────────
function drawWoodPiles(x, y) {
  // Stacked cut logs
  drawPlank(x,      y,       0,    28, 6);
  drawPlank(x + 2,  y - 6,   0,    26, 6);
  drawPlank(x + 4,  y - 12,  0,    22, 6);
  drawPlank(x + 18, y - 2,   0.25, 20, 5);
  drawPlank(x - 12, y + 4,  -0.3,  22, 5);

  // Tree stump
  const sx = vx(x + 35);
  const sy = vy(y + 8);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, vs(10), vs(4), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6e3816';
  ctx.fillRect(sx - vs(8), sy - vs(14), vs(16), vs(14));
  ctx.fillStyle = '#d49b65';
  ctx.beginPath();
  ctx.ellipse(sx, sy - vs(14), vs(8), vs(3.5), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a4b22';
  ctx.beginPath();
  ctx.ellipse(sx, sy - vs(14), vs(4), vs(1.8), 0, 0, Math.PI * 2);
  ctx.fill();

  // Woodchips scatter
  ctx.fillStyle = '#e8b878';
  ctx.fillRect(sx - vs(14), sy - vs(4), vs(2.5), vs(1.5));
  ctx.fillRect(sx + vs(10), sy - vs(2), vs(2), vs(2));
  ctx.fillRect(sx - vs(8),  sy + vs(2), vs(3), vs(1.5));
}

// ─── Draw Blue/White Striped Awning for Top-Left Shop ──────────
function drawBlueShopAwning(cx, baseY, w, h) {
  const tx = vx(cx) - vs(w) / 2;
  const ty = vy(baseY) - vs(h);
  const tw = vs(w);
  const th = vs(h);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(vx(cx), vy(baseY), tw * 0.48, vs(6), 0, 0, Math.PI * 2);
  ctx.fill();

  // Striped roof (deep blue & warm white)
  const stripeCount = 6;
  const sw = tw / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2c4d7e' : '#e6ebd8';
    ctx.fillRect(tx + i * sw, ty + th * 0.25, sw, th * 0.75);
  }

  // Wooden counter shelf
  ctx.fillStyle = '#7a421d';
  ctx.fillRect(tx - vs(2), ty + th * 0.7, tw + vs(4), vs(6));

  // Support posts
  ctx.fillStyle = '#542b11';
  ctx.fillRect(tx + vs(3), ty + th * 0.25, vs(4), th * 0.75 + vs(10));
  ctx.fillRect(tx + tw - vs(7), ty + th * 0.25, vs(4), th * 0.75 + vs(10));
}

// ─── Draw Pixel-Art Wooden Barrel ─────────────────────────────
function drawBarrel(cx, baseY, w = 24, h = 32) {
  const bx = vx(cx) - vs(w) / 2;
  const by = vy(baseY) - vs(h);
  const bw = vs(w);
  const bh = vs(h);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(vx(cx), vy(baseY), bw * 0.55, vs(5), 0, 0, Math.PI * 2);
  ctx.fill();

  // Barrel wooden body (curved barrel bulge)
  ctx.fillStyle = '#8b4513';
  ctx.beginPath();
  ctx.ellipse(vx(cx), by + bh / 2, bw * 0.52, bh * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wood planks shading
  ctx.fillStyle = '#a65922';
  ctx.beginPath();
  ctx.ellipse(vx(cx), by + bh / 2, bw * 0.44, bh * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Left wood stave highlight
  ctx.fillStyle = 'rgba(255,200,150,0.3)';
  ctx.fillRect(bx + bw * 0.22, by + vs(3), vs(3), bh - vs(6));

  // Top circular lid
  ctx.fillStyle = '#b86b2e';
  ctx.beginPath();
  ctx.ellipse(vx(cx), by + vs(4), bw * 0.42, vs(4.5), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b320d';
  ctx.beginPath();
  ctx.ellipse(vx(cx), by + vs(4), bw * 0.34, vs(3), 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper & lower dark iron metal hoops
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(bx + bw * 0.08, by + bh * 0.24, bw * 0.84, vs(3.5));
  ctx.fillRect(bx + bw * 0.08, by + bh * 0.72, bw * 0.84, vs(3.5));

  // Metal rivets / highlights on hoops
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(bx + bw * 0.22, by + bh * 0.24, vs(2.5), vs(1.5));
  ctx.fillRect(bx + bw * 0.22, by + bh * 0.72, vs(2.5), vs(1.5));
}

// ─── Scene Constants ──────────────────────────────────────────
const TOP_HOUSES_Y   = 205;  // Base Y for top village street buildings (strictly above road at y=224)
const BOTTOM_HOUSE_Y = 530;  // Base Y for bottom-right house (sitting comfortably above bottom fence)
const FENCE_LINE_Y   = 595;  // Base Y for bottom palisade fence

// ─── Main Scene Draw ──────────────────────────────────────────
function drawScene(images) {
  // Building scales: large (2.1x - 2.3x) to fill frame like the reference
  const S_HOUSE = 2.15;
  const S_PROP  = 1.9;

  // 1. LEFT BOUNDARY PALISADE WALL (spans from top of screen to bottom fence)
  drawLeftPalisade(65, 0, FENCE_LINE_Y);

  // 2. TOP VILLAGE STREET (3 Continuous Large Buildings strictly above road)
  // ── Top-Left: Market Building (House + Stone Base + Blue Shop Awning)
  spr(images.market, 255, TOP_HOUSES_Y, S_HOUSE, '#4a90d9');
  drawBlueShopAwning(225, TOP_HOUSES_Y, 110, 75);
  drawHangingSign(100, 105);
  spr(images.torch,  375, TOP_HOUSES_Y - 15, S_PROP, '#f39c12');

  // ── Top-Center: Large Timber House / Inn
  spr(images.barn,   640, TOP_HOUSES_Y, S_HOUSE, '#8e44ad');

  // ── Top-Right: House with Green/White Awning
  spr(images.house, 1020, TOP_HOUSES_Y, S_HOUSE * 1.05, '#27ae60');
  drawStallAwning(880, TOP_HOUSES_Y, 115, 80);
  drawHangingSign(1120, 115);
  spr(images.torch, 1175, TOP_HOUSES_Y - 15, S_PROP, '#f39c12');

  // 3. LEFT YARD / WOODCUTTER WORKSHOP
  // ── Chopped wood piles, planks, stump, woodchips
  drawWoodPiles(145, 410);
  drawPlank(110, 310,  0.4,  35, 7);
  drawPlank(135, 340, -0.25, 30, 6);
  drawPlank(160, 480,  0.85, 28, 6);
  drawPlank(115, 520, -0.4,  32, 6);

  // ── Wooden Wheelbarrow / Cart in Left Yard (grounded near woodcutter)
  spr(images.cart, 260, 440, S_PROP, '#795548');

  // ── Stone Well with Blue Roof in Left Yard
  spr(images.well, 380, 470, S_PROP * 1.05, '#95a5a6');
  drawPebble(340, 485, 4);
  drawPebble(420, 490, 3);
  drawPebble(380, 510, 3.5);

  // 4. CENTER COURTYARD MARKET STALL & PROPS
  // ── Green/Yellow Canopy Stall
  drawMarketCanopy(640, 450, 115, 85);
  // Street lantern post beside stall
  spr(images.torch, 700, 495, S_PROP, '#f39c12');
  drawPebble(580, 490, 3);
  drawPebble(685, 515, 3.5);

  // 5. PLAYER CHARACTER (animated, camera-relative)
  drawPlayer(images.characters);

  // 6. BOTTOM-RIGHT LARGE HOUSE & PROPS (Clean foundation, no overlapping debris)
  // ── Large 2-Story Half-Timber House with Chimney
  spr(images.house,    1040, BOTTOM_HOUSE_Y, S_HOUSE * 1.1, '#27ae60');
  spr(images.torch,     880, BOTTOM_HOUSE_Y - 15, S_PROP, '#f39c12');
  spr(images.torch,    1200, BOTTOM_HOUSE_Y - 15, S_PROP, '#f39c12');

  // 7. BOTTOM PALISADE FENCE WITH ROAD GATE
  // ── Spans from left wall to right edge, with gate opening where vertical road exits (x = 704..864)
  drawBottomPalisade(80, 1260, FENCE_LINE_Y, 704, 856);
}

// ─── Player Sprite ───────────────────────────────────────────
function drawPlayer(sheet) {
  const char    = CHARACTERS[selectedChar];
  // Always use column 0 — this sheet has one sprite per cell,
  // adjacent columns are DIFFERENT characters, not walk frames.
  const tile    = charTile(0, char.row);

  // Camera-offset virtual position
  const cx    = player.x - camera.x;
  let   baseY = player.y - camera.y;

  // ── Walking bob: sine wave drives a small vertical offset
  let bobY   = 0;
  let scaleX = 1;
  let scaleY = 1;
  if (player.moving) {
    // ~8 steps/sec, amplitude 2.5 virtual px
    bobY   = Math.sin(player.walkTime * Math.PI * 8) * 2.5;
    // Slight squash-stretch in sync with the bob
    const sq = Math.sin(player.walkTime * Math.PI * 8);
    scaleX = 1 + sq * 0.04;
    scaleY = 1 - Math.abs(sq) * 0.05;
  }

  const pxScale = 4;  // 4× native 16 px = 64 px on virtual canvas
  const dw = Math.round(CHAR_SIZE * pxScale * scale * scaleX);
  const dh = Math.round(CHAR_SIZE * pxScale * scale * scaleY);
  const dx = Math.round(vx(cx) - dw / 2);
  const dy = Math.round(vy(baseY + bobY) - dh);

  // Shadow ellipse (shrinks/grows with bob)
  const shadowScale = 1 - Math.abs(bobY) * 0.04;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(vx(cx), vy(baseY), dw * 0.42 * shadowScale,
              Math.max(vs(4), dw * 0.07 * shadowScale), 0, 0, Math.PI * 2);
  ctx.fill();

  if (sheet) {
    ctx.save();
    if (player.facingLeft) {
      ctx.translate(dx + dw / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, tile.sx, tile.sy, CHAR_SIZE, CHAR_SIZE,
                   -dw / 2, dy, dw, dh);
    } else {
      ctx.drawImage(sheet, tile.sx, tile.sy, CHAR_SIZE, CHAR_SIZE,
                   dx, dy, dw, dh);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = char.accent;
    ctx.fillRect(dx, dy, dw, dh);
  }
}

// ─── CRT Scanlines ───────────────────────────────────────────
function drawScanlines() {
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 0; y < canvas.height; y += 3) {
    ctx.fillRect(0, y, canvas.width, 1);
  }
}

// ─── Letterbox bars (black outside virtual area) ─────────────
function drawBars() {
  // Empty — true full-screen mode without black bars
}

// ─── Character Select Screen ─────────────────────────────────
function drawCharSelect(images) {
  const now = Date.now();

  // Draw in virtual space (transform to actual via vx/vy/vs)
  // Background
  ctx.fillStyle = '#07101a';
  ctx.fillRect(vx(0), vy(0), vs(VW), vs(VH));

  // Grid lines
  const gridStep = vs(32);
  ctx.strokeStyle = 'rgba(57,255,106,0.04)';
  ctx.lineWidth   = 1;
  for (let x = vx(0); x <= vx(VW); x += gridStep) { ctx.beginPath(); ctx.moveTo(x, vy(0)); ctx.lineTo(x, vy(VH)); ctx.stroke(); }
  for (let y = vy(0); y <= vy(VH); y += gridStep) { ctx.beginPath(); ctx.moveTo(vx(0), y); ctx.lineTo(vx(VW), y); ctx.stroke(); }

  // Title
  const titleSz = Math.round(vs(36));
  ctx.fillStyle = '#39FF6A';
  ctx.font      = `bold ${titleSz}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('CHOOSE YOUR HERO', vx(VW / 2), vy(55));

  ctx.fillStyle = 'rgba(57,255,106,0.38)';
  ctx.font      = `${Math.round(vs(18))}px monospace`;
  ctx.fillText('CLICK  ·  ARROW KEYS  ·  PRESS  1 - 4  TO SELECT', vx(VW / 2), vy(78));

  // Cards
  for (let i = 0; i < CHARACTERS.length; i++) {
    const ch         = CHARACTERS[i];
    const cl         = cardLeft(i);
    const cc         = cl + CARD_W / 2;
    const isSelected = (i === selectedChar);
    const isHovered  = (i === hoveredChar) && !isSelected;
    const pulse      = isSelected ? (0.5 + 0.5 * Math.sin(now * 0.004)) : 0;

    // Card bg
    ctx.fillStyle = isSelected ? ch.shadow : (isHovered ? '#0d1824' : '#0b1018');
    ctx.fillRect(vx(cl), vy(CARD_Y), vs(CARD_W), vs(CARD_H));

    // Glow
    if (isSelected) {
      ctx.fillStyle   = ch.accent;
      ctx.globalAlpha = 0.07 + pulse * 0.06;
      ctx.fillRect(vx(cl+1), vy(CARD_Y+1), vs(CARD_W-2), vs(CARD_H-2));
      ctx.globalAlpha = 1;
    }

    // Sprite
    const SPR = Math.round(vs(CARD_W * 0.68));
    const sdx = Math.round(vx(cc) - SPR / 2);
    const sdy = Math.round(vy(CARD_Y + CARD_H * 0.07));
    if (images && images.characters) {
      ctx.drawImage(images.characters, 0, ch.row * CHAR_STEP, CHAR_SIZE, CHAR_SIZE, sdx, sdy, SPR, SPR);
    } else {
      ctx.fillStyle = ch.accent + '88';
      ctx.fillRect(sdx, sdy, SPR, SPR);
    }

    // Border
    if (isSelected) {
      ctx.strokeStyle = ch.accent;
      ctx.lineWidth   = Math.max(2, vs(3));
      ctx.globalAlpha = 0.55 + pulse * 0.45;
      ctx.strokeRect(vx(cl)+1, vy(CARD_Y)+1, vs(CARD_W)-2, vs(CARD_H)-2);
      ctx.globalAlpha = 1;
      ctx.lineWidth   = 1;
      ctx.fillStyle   = ch.accent;
      ctx.fillRect(vx(cl), vy(CARD_Y), vs(CARD_W), vs(4));
    } else {
      ctx.strokeStyle = isHovered ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth   = 1;
      ctx.strokeRect(vx(cl)+0.5, vy(CARD_Y)+0.5, vs(CARD_W)-1, vs(CARD_H)-1);
    }

    // Badge
    const badgeSz = Math.round(vs(16));
    ctx.fillStyle = isSelected ? ch.accent : 'rgba(255,255,255,0.2)';
    ctx.font      = `bold ${badgeSz}px monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(String(i+1), vx(cl + CARD_W - 10), vy(CARD_Y + 22));

    // Name
    const nameSz = Math.round(vs(20));
    const nameY  = sdy + SPR + Math.round(vs(16));
    ctx.fillStyle = isSelected ? ch.accent : (isHovered ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.45)');
    ctx.font      = `bold ${nameSz}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(ch.name, vx(cc), nameY);

    // Desc
    ctx.fillStyle = isSelected ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.22)';
    ctx.font      = `${Math.round(vs(14))}px monospace`;
    ctx.fillText(ch.desc, vx(cc), nameY + nameSz + Math.round(vs(4)));

    // Arrow
    if (isSelected) {
      ctx.fillStyle   = ch.accent;
      ctx.globalAlpha = 0.6 + pulse * 0.4;
      ctx.font        = `bold ${nameSz}px monospace`;
      ctx.fillText('▼', vx(cc), vy(CARD_Y + CARD_H) - Math.round(vs(14)));
      ctx.globalAlpha = 1;
    }
  }

  ctx.textAlign = 'left';

  // CTA
  const ctaSz    = Math.round(vs(22));
  const ctaPulse = 0.55 + 0.45 * Math.sin(now * 0.0025);
  ctx.globalAlpha = ctaPulse;
  ctx.fillStyle   = '#39FF6A';
  ctx.font        = `bold ${ctaSz}px monospace`;
  ctx.textAlign   = 'center';
  ctx.fillText('▶  PRESS ENTER TO PLAY  ◀', vx(VW / 2), vy(VH - 28));
  ctx.globalAlpha = 1;
  ctx.textAlign   = 'left';
}

// ─── Input ───────────────────────────────────────────────────
// Convert actual mouse coords → virtual coords
function toVirtual(e) {
  const rect = canvas.getBoundingClientRect();
  const cx   = (e.clientX - rect.left) * (canvas.width  / rect.width);
  const cy   = (e.clientY - rect.top)  * (canvas.height / rect.height);
  return {
    vx: (cx - offsetX) / scale,
    vy: (cy - offsetY) / scale,
  };
}

canvas.addEventListener('mousemove', e => {
  if (gameState !== 'select') return;
  const { vx: mx, vy: my } = toVirtual(e);
  hoveredChar         = charIndexAt(mx, my);
  canvas.style.cursor = hoveredChar >= 0 ? 'pointer' : 'default';
});

canvas.addEventListener('mouseleave', () => { hoveredChar = -1; });

canvas.addEventListener('click', e => {
  if (gameState !== 'select') return;
  const { vx: mx, vy: my } = toVirtual(e);
  const idx = charIndexAt(mx, my);
  if (idx >= 0) { selectedChar = idx; startGame(); }
});

document.addEventListener('keydown', e => {
  if (gameState === 'select') {
    if (e.key >= '1' && e.key <= '4') {
      selectedChar = parseInt(e.key, 10) - 1;
      startGame();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectedChar = (selectedChar - 1 + CHARACTERS.length) % CHARACTERS.length;
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectedChar = (selectedChar + 1) % CHARACTERS.length;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startGame();
    }
  } else if (gameState === 'playing') {
    // Prevent page scroll while playing
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) {
      e.preventDefault();
    }
  }
  keys[e.key] = true;
});

document.addEventListener('keyup', e => {
  keys[e.key] = false;
});

function startGame() {
  gameState           = 'playing';
  canvas.style.cursor = 'default';
  hoveredChar         = -1;
  // Reset player to a good starting spot on the road
  player.x = 780;
  player.y = 340;
  camera.x = 0;
  camera.y = 0;
}

// ─── AABB Collision helper ───────────────────────────────────
// Returns true if moving the player's feet-rect by (dx, dy) would collide.
// Player hitbox: 10px wide, 8px tall, centred under the feet.
const PLAYER_HW = 10;  // half-width
const PLAYER_HH = 8;   // half-height (feet area)

function rectOverlap(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

function collidesAt(nx, ny) {
  const px1 = nx - PLAYER_HW;
  const py1 = ny - PLAYER_HH;
  const px2 = nx + PLAYER_HW;
  const py2 = ny + PLAYER_HH;
  for (const c of COLLIDERS) {
    if (rectOverlap(px1, py1, px2, py2, c.x, c.y, c.x + c.w, c.y + c.h)) {
      return true;
    }
  }
  // World hard boundaries
  if (nx < 80 || nx > VW - 20 || ny < 5 || ny > VH - 5) return true;
  return false;
}

// ─── Update player movement ───────────────────────────────────
let lastTime = -1;  // -1 = not yet initialised
function updatePlayer(dt) {
  const moveLeft  = keys['ArrowLeft']  || keys['a'] || keys['A'];
  const moveRight = keys['ArrowRight'] || keys['d'] || keys['D'];
  const moveUp    = keys['ArrowUp']    || keys['w'] || keys['W'];
  const moveDown  = keys['ArrowDown']  || keys['s'] || keys['S'];

  let dx = 0;
  let dy = 0;
  if (moveLeft)  dx -= 1;
  if (moveRight) dx += 1;
  if (moveUp)    dy -= 1;
  if (moveDown)  dy += 1;

  player.moving = dx !== 0 || dy !== 0;

  // Normalise diagonal
  if (dx !== 0 && dy !== 0) {
    dx *= 0.7071;
    dy *= 0.7071;
  }

  // Facing direction
  if (moveLeft)  player.facingLeft = true;
  if (moveRight) player.facingLeft = false;

  // Walk timer (drives bob animation)
  if (player.moving) {
    player.walkTime += dt;
  } else {
    // Snap back to rest position smoothly
    player.walkTime = 0;
  }

  // Attempt X then Y movement separately (slide along walls)
  const speed = PLAYER_SPEED * dt;
  const nx = player.x + dx * speed;
  const ny = player.y + dy * speed;

  if (!collidesAt(nx, player.y)) player.x = nx;
  if (!collidesAt(player.x, ny)) player.y = ny;

  // Camera: keep world fixed (world fits in viewport)
  camera.x = 0;
  camera.y = 0;
}

// ─── Game Loop ───────────────────────────────────────────────
let images = null;

function gameLoop(timestamp) {
  // First frame: lastTime is -1, so dt = 0 (no jump on first tick)
  const dt = lastTime < 0 ? 0 : Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (gameState === 'select') {
    drawCharSelect(images);
  } else {
    updatePlayer(dt);
    drawGround(images);
    drawScene(images);

    // ── HUD: movement hints
    ctx.save();
    ctx.fillStyle  = 'rgba(0,0,0,0.45)';
    ctx.fillRect(vx(8), vy(VH - 28), vs(220), vs(20));
    ctx.fillStyle  = 'rgba(255,255,255,0.6)';
    ctx.font       = `${Math.round(vs(11))}px monospace`;
    ctx.textAlign  = 'left';
    ctx.fillText('WASD / Arrow Keys to move', vx(14), vy(VH - 14));
    ctx.restore();
  }

  // drawScanlines(); // removed — cleaner pixel-art look without CRT overlay
  drawBars();
  requestAnimationFrame(gameLoop);
}

// ─── Boot ────────────────────────────────────────────────────
function showLoadingScreen() {
  ctx.fillStyle = '#07101a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#39FF6A';
  ctx.font      = `${Math.round(Math.min(canvas.width, canvas.height) / 30)}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('LOADING...', canvas.width / 2, canvas.height / 2);
  ctx.textAlign = 'left';
}

showLoadingScreen();
loadImages(ASSETS).then(loaded => {
  images = loaded;
  console.log('[CyberVillage] Assets loaded.');
  requestAnimationFrame(gameLoop);
});
