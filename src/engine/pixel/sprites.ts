import { getPixelGuildPalette, ROLE_COSTUMES } from './palette.ts';

export type CharacterPose = 'idle' | 'walk' | 'work' | 'carry' | 'sleep' | 'cheer' | 'alert';

interface PixelPainter {
  px: (x: number, y: number, color: string) => void;
  rect: (x: number, y: number, w: number, h: number, color: string) => void;
  box: (x: number, y: number, w: number, h: number, fill: string, outline: string) => void;
  roundBox: (x: number, y: number, w: number, h: number, fill: string, outline: string) => void;
  bevelPanel: (
    x: number,
    y: number,
    w: number,
    h: number,
    topCol: string,
    faceCol: string,
    shadeCol: string,
    outline: string,
  ) => void;
}

function createOffscreen(w: number, h: number, draw: (p: PixelPainter) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  };
  const rect = (x: number, y: number, rw: number, rh: number, color: string) => {
    if (rw <= 0 || rh <= 0) return;
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(rw), Math.floor(rh));
  };
  const box = (x: number, y: number, rw: number, rh: number, fill: string, outline: string) => {
    rect(x, y, rw, rh, outline);
    if (rw > 2 && rh > 2) rect(x + 1, y + 1, rw - 2, rh - 2, fill);
  };
  const roundBox = (x: number, y: number, rw: number, rh: number, fill: string, outline: string) => {
    rect(x + 1, y, rw - 2, rh, outline);
    rect(x, y + 1, rw, rh - 2, outline);
    if (rw > 2 && rh > 2) {
      rect(x + 1, y + 1, rw - 2, rh - 2, fill);
    }
  };
  const bevelPanel = (
    x: number,
    y: number,
    rw: number,
    rh: number,
    topCol: string,
    faceCol: string,
    shadeCol: string,
    outline: string,
  ) => {
    roundBox(x, y, rw, rh, faceCol, outline);
    if (rw > 4 && rh > 4) {
      rect(x + 2, y + 1, rw - 4, 2, topCol);
      rect(x + 2, y + rh - 3, rw - 4, 2, shadeCol);
    }
  };

  draw({ px, rect, box, roundBox, bevelPanel });
  return c;
}

export class PixelSpriteAtlas {
  private readonly cache = new Map<string, HTMLCanvasElement>();

  private cached(key: string, w: number, h: number, draw: (p: PixelPainter) => void): HTMLCanvasElement {
    let hit = this.cache.get(key);
    if (!hit) {
      hit = createOffscreen(w, h, draw);
      this.cache.set(key, hit);
    }
    return hit;
  }

  /**
   * High-detail 28x36 chibi JRPG character sprite with layered hair, iris catchlights,
   * shaded collared attire, expressive animation poses, and bespoke class headgear.
   */
  getCharacter(roleIndex: number, pose: CharacterPose, frame: number): HTMLCanvasElement {
    const rIdx = Math.abs(roleIndex) % ROLE_COSTUMES.length;
    const f = Math.abs(frame) % 4;
    const key = `hdchar:${rIdx}:${pose}:${f}`;
    return this.cached(key, 28, 36, ({ px, rect, roundBox }) => {
      const c = ROLE_COSTUMES[rIdx];
      const ol = '#140f20';

      const bob =
        pose === 'walk'
          ? f === 1 || f === 3
            ? -1
            : 0
          : pose === 'cheer'
            ? f % 2 === 0
              ? -3
              : 0
            : pose === 'work'
              ? f % 2 === 0
                ? 0
                : 1
              : pose === 'idle' && f % 2 === 1
                ? 1
                : 0;

      const hy = 7 + bob; // head top
      const ty = 20 + bob; // torso top

      // ---- Back Cape for Wizard (role 1) ----
      if (rIdx === 1) {
        const sway = pose === 'walk' ? (f === 1 ? -1 : f === 3 ? 1 : 0) : 0;
        roundBox(7 + sway, ty + 1, 14, 11, c.outfitDeep, ol);
        rect(9 + sway, ty + 3, 10, 7, c.outfitMain);
      }

      // ---- Legs & Rounded Boots ----
      if (pose === 'sleep') {
        roundBox(8, 30, 5, 4, c.shoes, ol);
        roundBox(15, 30, 5, 4, c.shoes, ol);
      } else {
        const lLift = pose === 'walk' && f === 1 ? -2 : 0;
        const rLift = pose === 'walk' && f === 3 ? -2 : 0;
        const lShift = pose === 'walk' && f === 1 ? -1 : 0;
        const rShift = pose === 'walk' && f === 3 ? 1 : 0;

        // Pants
        rect(9 + lShift, 28 + lLift, 4, 4, ol);
        rect(10 + lShift, 28 + lLift, 2, 3, c.pants);
        rect(15 + rShift, 28 + rLift, 4, 4, ol);
        rect(16 + rShift, 28 + rLift, 2, 3, c.pants);

        // Boots with highlight toe
        roundBox(8 + lShift, 31 + lLift, 5, 4, c.shoes, ol);
        px(9 + lShift, 32 + lLift, '#64748b');
        roundBox(15 + rShift, 31 + rLift, 5, 4, c.shoes, ol);
        px(16 + rShift, 32 + rLift, '#64748b');
      }

      // ---- Torso & Shaded Jacket / Tunic ----
      roundBox(7, ty, 14, 10, c.outfitMain, ol);
      // Shoulder sunlit highlight
      rect(9, ty + 1, 10, 2, c.outfitLight);
      // Lower hem shading & belt
      rect(8, ty + 7, 12, 2, c.outfitDeep);
      rect(8, ty + 6, 12, 1, '#1e1628');
      rect(13, ty + 6, 2, 1, c.hatTrim); // belt buckle!
      // White undershirt V-collar & center zipper
      rect(12, ty + 1, 4, 2, '#fffdf7');
      rect(13, ty + 3, 2, 3, c.outfitDeep);
      px(13, ty + 3, c.hatTrim);

      // ---- Arms & Hands ----
      if (pose === 'cheer' || pose === 'carry') {
        roundBox(4, ty - 4, 4, 7, c.outfitLight, ol);
        rect(5, ty - 4, 2, 2, c.skin);
        roundBox(20, ty - 4, 4, 7, c.outfitLight, ol);
        rect(21, ty - 4, 2, 2, c.skin);
      } else if (pose === 'work') {
        const lOff = f % 2 === 0 ? 0 : 2;
        const rOff = f % 2 === 0 ? 2 : 0;
        roundBox(4, ty + 1 + lOff, 4, 5, c.outfitMain, ol);
        rect(5, ty + 4 + lOff, 2, 2, c.skin);
        roundBox(20, ty + 1 + rOff, 4, 5, c.outfitMain, ol);
        rect(21, ty + 4 + rOff, 2, 2, c.skin);
      } else {
        const swing = pose === 'walk' ? (f === 1 ? -1 : f === 3 ? 1 : 0) : 0;
        roundBox(4, ty + 1 + swing, 4, 7, c.outfitMain, ol);
        rect(5, ty + 2 + swing, 2, 2, c.outfitLight);
        rect(5, ty + 5 + swing, 2, 2, c.skin);
        roundBox(20, ty + 1 - swing, 4, 7, c.outfitMain, ol);
        rect(21, ty + 2 - swing, 2, 2, c.outfitLight);
        rect(21, ty + 5 - swing, 2, 2, c.skin);
      }

      // ---- Head Base (Rounded Chibi Sculpt) ----
      roundBox(6, hy, 16, 13, c.skin, ol);
      // Warm chin shadow & ears
      rect(8, hy + 11, 12, 1, c.skinShadow);
      px(7, hy + 10, c.skinShadow);
      px(20, hy + 10, c.skinShadow);
      rect(5, hy + 6, 2, 3, ol);
      px(6, hy + 7, c.skinShadow);
      rect(21, hy + 6, 2, 3, ol);
      px(21, hy + 7, c.skinShadow);

      // ---- Layered 3-Tone Hair (Bangs + Side Locks + Highlight Band) ----
      roundBox(6, hy - 1, 16, 6, c.hairMain, ol);
      rect(8, hy, 12, 2, c.hairLight); // glossy anime hair highlight
      rect(7, hy + 4, 3, 4, c.hairDark); // left side lock
      rect(18, hy + 4, 3, 4, c.hairDark); // right side lock
      // Textured bangs over forehead
      rect(9, hy + 4, 3, 2, c.hairMain);
      rect(13, hy + 4, 2, 2, c.hairDark);
      rect(16, hy + 4, 2, 2, c.hairMain);
      // Cute ahoge (呆毛)
      px(13, hy - 2, ol);
      px(14, hy - 2, c.hairLight);

      // ---- Expressive JRPG Eyes & Rosy Cheeks ----
      if (pose === 'sleep') {
        rect(9, hy + 8, 3, 1, ol);
        rect(16, hy + 8, 3, 1, ol);
        px(13, hy + 10, '#d97777');
      } else if (pose === 'cheer') {
        // Happy ^ ^ eyes
        px(9, hy + 8, ol);
        px(10, hy + 7, ol);
        px(11, hy + 8, ol);
        px(16, hy + 8, ol);
        px(17, hy + 7, ol);
        px(18, hy + 8, ol);
        rect(13, hy + 10, 2, 1, '#e11d48');
      } else {
        const blink = pose === 'idle' && f === 3;
        if (blink) {
          rect(9, hy + 8, 3, 1, ol);
          rect(16, hy + 8, 3, 1, ol);
        } else {
          // 3x3 shaded iris eyes with white catchlight!
          rect(9, hy + 6, 3, 4, ol);
          rect(10, hy + 7, 2, 2, c.eyeColor);
          px(10, hy + 7, '#ffffff');
          rect(16, hy + 6, 3, 4, ol);
          rect(16, hy + 7, 2, 2, c.eyeColor);
          px(16, hy + 7, '#ffffff');
        }
        // Soft blush pixels
        rect(8, hy + 9, 2, 1, '#ff9aa2');
        rect(18, hy + 9, 2, 1, '#ff9aa2');
        // Tiny smile / surprised mouth
        if (pose === 'alert') {
          rect(13, hy + 10, 2, 2, '#c85a5a');
        } else {
          rect(13, hy + 10, 2, 1, '#c97b63');
        }
      }

      // Sweat drop on alert
      if (pose === 'alert' && f % 2 === 0) {
        rect(22, hy + 2, 2, 4, '#38d9f5');
        px(22, hy + 2, '#ffffff');
      }

      // ---- Bespoke Detailed Class Headgear ----
      if (rIdx === 0) {
        // 总工程师: Golden Studio Headphones with glowing cyan LED earcups!
        rect(6, hy - 2, 16, 2, ol);
        rect(7, hy - 1, 14, 1, c.hatMain);
        rect(9, hy - 1, 10, 1, c.hatTrim);
        roundBox(4, hy + 4, 4, 6, c.hatMain, ol);
        rect(5, hy + 5, 2, 4, '#38d9f5');
        roundBox(20, hy + 4, 4, 6, c.hatMain, ol);
        rect(21, hy + 5, 2, 4, '#38d9f5');
      } else if (rIdx === 1) {
        // 架构法师: Curved Pointed Starry Wizard Hat
        roundBox(3, hy + 1, 22, 3, c.hatMain, ol);
        rect(5, hy + 2, 18, 1, c.hatDark);
        roundBox(7, hy - 3, 14, 5, c.hatMain, ol);
        rect(8, hy, 12, 2, c.hatTrim); // gold band
        rect(13, hy, 2, 2, '#fffdf7'); // buckle shine
        roundBox(10, hy - 6, 8, 4, c.hatMain, ol);
        rect(13, hy - 7, 5, 2, ol);
        rect(14, hy - 6, 3, 1, c.hatTrim);
      } else if (rIdx === 2) {
        // 安全侦察官: Emerald Ranger Beret + Gold Feather + Monocle
        roundBox(6, hy - 3, 17, 5, c.hatMain, ol);
        rect(8, hy - 2, 12, 2, c.hatTrim);
        rect(19, hy - 4, 3, 3, '#ffd147'); // golden badge/feather
        // Monocle rim over right eye
        rect(15, hy + 6, 5, 1, '#ffd147');
        px(19, hy + 9, '#ffd147');
      } else if (rIdx === 3) {
        // 铁匠工程师: Ribbed Yellow Construction Hard-Hat + Headlamp
        roundBox(5, hy, 18, 3, c.hatMain, ol);
        roundBox(7, hy - 4, 14, 5, c.hatMain, ol);
        rect(9, hy - 3, 10, 2, c.hatTrim);
        rect(13, hy - 4, 2, 4, c.hatDark); // center rib
        boxLight(12, hy - 1, 4, 3, '#e0f2fe', ol, rect); // headlamp!
      } else {
        // 雷达斥候: Crimson Ninja Headband + Metal Crest + Layered Scarf
        rect(6, hy + 2, 16, 3, c.hatMain);
        rect(11, hy + 2, 6, 3, '#94a3b8');
        rect(12, hy + 3, 4, 1, '#ffffff');
        // Fluttering crimson scarf around neck
        roundBox(7, ty - 1, 14, 4, c.hatMain, ol);
        rect(9, ty, 10, 2, c.hatTrim);
        rect(20, ty + 1, 5, 3, c.hatMain);
        rect(22, ty + 3 + (f % 2), 4, 2, c.hatDark);
      }
    });
  }

  /**
   * 86x52 Executive Cortex Battlestation: curved oak desk, 3 angled animated monitors,
   * RGB mechanical keyboard, brass banker's lamp, steaming ceramic mug, swivel chair.
   */
  getCortexDesk(theme: 'dark' | 'light', frame: number, active: boolean, error: boolean): HTMLCanvasElement {
    const f = Math.abs(frame) % 4;
    const key = `hdcortex:${theme}:${f}:${active ? 1 : 0}:${error ? 1 : 0}`;
    return this.cached(key, 86, 52, ({ px, rect, box, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);

      // Desk legs & base shadow
      rect(6, 44, 6, 7, p.outline);
      rect(7, 44, 4, 6, p.woodDeep);
      rect(74, 44, 6, 7, p.outline);
      rect(75, 44, 4, 6, p.woodDeep);

      // Main oak battlestation slab with 3/4 depth
      bevelPanel(2, 18, 82, 28, p.woodHighlight, p.woodLight, p.woodMid, p.outline);
      // Subtle wood grain streaks on tabletop
      rect(8, 22, 24, 1, p.woodMid);
      rect(46, 26, 28, 1, p.woodMid);
      rect(14, 31, 18, 1, p.woodMid);

      // Front cabinet drawers with brass handles
      rect(4, 36, 78, 9, p.woodDark);
      rect(4, 35, 78, 1, p.woodDeep);
      box(7, 37, 20, 7, p.woodMid, p.woodDeep);
      rect(14, 40, 6, 2, p.gold);
      box(59, 37, 20, 7, p.woodMid, p.woodDeep);
      rect(66, 40, 6, 2, p.gold);
      // Center knee recess
      rect(29, 36, 28, 9, p.woodDeep);

      // Desk mat (dark charcoal pad)
      roundBox(24, 24, 38, 11, '#1e2436', p.outlineSoft);

      // RGB Mechanical Keyboard + Mouse
      box(28, 26, 24, 7, p.metalDark, p.outline);
      rect(30, 27, 20, 2, p.metalLight);
      rect(30, 30, 18, 2, active ? p.cyan : p.metalMid);
      if (active) {
        rect(29, 33, 22, 1, f % 2 === 0 ? p.cyan : p.purple);
      }
      roundBox(55, 27, 5, 6, p.metalLight, p.outline);
      px(57, 28, active ? p.cyan : p.gold);

      // Brass Banker's Lamp on left corner
      rect(7, 27, 6, 3, p.gold);
      rect(9, 21, 2, 6, p.gold);
      roundBox(5, 17, 10, 5, p.green, p.outline);
      rect(6, 18, 8, 2, '#6ee7b7');

      // Steaming Ceramic Coffee Mug on right corner
      roundBox(69, 25, 8, 8, p.white, p.outline);
      rect(70, 26, 6, 2, '#6b3e26');
      rect(77, 27, 2, 4, p.outline);
      px(72 + (f % 2), 22, 'rgba(255,255,255,0.75)');
      px(74 - (f % 2), 20, 'rgba(255,255,255,0.5)');

      // Triple Glowing Monitors!
      const screenBg = error ? '#3d0c19' : active ? '#0b192c' : '#182130';
      const drawMonitor = (mx: number, my: number, mw: number, mh: number, accent: string, style: 'code' | 'wave' | 'bars') => {
        // Stand pole & base
        rect(mx + Math.floor(mw / 2) - 2, my + mh, 4, 4, p.metalDark);
        rect(mx + Math.floor(mw / 2) - 5, my + mh + 3, 10, 2, p.outline);
        // Bezel & screen
        roundBox(mx, my, mw, mh, p.metalDark, p.outline);
        rect(mx + 2, my + 2, mw - 4, mh - 4, screenBg);
        // Glass corner sheen
        px(mx + 2, my + 2, 'rgba(255,255,255,0.35)');
        px(mx + 3, my + 2, 'rgba(255,255,255,0.2)');
        // Power LED
        px(mx + mw - 3, my + mh - 2, error ? p.red : p.green);

        if (error) {
          rect(mx + 4, my + 4, mw - 8, 3, p.red);
          rect(mx + 5, my + 9, mw - 10, 2, p.white);
          return;
        }
        if (!active) {
          rect(mx + 4, my + 5, 5, 1, accent);
          if (f % 2 === 0) rect(mx + 10, my + 5, 2, 2, accent);
          return;
        }
        if (style === 'code') {
          for (let r = 0; r < 5; r += 1) {
            const len = 4 + ((r * 5 + f * 3) % Math.max(4, mw - 10));
            rect(mx + 4, my + 4 + r * 2, Math.min(mw - 8, len), 1, r % 2 === 0 ? accent : p.gold);
          }
        } else if (style === 'wave') {
          for (let c = 0; c < mw - 8; c += 2) {
            const h = 2 + Math.floor((Math.sin(c * 0.6 + f * 1.4) * 0.5 + 0.5) * 6);
            rect(mx + 4 + c, my + mh - 4 - h, 1, h, c % 4 === 0 ? p.cyan : p.green);
          }
        } else {
          for (let b = 0; b < 4; b += 1) {
            const bh = 3 + ((b * 3 + f * 2) % 7);
            rect(mx + 4 + b * 4, my + mh - 4 - bh, 3, bh, b % 2 === 0 ? p.purple : p.pink);
          }
        }
      };

      drawMonitor(9, 4, 21, 16, p.green, 'code');
      drawMonitor(32, 1, 22, 18, p.cyan, 'wave');
      drawMonitor(56, 4, 21, 16, p.purple, 'bars');
    });
  }

  /** 48x36 Cozy Subagent Craft Desk */
  getSubDesk(theme: 'dark' | 'light', frame: number, active: boolean): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hdsubdesk:${theme}:${f}:${active ? 1 : 0}`;
    return this.cached(key, 48, 36, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Legs
      rect(5, 30, 4, 5, p.outline);
      rect(39, 30, 4, 5, p.outline);
      // Tabletop
      bevelPanel(2, 14, 44, 18, p.woodHighlight, p.woodLight, p.woodMid, p.outline);
      rect(4, 26, 40, 5, p.woodDark);
      // Monitor
      roundBox(14, 2, 20, 15, p.metalDark, p.outline);
      rect(16, 4, 16, 11, active ? '#0c1b2e' : '#1e293b');
      rect(22, 17, 4, 2, p.outline);
      if (active) {
        rect(18, 6, 8 + f * 3, 1, p.cyan);
        rect(18, 9, 10 - f * 2, 1, p.green);
        rect(18, 12, 6 + f * 2, 1, p.gold);
      } else {
        px(18, 7, p.cyan);
      }
      // Keyboard & mini lamp
      rect(16, 20, 15, 4, p.metalDark);
      rect(17, 21, 13, 1, p.metalLight);
      roundBox(5, 11, 6, 6, p.gold, p.outline);
      rect(7, 17, 2, 3, p.woodDeep);
      // Mini succulent pot
      roundBox(37, 15, 6, 5, '#c25934', p.outline);
      rect(38, 12, 4, 4, '#22c55e');
    });
  }

  /** 50x44 Tall Arched Mahogany Bookshelf packed with shaded books & glowing bottles */
  getBookshelf(theme: 'dark' | 'light', heatLevel: number, active: boolean): HTMLCanvasElement {
    const hBucket = heatLevel > 0.65 ? 2 : heatLevel > 0.3 ? 1 : 0;
    const key = `hdshelf:${theme}:${hBucket}:${active ? 1 : 0}`;
    return this.cached(key, 50, 44, ({ px, rect, box, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Decorative cornice top & main mahogany cabinet
      bevelPanel(2, 5, 46, 37, p.woodHighlight, p.woodMid, p.woodDeep, p.outline);
      rect(1, 4, 48, 4, p.outline);
      rect(2, 5, 46, 2, p.woodHighlight);
      // Feet
      rect(4, 41, 6, 3, p.outline);
      rect(40, 41, 6, 3, p.outline);

      // 3 deeply shaded library shelves
      const shelfYs = [10, 20, 30];
      const bookCols = [
        [p.red, '#ff8fa3'],
        [p.cyan, '#a5f3fc'],
        [p.gold, '#fef08a'],
        [p.green, '#86efac'],
        [p.purple, '#ddd6fe'],
        [p.orange, '#fed7aa'],
      ];

      shelfYs.forEach((sy, sIdx) => {
        rect(5, sy, 40, 8, '#171014');
        rect(5, sy + 8, 40, 2, p.woodLight);
        let bx = 6;
        let bi = sIdx * 5;
        while (bx < 42) {
          if (sIdx === 1 && bx >= 33 && bx <= 36) {
            // Glowing magical rune glass bottle on middle shelf!
            box(34, sy + 2, 6, 6, p.cyan, p.outline);
            rect(35, sy + 4, 4, 3, '#38bdf8');
            px(35, sy + 3, '#ffffff');
            bx += 8;
            continue;
          }
          const bw = 3 + (bi % 2);
          if (bx + bw > 44) break;
          const bh = 6 + (bi % 3 === 0 ? 2 : bi % 2);
          const pair = bookCols[bi % bookCols.length];
          rect(bx, sy + (8 - bh), bw, bh, pair[0]);
          rect(bx, sy + (8 - bh), 1, bh, pair[1]); // spine highlight
          px(bx + 1, sy + (8 - bh) + 2, p.gold); // gold book lettering
          bx += bw + 1;
          bi += 1;
        }
      });

      // Top parchment scroll stacks when edited
      if (hBucket >= 1) {
        roundBox(6, 0, 14, 5, '#fff8dc', p.outline);
        rect(12, 1, 2, 3, p.red);
      }
      if (hBucket >= 2) {
        roundBox(26, 0, 16, 5, p.gold, p.outline);
        rect(33, 1, 2, 3, p.orange);
      }
      if (active) {
        rect(5, 40, 40, 2, p.green);
      }
    });
  }

  /** 58x48 Layered Stone-Brick Blacksmith Shell Forge + Anvil + Water Barrel */
  getShellForge(theme: 'dark' | 'light', frame: number, active: boolean): HTMLCanvasElement {
    const f = Math.abs(frame) % 4;
    const key = `hdforge:${theme}:${f}:${active ? 1 : 0}`;
    return this.cached(key, 58, 48, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Chimney flue
      bevelPanel(10, 0, 18, 10, p.stoneLight, p.stoneMid, p.stoneDark, p.outline);
      if (active) {
        // Rising smoke puffs
        rect(15 + (f % 2), 0, 4, 2, 'rgba(203,213,225,0.55)');
      }
      // Vaulted stone furnace body
      bevelPanel(2, 8, 34, 34, p.stoneLight, p.stoneMid, p.stoneDark, p.outline);
      // Individual brick mortar lines
      for (let by = 12; by < 22; by += 5) {
        rect(4, by, 30, 1, p.stoneDark);
        for (let bx = 8 + ((by % 10) * 1); bx < 32; bx += 9) {
          rect(bx, by - 4, 1, 4, p.stoneDark);
        }
      }
      // Arched hearth firebox
      roundBox(7, 21, 24, 19, '#120a10', p.outline);
      // Glowing ember coal bed
      rect(9, 36, 20, 3, '#7f1d1d');
      rect(11, 37, 16, 2, p.red);
      // Multi-layered animated roaring flames!
      const hOuter = active ? 13 + (f % 2) * 3 : 7;
      roundBox(10, 38 - hOuter, 18, hOuter, p.red, '#7f1d1d');
      const hMid = Math.max(4, hOuter - 3);
      rect(12, 38 - hMid, 14, hMid, p.orange);
      const hCore = Math.max(2, hOuter - 6);
      rect(15, 38 - hCore, 8, hCore, p.gold);
      if (active) {
        rect(17, 38 - Math.max(2, hCore - 2), 4, 3, p.white);
        px(13 + f * 3, 22, p.gold);
        px(24 - f * 2, 19, p.orange);
      }

      // Horned Steel Anvil on right
      roundBox(39, 25, 17, 7, p.metalMid, p.outline);
      rect(40, 26, 15, 2, p.metalSpec); // metallic specular highlight!
      rect(37, 27, 3, 3, p.metalLight); // anvil horn
      roundBox(43, 32, 9, 8, p.metalDark, p.outline);
      roundBox(39, 39, 17, 5, p.metalMid, p.outline);

      // Wooden Quenching Water Bucket
      roundBox(41, 10, 13, 13, p.woodMid, p.outline);
      rect(42, 11, 11, 4, '#0ea5e9');
      rect(44, 12, 6, 1, '#bae6fd');
      rect(42, 17, 11, 2, p.metalDark); // iron hoop
    });
  }

  /** 50x42 Arched Cottage Window + Brass Rooftop Dish + Birdhouse Perch */
  getWebWindow(theme: 'dark' | 'light', frame: number, active: boolean): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hdweb:${theme}:${f}:${active ? 1 : 0}`;
    return this.cached(key, 50, 42, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Outer timber window frame
      bevelPanel(4, 6, 42, 28, p.woodHighlight, p.woodMid, p.woodDark, p.outline);
      // Sky gradient inside pane
      rect(8, 10, 34, 10, p.windowSkyTop);
      rect(8, 20, 34, 10, p.windowSkyBot);
      if (theme === 'dark') {
        px(12, 13, p.gold);
        px(19, 12, p.white);
        px(35, 14, p.gold);
        rect(30, 12, 3, 3, p.gold); // crescent moon
        rect(31, 12, 2, 2, p.windowSkyTop);
      } else {
        roundBox(11, 13, 10, 4, p.white, p.windowSkyBot);
        roundBox(27, 16, 11, 4, p.white, p.windowSkyBot);
      }
      // Cross muntins
      rect(24, 10, 2, 20, p.woodDark);
      rect(8, 19, 34, 2, p.woodDark);
      // Wide wooden window ledge perch
      bevelPanel(2, 32, 46, 8, p.woodHighlight, p.woodLight, p.woodDark, p.outline);
      // Brass satellite/radio dish mounted on top right
      roundBox(34, 0, 12, 10, p.metalLight, p.outline);
      rect(36, 2, 8, 6, p.metalSpec);
      px(40, 4, active && f === 0 ? p.cyan : p.gold);
      // Active transmission LED bar
      if (active) {
        rect(18, 35, 14, 2, f === 0 ? p.cyan : p.gold);
      }
    });
  }

  /** 46x46 Ancient Carved Rune Stone Portal with Swirling Multi-Ring Vortex */
  getMcpPortal(theme: 'dark' | 'light', frame: number, active: boolean): HTMLCanvasElement {
    const f = Math.abs(frame) % 4;
    const key = `hdportal:${theme}:${f}:${active ? 1 : 0}`;
    return this.cached(key, 46, 46, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Stepped stone plinth
      bevelPanel(2, 38, 42, 7, p.stoneLight, p.stoneMid, p.stoneDark, p.outline);
      // Moss pixels at base
      rect(5, 37, 5, 2, '#22c55e');
      rect(35, 38, 6, 2, '#16a34a');

      // Carved stone archway pillars & lintel
      bevelPanel(4, 4, 38, 35, p.stoneLight, p.stoneMid, p.stoneDark, p.outline);
      // Deep void doorway
      roundBox(10, 10, 26, 29, '#120824', p.outline);

      // Swirling multi-layer vortex
      const c1 = active ? '#7c3aed' : '#4c2c7a';
      const c2 = active ? '#a78bfa' : '#6d47a6';
      const c3 = active ? p.cyan : '#8b5cf6';
      roundBox(12, 12, 22, 25, c1, '#2e1065');
      roundBox(14 + (f % 2), 14, 18 - (f % 2) * 2, 21, c2, c1);
      roundBox(17, 17 + (f % 2), 12, 15 - (f % 2) * 2, c3, c2);
      if (active) {
        rect(21, 21, 4, 7, p.white);
      }

      // Etched glowing runes on left & right stone pillars
      const rune = active && f % 2 === 0 ? p.cyan : p.purple;
      rect(6, 13, 2, 3, rune);
      rect(6, 21, 2, 3, rune);
      rect(6, 29, 2, 3, rune);
      rect(38, 13, 2, 3, rune);
      rect(38, 21, 2, 3, rune);
      rect(38, 29, 2, 3, rune);
      // Keystone gem at top center
      roundBox(20, 2, 6, 6, active ? p.cyan : p.purple, p.outline);
      px(22, 3, p.white);
    });
  }

  /** 46x40 Ornate Crimson Podium + Iron-Banded Golden Treasure Chest */
  getDeliveryChest(theme: 'dark' | 'light', open: boolean): HTMLCanvasElement {
    const key = `hdchest:${theme}:${open ? 1 : 0}`;
    return this.cached(key, 46, 40, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Stepped velvet carpet podium
      bevelPanel(2, 23, 42, 15, '#fb7185', '#be123c', '#881337', p.outline);
      rect(5, 25, 36, 10, '#e11d48');
      rect(4, 24, 38, 1, p.gold);
      rect(4, 35, 38, 1, p.gold);

      if (open) {
        // Popped beveled wooden lid
        bevelPanel(9, 2, 28, 11, p.woodHighlight, p.woodMid, p.woodDark, p.outline);
        rect(12, 3, 3, 9, p.gold);
        rect(31, 3, 3, 9, p.gold);
        // Chest lower box
        bevelPanel(9, 13, 28, 18, p.woodLight, p.woodDark, p.woodDeep, p.outline);
        // Overflowing gold coin mound + gems!
        roundBox(11, 10, 24, 8, p.gold, '#b45309');
        rect(14, 9, 18, 4, '#fef08a');
        px(16, 10, p.white);
        rect(20, 8, 4, 4, p.cyan); // sapphire gem
        rect(27, 9, 3, 3, p.red); // ruby gem
        rect(13, 12, 3, 3, p.green); // emerald gem
        // Brass lockplate
        roundBox(20, 19, 6, 6, p.gold, p.outline);
      } else {
        bevelPanel(9, 10, 28, 21, p.woodHighlight, p.woodMid, p.woodDeep, p.outline);
        rect(9, 19, 28, 2, p.outline);
        rect(12, 11, 3, 19, p.gold);
        rect(31, 11, 3, 19, p.gold);
        roundBox(20, 17, 6, 7, p.gold, p.outline);
        rect(22, 19, 2, 3, p.outline);
      }
    });
  }

  /** 70x44 Detailed Security Checkpoint Guard Kiosk + Hazard Pad + Barrier Arm */
  getSecurityGate(theme: 'dark' | 'light', locked: boolean, frame: number): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hdgate:${theme}:${locked ? 1 : 0}:${f}`;
    return this.cached(key, 70, 44, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Checkered hazard asphalt pad
      bevelPanel(2, 26, 66, 16, '#3b354d', '#241f30', '#16121f', p.outline);
      for (let x = 6; x < 62; x += 10) {
        rect(x, 28, 5, 3, p.gold);
        rect(x + 5, 36, 5, 3, p.gold);
      }

      // Left Guard Kiosk Booth with Striped Awning Roof!
      bevelPanel(3, 10, 18, 28, p.metalSpec, p.metalMid, p.metalDark, p.outline);
      // Striped red/white awning roof
      roundBox(1, 6, 22, 6, p.white, p.outline);
      for (let sx = 3; sx < 20; sx += 5) {
        rect(sx, 7, 3, 4, p.red);
      }
      // Guard booth window
      roundBox(6, 15, 12, 9, '#0f172a', p.outline);
      rect(8, 17, 5, 2, p.cyan);
      // Top Traffic Beacon Lamp
      roundBox(9, 0, 6, 6, locked ? (f === 0 ? p.red : '#7f1d1d') : p.green, p.outline);
      px(11, 1, p.white);

      // Right Catch Pillar
      bevelPanel(56, 18, 10, 20, p.metalLight, p.metalMid, p.metalDark, p.outline);

      // Striped Barrier Arm
      if (locked) {
        roundBox(19, 20, 40, 7, p.white, p.outline);
        for (let sx = 22; sx < 55; sx += 8) {
          rect(sx, 21, 4, 5, p.red);
        }
      } else {
        for (let i = 0; i < 18; i += 1) {
          rect(20 + i, 21 - i, 4, 4, Math.floor(i / 3) % 2 === 0 ? p.red : p.white);
        }
      }
    });
  }

  /** 64x44 Steampunk-Arcade Hydraulic Context Chomp-Press */
  getCompactorPress(theme: 'dark' | 'light', active: boolean, frame: number): HTMLCanvasElement {
    const f = Math.abs(frame) % 4;
    const key = `hdpress:${theme}:${active ? 1 : 0}:${f}`;
    return this.cached(key, 64, 44, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      const j = active && f % 2 === 1 ? 1 : 0;

      // Side copper exhaust pipe
      roundBox(55, 8 + j, 6, 22, '#c25934', p.outline);
      rect(56, 9 + j, 2, 20, '#f59e0b');

      // Wide top intake hopper funnel
      bevelPanel(14, 1 + j, 34, 9, p.metalSpec, p.metalMid, p.metalDark, p.outline);
      rect(17, 3 + j, 28, 4, active ? p.purple : '#181224');
      if (active) rect(22, 4 + j, 18, 2, p.cyan);

      // Riveted iron main body
      bevelPanel(4, 9 + j, 52, 32, p.metalLight, p.metalMid, p.metalDark, p.outline);
      // Corner rivets
      px(7, 12 + j, p.metalSpec);
      px(52, 12 + j, p.metalSpec);
      px(7, 37 + j, p.metalSpec);
      px(52, 37 + j, p.metalSpec);

      // Analog Brass Pressure Gauge Dial on left
      roundBox(7, 15 + j, 10, 10, p.white, p.gold);
      rect(11, 19 + j, 2, 2, p.outline);
      rect(12, 17 + j, active ? 3 : 1, 2, p.red);

      // Chomping Steel Jaw Chamber
      roundBox(19, 15 + j, 32, 18, '#100c1a', p.outline);
      const chomp = active ? (f % 2 === 0 ? 4 : 0) : 0;
      for (let tx = 21; tx <= 45; tx += 6) {
        roundBox(tx, 16 + j + chomp, 5, 5, p.metalSpec, p.outline);
        roundBox(tx, 27 + j - chomp, 5, 5, p.metalSpec, p.outline);
      }
      if (active) {
        rect(22, 23 + j, 26, 2, p.purple);
        rect(30 + (f % 4), 22 + j, 5, 4, p.gold);
      }

      // Segmented LED status strip
      for (let i = 0; i < 5; i += 1) {
        rect(19 + i * 6, 35 + j, 4, 3, active ? (i % 2 === f % 2 ? p.purple : p.gold) : i < 2 ? p.green : p.metalDark);
      }
    });
  }

  /** 32x38 Italian Espresso Café Bar with Copper Steam Wand & Ceramic Mugs */
  getCoffeeMachine(theme: 'dark' | 'light', frame: number, brewing: boolean): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hdcoffee:${theme}:${f}:${brewing ? 1 : 0}`;
    return this.cached(key, 32, 38, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      // Café wood counter cabinet
      bevelPanel(2, 20, 28, 17, p.woodHighlight, p.woodMid, p.woodDark, p.outline);
      rect(5, 29, 22, 6, p.woodDeep);
      // Glossy red espresso machine body
      bevelPanel(5, 4, 22, 18, '#ff758f', '#e11d48', '#881337', p.outline);
      // Top cup warmer rack with 2 white porcelain mugs
      roundBox(8, 0, 6, 5, p.white, p.outline);
      roundBox(16, 0, 6, 5, p.white, p.outline);
      // Copper pressure gauge & power LED
      roundBox(8, 7, 5, 5, p.white, p.gold);
      px(23, 8, brewing ? p.gold : p.green);
      // Brew bay + glass carafe
      roundBox(8, 13, 16, 8, '#1a1324', p.outline);
      rect(11, 17, 10, 3, '#5c3a21');
      if (brewing) {
        rect(15, 14, 2, 4, '#92400e');
        px(12 + f * 2, 1, 'rgba(255,255,255,0.85)');
        px(18 - f * 2, 2, 'rgba(255,255,255,0.65)');
      }
    });
  }

  /** 30x42 Blinking Server Rack Cabinet */
  getServerRack(theme: 'dark' | 'light', frame: number): HTMLCanvasElement {
    const f = Math.abs(frame) % 4;
    const key = `hdrack:${theme}:${f}`;
    return this.cached(key, 30, 42, ({ px, rect, roundBox, bevelPanel }) => {
      const p = getPixelGuildPalette(theme);
      bevelPanel(2, 2, 26, 38, p.metalLight, p.metalDark, '#111827', p.outline);
      // 5 Server Blades with blinking LEDs
      for (let i = 0; i < 5; i += 1) {
        const y = 6 + i * 6;
        roundBox(5, y, 20, 5, '#1e293b', p.outline);
        rect(7, y + 2, 8, 1, p.metalMid);
        px(17, y + 2, (i + f) % 3 === 0 ? p.green : p.cyan);
        px(20, y + 2, (i + f) % 4 === 0 ? p.gold : p.green);
        px(22, y + 2, p.cyan);
      }
    });
  }

  /** 28x22 Cozy Sleeping Orange Guild Cat on Crimson Velvet Cushion! */
  getGuildCat(frame: number, happy: boolean): HTMLCanvasElement {
    const f = Math.abs(frame) % 4;
    const key = `hdcat:${f}:${happy ? 1 : 0}`;
    return this.cached(key, 28, 22, ({ px, rect, roundBox }) => {
      const ol = '#1a121b';
      // Plush crimson velvet cushion with gold trim
      roundBox(1, 9, 26, 12, '#be123c', ol);
      rect(3, 10, 22, 8, '#e11d48');
      rect(5, 11, 18, 6, '#fb7185');
      px(2, 10, '#ffd147');
      px(25, 10, '#ffd147');

      const breathe = f === 1 || f === 2 ? -1 : 0;
      // Curled orange tabby body
      roundBox(5, 6 + breathe, 17, 10, '#f97316', ol);
      rect(7, 7 + breathe, 13, 4, '#fb923c');
      // Cute tabby stripes
      rect(11, 7 + breathe, 2, 4, '#c2410c');
      rect(15, 7 + breathe, 2, 4, '#c2410c');
      // Cream belly patch
      rect(10, 12 + breathe, 7, 3, '#ffedd5');

      // Cat head & pointy triangular ears!
      roundBox(5, 4, 10, 8, '#fb923c', ol);
      rect(6, 2, 3, 3, ol);
      px(7, 3, '#fda4af'); // inner pink ear
      rect(12, 2, 3, 3, ol);
      px(13, 3, '#fda4af');

      // Eyes (happy ^ ^ or cozy sleeping - -)
      if (happy) {
        px(7, 7, ol);
        px(8, 6, ol);
        px(11, 6, ol);
        px(12, 7, ol);
        px(9, 9, '#fb7185');
      } else {
        rect(7, 7, 2, 1, ol);
        rect(11, 7, 2, 1, ol);
      }
      px(9, 8, '#fda4af'); // tiny pink nose

      // Swishing tail!
      const tailY = f % 2 === 0 ? 11 : 13;
      roundBox(20, tailY, 6, 4, '#ea580c', ol);
      rect(23, tailY + 1, 2, 2, '#ffedd5');
    });
  }

  /** 22x28 Lush Multi-Leaf Potted Monstera Plant */
  getPottedPlant(theme: 'dark' | 'light', frame: number): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hdplant:${theme}:${f}`;
    return this.cached(key, 22, 28, ({ rect, roundBox }) => {
      const p = getPixelGuildPalette(theme);
      // Terracotta pot with rim highlight
      roundBox(5, 16, 12, 11, '#c25934', p.outline);
      roundBox(3, 14, 16, 4, '#e07a52', p.outline);
      rect(5, 15, 12, 1, '#f4a261');
      // Lush 4-tone foliage leaves
      const sw = f === 1 ? 1 : 0;
      roundBox(7 + sw, 4, 8, 11, '#15803d', p.outline);
      roundBox(2 + sw, 7, 8, 7, '#16a34a', p.outline);
      roundBox(12 + sw, 6, 8, 7, '#22c55e', p.outline);
      roundBox(8 + sw, 1, 6, 6, '#4ade80', p.outline);
      rect(10 + sw, 2, 2, 3, '#bbf7d0');
    });
  }

  /** 22x18 Glossy Mischievous Crimson Bug Slime */
  getBugSlime(frame: number): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hdslime:${f}`;
    return this.cached(key, 22, 18, ({ px, rect, roundBox }) => {
      const ol = '#1a0c18';
      const y = f === 1 ? 1 : 4;
      const h = f === 1 ? 15 : 12;
      const w = f === 1 ? 18 : 20;
      const x = Math.floor((22 - w) / 2);
      roundBox(x, y, w, h, '#e11d48', ol);
      rect(x + 2, y + 1, w - 4, 4, '#fb7185');
      // Glossy jelly highlight
      rect(x + 3, y + 2, 4, 2, '#fff1f2');
      px(x + 3, y + 4, '#ffffff');
      // Internal translucent shade
      rect(x + 2, y + h - 4, w - 4, 2, '#9f1239');
      // Cute fierce glowing yellow eyes
      rect(x + 4, y + 6, 3, 4, ol);
      rect(x + w - 7, y + 6, 3, 4, ol);
      rect(x + 5, y + 7, 2, 2, '#fde047');
      rect(x + w - 7, y + 7, 2, 2, '#fde047');
      px(x + 5, y + 7, '#ffffff');
      px(x + w - 7, y + 7, '#ffffff');
    });
  }

  /** 18x14 Flapping Mechanical Brass Carrier Pigeon */
  getPigeon(frame: number): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hdpigeon:${f}`;
    return this.cached(key, 18, 14, ({ px, rect, roundBox }) => {
      const ol = '#141020';
      roundBox(4, 5, 10, 6, '#cbd5e1', ol);
      roundBox(11, 3, 5, 5, '#94a3b8', ol);
      rect(16, 5, 2, 2, '#f59e0b');
      px(14, 4, ol);
      if (f === 0) {
        roundBox(5, 0, 7, 6, '#38d9f5', ol);
      } else {
        roundBox(5, 8, 7, 5, '#38d9f5', ol);
      }
      // Sealed letter pouch
      roundBox(7, 10, 6, 4, '#fffdf7', ol);
      px(10, 11, '#ff4d6d');
    });
  }

  /** 16x16 Cute Propeller Helper Mini-Bot */
  getHelperDrone(frame: number, color: string): HTMLCanvasElement {
    const f = Math.abs(frame) % 2;
    const key = `hddrone:${f}:${color}`;
    return this.cached(key, 16, 16, ({ px, rect, roundBox }) => {
      const ol = '#141020';
      rect(f === 0 ? 1 : 4, 1, f === 0 ? 14 : 8, 2, '#e2e8f0');
      rect(7, 3, 2, 2, ol);
      roundBox(3, 4, 10, 9, color, ol);
      rect(5, 6, 6, 4, '#0f172a');
      px(6, 7, '#ffffff');
      px(9, 7, '#ffffff');
      rect(5, 13, 6, 2, '#fbbf24'); // thruster glow
    });
  }

  /** 16x16 Detailed Pixel Props */
  getProp(kind: 'paperBall' | 'summaryTome' | 'envelope' | 'paperPlane' | 'coffeeCup' | 'warrant'): HTMLCanvasElement {
    const key = `hdprop:${kind}`;
    return this.cached(key, 16, 16, ({ px, rect, roundBox }) => {
      const ol = '#141020';
      if (kind === 'paperBall') {
        roundBox(4, 5, 8, 8, '#f5f0e4', ol);
        rect(6, 7, 3, 2, '#d6cfc0');
        px(9, 9, '#b8b0a0');
        px(5, 6, '#ffffff');
      } else if (kind === 'summaryTome') {
        roundBox(2, 1, 12, 14, '#f59e0b', ol);
        rect(3, 2, 3, 12, '#b45309');
        rect(7, 4, 5, 3, '#fef08a');
        px(9, 5, '#ffffff');
        rect(7, 9, 4, 2, '#fde047');
      } else if (kind === 'envelope') {
        roundBox(2, 3, 12, 10, '#fffdf7', ol);
        rect(4, 5, 8, 1, '#cbd5e1');
        rect(7, 7, 2, 2, '#ff4d6d');
      } else if (kind === 'paperPlane') {
        rect(2, 7, 12, 2, '#ffffff');
        rect(4, 5, 9, 2, '#fef08a');
        rect(4, 9, 7, 2, '#cbd5e1');
        rect(13, 7, 2, 2, '#ff9333');
      } else if (kind === 'coffeeCup') {
        roundBox(3, 4, 8, 9, '#ffffff', ol);
        rect(4, 5, 6, 2, '#6f4e37');
        rect(11, 6, 3, 4, ol);
      } else {
        roundBox(2, 1, 12, 14, '#ff4d6d', ol);
        rect(4, 3, 8, 10, '#fffdf7');
        rect(7, 4, 2, 5, '#ff4d6d');
        rect(7, 10, 2, 2, '#ff4d6d');
      }
    });
  }

  renderPortraitDataUrl(roleIndex: number): string {
    if (typeof document === 'undefined') return '';
    const sprite = this.getCharacter(roleIndex, 'idle', 0);
    const out = document.createElement('canvas');
    out.width = 56;
    out.height = 56;
    const ctx = out.getContext('2d');
    if (!ctx) return '';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 2, 0, 24, 24, 4, 4, 48, 48);
    return out.toDataURL();
  }
}

function boxLight(
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline: string,
  rect: (x: number, y: number, w: number, h: number, c: string) => void,
) {
  rect(x, y, w, h, outline);
  rect(x + 1, y + 1, w - 2, h - 2, fill);
}
