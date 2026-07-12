import { clamp, hexToRgb, type DirectDrivePixel } from './sdk/ae68';

const ROWS = 6;
const COLS = 21;
const TAU = Math.PI * 2;

type Sample = { color: string; light: number };
type EffectRenderer = (x: number, y: number, t: number, row: number, col: number) => Sample;

// Script mapping recovered from the LuaJIT chunks embedded in XsEngine/ef/neizhi.yhf.
export const XS_ENGINE_SCRIPT_BY_EFFECT: Record<string, string> = {
  'ani-8': 'dianhu.ef', 'ani-9': 'chunnuan.ef', 'ani-10': 'caihong.ef',
  'ani-11': 'diyu.ef#2', 'ani-12': 'ermo.ef', 'ani-13': 'diyu.ef#1',
  'ani-14': 'jiguang.ef', 'ani-15': 'leidian.ef', 'ani-16': 'liangzi.ef',
  'ani-17': 'liuguang.ef', 'ani-18': 'longzhi.ef', 'ani-19': 'nengliang.ef',
  'ani-20': 'tcs.ef', 'ani-21': 'xkd.ef', 'ani-22': 'lvmai.ef',
  'ani-23': 'shenhai.ef', 'ani-24': 'shengming.ef', 'ani-25': 'shuangjing.ef',
  'ani-love': 'love.ef', 'ani-26': 'xindong.ef', 'ani-27': 'xuanlan.ef', 'ani-28': 'yinghua.ef',
  'ani-29': 'yangguang.ef', 'ani-30': 'nihong.ef', 'ani-31': 'lanse.ef',
  'ani-32': 'lingyan.ef', 'ani-33': 'yinhe.ef', 'ani-34': 'longzhou.ef',
  'ani-35': 'pengran.ef', 'ani-36': 'xigua.ef', 'ani-37': 'haiyanqishui.ef',
};

function hash(x: number, y: number, seed = 0) {
  return (Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453) % 1 * 0.5 + 0.5;
}

function mix(a: string, b: string, amount: number) {
  const av = hexToRgb(a);
  const bv = hexToRgb(b);
  const p = clamp(amount, 0, 1);
  const channel = (x: number, y: number) => Math.round(x + (y - x) * p).toString(16).padStart(2, '0');
  return `#${channel(av.r, bv.r)}${channel(av.g, bv.g)}${channel(av.b, bv.b)}`;
}

function hsv(h: number, s: number, v: number) {
  const hue = ((h % 1) + 1) % 1;
  const i = Math.floor(hue * 6);
  const f = hue * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const r = v * (1 - (1 - f) * s);
  const [red, green, blue] = [[v, r, p], [q, v, p], [p, v, r], [p, q, v], [r, p, v], [v, p, q]][i % 6];
  return `#${[red, green, blue].map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`;
}

function ring(x: number, y: number, cx: number, cy: number, radius: number, width: number) {
  return clamp(1 - Math.abs(Math.hypot(x - cx, (y - cy) * 2.7) - radius) / width, 0, 1);
}

function heart(x: number, y: number, scale = 1) {
  const px = (x - 0.5) * 2.4 / scale;
  const py = (0.52 - y) * 2.6 / scale;
  const f = (px * px + py * py - 0.72) ** 3 - px * px * py ** 3;
  return clamp(-f * 4.5 + 0.06, 0, 1);
}

function phase(t: number, duration: number) {
  return ((t % duration) + duration) % duration / duration;
}

function phaseProgress(cycle: number, start: number, duration: number) {
  return clamp((cycle - start) / duration, 0, 1);
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const p = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return p * p * (3 - 2 * p);
}

function easeInOutSine(value: number) {
  return -(Math.cos(Math.PI * value) - 1) / 2;
}

function exactColor(r: number, g: number, b: number): Sample {
  const color = `#${[r, g, b].map((value) => Math.floor(clamp(value, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
  return { color, light: 1 };
}

function renderer(id: string): EffectRenderer | null {
  switch (id) {
    case 'ani-8': // dianhu.ef: moving arcs + frame flashes
      return (x, y, t, row, col) => {
        const center = 0.5 + Math.sin(t * 1.2 + y * 8) * 0.12;
        const arc = clamp(1 - Math.abs(x - center - Math.sin(y * 31 + t * 8) * 0.035) * 20, 0, 1);
        const flash = hash(col, row, Math.floor(t * 9)) > 0.91 ? 0.9 : 0;
        return { color: mix('#15327a', '#d8fbff', arc + flash), light: 0.06 + arc * 0.9 + flash };
      };
    case 'ani-9': // chunnuan.ef: petals emitted from a breathing centre
      return (x, y, t) => {
        const dx = x - 0.5; const dy = (y - 0.5) * 2.7;
        const a = Math.atan2(dy, dx); const r = Math.hypot(dx, dy);
        const petals = clamp(1 - Math.abs(r - (0.12 + phase(t, 3.8) * 0.48)) * 7, 0, 1) * (0.45 + 0.55 * Math.cos(a * 6 - t));
        return { color: mix('#ff779f', '#fff2d4', petals), light: 0.08 + Math.max(0, petals) * 0.9 };
      };
    case 'ani-10': // caihong.ef: rainbow_colors + wave_position
      return (x, y, t) => {
        const wave = Math.sin((x * 1.7 - t * 0.22) * TAU + y * 2.2);
        return { color: hsv(x - t * 0.08 + y * 0.1, 0.9, 1), light: 0.42 + wave * 0.34 };
      };
    case 'ani-11':
      return (x, y, t) => {
        const eye = ring(x, y, 0.5, 0.5, 0.2 + Math.sin(t * 1.8) * 0.04, 0.065);
        const pupil = clamp(1 - Math.hypot(x - 0.5, (y - 0.5) * 2.7) * 8, 0, 1);
        const arc = clamp(1 - Math.abs(y - 0.5 - Math.sin(x * 15 + t * 5) * 0.07) * 12, 0, 1);
        return { color: mix('#31006f', '#8ff8ff', eye + pupil), light: 0.04 + eye * 0.75 + pupil + arc * 0.22 };
      };
    case 'ani-12':
      return (x, y, t) => {
        const dx = x - 0.5; const dy = (y - 0.5) * 2.7; const a = Math.atan2(dy, dx); const r = Math.hypot(dx, dy);
        const petal = clamp(1 - r * 1.9 + Math.cos(a * 7 + t * 0.9) * 0.25, 0, 1);
        return { color: mix('#220014', '#ff244f', petal), light: 0.08 + petal * 0.82 };
      };
    case 'ani-13':
      return (x, y, t, row, col) => {
        const lava = clamp(0.65 + Math.sin(x * 9 + t * 1.7) * 0.2 + Math.sin((x + y) * 17 - t * 2.3) * 0.16 - y * 0.35, 0, 1);
        const crack = hash(col, row, Math.floor(t * 2)) > 0.86 ? 0.35 : 0;
        return { color: mix('#4b0000', '#ffd33d', lava), light: 0.14 + lava * 0.82 + crack };
      };
    case 'ani-14': // jiguang.ef: nebula, aurora, bridge and glow layers
      return (x, y, t, row, col) => {
        const nebula = (Math.sin(x * 7 - t * 0.7) + Math.sin(x * 17 + y * 6 + t * 0.4)) * 0.16 + 0.32;
        const auroraY = 0.43 + Math.sin(x * 8 + t) * 0.13 + Math.sin(x * 19 - t * 0.8) * 0.04;
        const aurora = clamp(1 - Math.abs(y - auroraY) * 8, 0, 1);
        const stars = hash(col, row) > 0.9 && Math.sin(t * 3 + col) > 0.2 ? 0.8 : 0;
        return { color: mix(mix('#070a33', '#087f9d', nebula), '#9cff83', aurora), light: 0.1 + nebula * 0.45 + aurora * 0.75 + stars };
      };
    case 'ani-15': // leidian.ef: active bolts, spread decay and overdrive flash
      return (x, y, t, row, col) => {
        const cycle = phase(t, 2.8); const boltX = 0.5 + Math.sin(y * 18 + t * 5.5) * 0.1;
        const bolt = clamp(1 - Math.abs(x - boltX) * 18, 0, 1) * Math.exp(-Math.max(0, cycle - 0.45) * 3.2);
        const spread = ring(x, y, 0.5, 0.5, Math.max(0, cycle - 0.42) * 0.9, 0.08);
        const flash = cycle > 0.35 && cycle < 0.65 && hash(col, row, Math.floor(t * 45)) > 0.8 ? 0.65 : 0;
        return { color: mix('#17358f', '#ffffff', bolt + flash), light: 0.07 + bolt + spread * 0.55 + flash };
      };
    case 'ani-16':
      return (x, y, t) => {
        const r1 = ring(x, y, 0.5, 0.5, phase(t, 2.2) * 0.72, 0.055);
        const r2 = ring(x, y, 0.5, 0.5, phase(t + 0.8, 2.2) * 0.72, 0.04);
        return { color: mix('#24106f', '#4efcff', r1 + r2), light: 0.08 + r1 * 0.9 + r2 * 0.65 };
      };
    case 'ani-17':
      return (x, y, t) => {
        const stream = Math.sin((x - t * 0.2) * 12 + y * 5) * 0.5 + 0.5;
        const ribbon = clamp(1 - Math.abs(y - 0.5 - Math.sin(x * 7 - t) * 0.25) * 4, 0, 1);
        return { color: hsv(x * 0.55 - t * 0.06 + y * 0.12, 0.82, 1), light: 0.18 + stream * 0.32 + ribbon * 0.45 };
      };
    case 'ani-18':
      return (x, y, t, row, col) => {
        const breath = Math.sin(t * 1.35) * 0.5 + 0.5;
        const scales = hash(Math.floor(col / 2), row) > 0.48 ? 0.25 : 0;
        const core = clamp(1 - Math.hypot(x - 0.5, (y - 0.5) * 2.7) * 2.2, 0, 1);
        return { color: mix('#7a0800', '#ffe36e', core + breath * 0.3), light: 0.14 + core * 0.75 + scales * breath };
      };
    case 'ani-19': // TypeScript port of nengliang.ef's three-stage state machine.
      return (_x, _y, t, row, col) => {
        const totalFrame = Math.floor(t * 20);
        const cycleFrame = totalFrame % 38;
        const cx = Math.floor(COLS / 2);
        const cy = Math.floor(ROWS / 2);
        let r = 0; let g = 0; let b = 0;
        if (cycleFrame < 8) {
          const localFrame = cycleFrame + 1;
          r = 8; g = 10; b = 30;
          if (hash(col, row, totalFrame) > 0.8) r = 200, g = 210, b = 230;
          if (Math.abs(col - cx) <= 1 && Math.abs(row - cy) <= 1) {
            const pulse = (localFrame % 10) / 10;
            const glow = Math.sin(pulse * 6.28);
            r = 200 + 55 * glow; g = 200 + 55 * glow; b = 100 + 155 * glow;
          }
        } else if (cycleFrame < 20) {
          const localFrame = cycleFrame - 7;
          const wingAngle = localFrame * 0.08;
          for (const side of [-1, 1]) {
            for (let offset = 0; offset <= 8; offset += 1) {
              const wingRow = cy + Math.floor(offset * wingAngle);
              const wingCol = cx + side * offset;
              if (row === wingRow && (col === wingCol || col === wingCol + 1)) {
                const intensity = 255 - offset * 15;
                r = 255 * intensity / 255; g = 210 * intensity / 255; b = 60 * intensity / 255;
              }
            }
          }
        } else {
          const localFrame = cycleFrame - 19;
          for (let index = 0; index < 3; index += 1) {
            const spawnFrame = (index + 1) * 3;
            const angle = hash(index, Math.floor(totalFrame / 38), 19) * TAU;
            const life = 15 + Math.floor(hash(index, Math.floor(totalFrame / 38), 27) * 6);
            const age = localFrame;
            if (age >= life) continue;
            const bx = COLS / 2 + (spawnFrame % 2) * 0.5 - 0.25 + Math.cos(angle) * 2.5 * age;
            const by = ROWS / 2 + spawnFrame * 0.08 * 8 + Math.sin(angle) * 2.5 * age;
            if (Math.floor(bx) === col && Math.floor(by) === row) r = 255, g = 255, b = 255;
            for (let previous = Math.max(1, age - 4); previous <= age; previous += 1) {
              const wx = Math.floor(COLS / 2 + (spawnFrame % 2) * 0.5 - 0.25 + Math.cos(angle) * 2.5 * previous);
              const wy = Math.floor(ROWS / 2 + spawnFrame * 0.08 * 8 + Math.sin(angle) * 2.5 * previous);
              const waveAge = age - previous;
              const size = Math.max(1, Math.floor(1.6 + waveAge * 0.5));
              for (let offset = 1; offset <= size; offset += 1) {
                if ((row === wy && Math.abs(col - wx) === offset) || (col === wx && Math.abs(row - wy) === offset)) {
                  r = 70; g = 110; b = 255 * (1 - offset / (size + 1));
                }
              }
            }
          }
        }
        const localCounter = cycleFrame < 8 ? cycleFrame + 1 : cycleFrame < 20 ? cycleFrame - 7 : cycleFrame - 19;
        if (row === cy && col === cx) {
          const blink = localCounter % 10 > 5 ? 1 : 0;
          r = 255 * blink; g = 255 * blink; b = 255;
        }
        return exactColor(r, g, b);
      };
    case 'ani-20':
      return (x, y, t) => {
        const head = phase(t, 4.2); const path = (x + Math.sin(y * TAU + t) * 0.08 + 1) % 1; const d = (head - path + 1) % 1;
        const snake = d < 0.36 ? 1 - d / 0.36 : 0;
        return { color: mix('#0a642a', '#d5ff36', snake), light: 0.03 + snake * 0.96 };
      };
    case 'ani-21':
      return (x, y, t, row, col) => {
        let tadpole = 0;
        for (let i = 0; i < 5; i += 1) {
          const cx = phase(t * (0.7 + i * 0.08) + i, 4.5); const cy = 0.5 + Math.sin(t * 1.2 + i * 2.1) * 0.32;
          tadpole = Math.max(tadpole, clamp(1 - Math.hypot(x - cx, (y - cy) * 2) * 13, 0, 1));
        }
        return { color: mix('#00667f', '#8fffff', tadpole), light: 0.04 + tadpole * 0.92 + (hash(col, row) > 0.94 ? 0.15 : 0) };
      };
    case 'ani-22':
      return (x, y, t) => {
        const reach = phase(t, 5.2) * 1.25; const stem = clamp(1 - Math.abs(y - 0.52 - Math.sin(x * 10) * 0.14) * 11, 0, 1);
        const leaf = clamp(1 - Math.abs(Math.sin(x * 18 + y * 9)) * 4, 0, 1);
        return { color: mix('#062e19', '#75ff68', stem + leaf * 0.3), light: 0.05 + (x < reach ? stem * 0.75 + leaf * 0.25 : 0) };
      };
    case 'ani-23':
      return (x, y, t) => {
        const dx = x - 0.5; const dy = (y - 0.5) * 2.7; const r = Math.hypot(dx, dy); const a = Math.atan2(dy, dx);
        const arm = Math.sin(a * 3 + r * 18 - t * 2.4) * 0.5 + 0.5;
        return { color: mix('#001331', '#12a8d4', arm), light: 0.08 + arm * 0.52 + clamp(1 - r * 4, 0, 1) * 0.45 };
      };
    case 'ani-24':
      return (x, y, t) => {
        const r = Math.hypot(x - 0.5, (y - 0.5) * 2.7); const rings = Math.sin(r * 35 - t * 1.8) * 0.5 + 0.5;
        return { color: mix('#163b18', '#e5c66d', rings), light: 0.12 + rings * 0.62 * clamp(1.2 - r, 0, 1) };
      };
    case 'ani-25':
      return (x, y, t, row, col) => {
        const front = clamp(1 - Math.abs(((x - t * 0.12 + y * 0.18 + 1) % 1) - 0.45) * 4.5, 0, 1);
        const crystal = hash(col, row, Math.floor(t * 2)) > 0.88 ? 0.6 : 0;
        return { color: mix('#0a3c72', '#efffff', front + crystal), light: 0.1 + front * 0.68 + crystal };
      };
    case 'ani-love':
    case 'ani-26':
      return (x, y, t) => {
        const beat = Math.exp(-((phase(t, 1.45) - 0.1) ** 2) / 0.005) + Math.exp(-((phase(t, 1.45) - 0.27) ** 2) / 0.008) * 0.7;
        const shape = heart(x, y, 0.75 + beat * 0.12);
        return { color: mix('#7f123d', '#ffb5de', shape), light: 0.08 + shape * 0.75 + beat * 0.25 };
      };
    case 'ani-27':
      return (x, y, t) => {
        const sun = clamp(1 - Math.hypot(x - phase(t, 8), (y - 0.7) * 2.5) * 4, 0, 1);
        const cloud = Math.sin(x * 8 - t * 0.45 + y * 3) * 0.5 + 0.5;
        return { color: mix('#9b1531', '#ffd04d', 1 - y + sun), light: 0.18 + cloud * 0.22 + sun * 0.75 };
      };
    case 'ani-28':
      return (x, y, t, row, col) => {
        let petals = 0;
        for (let i = 0; i < 7; i += 1) {
          const px = phase(t * 0.45 + i * 0.63, 4.8); const py = (i * 0.19 + t * 0.08 + Math.sin(t + i) * 0.08) % 1;
          petals = Math.max(petals, clamp(1 - Math.hypot(x - px, (y - py) * 2.2) * 15, 0, 1));
        }
        return { color: mix('#74265f', '#fff1f7', petals), light: 0.08 + petals * 0.92 + (hash(col, row) > 0.96 ? 0.18 : 0) };
      };
    case 'ani-29':
      return (x, y, t) => {
        const shore = 0.62 + Math.sin(x * 8 - t * 0.9) * 0.09; const foam = clamp(1 - Math.abs(y - shore) * 13, 0, 1);
        const color = y > shore ? mix('#0078b5', '#4ee8ef', y) : mix('#f4a52d', '#ffe8a0', x);
        return { color: mix(color, '#ffffff', foam), light: 0.25 + foam * 0.68 + Math.sin(t + x * 5) * 0.08 };
      };
    case 'ani-30':
      return (x, y, t) => {
        const dx = x - 0.5; const dy = (y - 0.5) * 2.7; const r = Math.hypot(dx, dy); const a = Math.atan2(dy, dx);
        const spokes = clamp(Math.cos(a * 8 - t * 2) * 0.65 + 0.25 - r, 0, 1); const core = clamp(1 - r * 5, 0, 1);
        return { color: hsv(a / TAU + t * 0.08, 0.95, 1), light: 0.07 + spokes * 0.72 + core };
      };
    case 'ani-31':
      return (x, y, t) => {
        const dx = x - 0.5; const dy = (y - 0.5) * 2.7; const a = Math.atan2(dy, dx); const r = Math.hypot(dx, dy);
        const bloom = 0.43 + Math.sin(t * 0.8) * 0.08; const petals = clamp(1 - r / bloom + Math.cos(a * 9 + r * 18) * 0.22, 0, 1);
        return { color: mix('#071d75', '#d4f7ff', clamp(1 - r * 4, 0, 1)), light: 0.07 + petals * 0.86 };
      };
    case 'ani-32': // lingyan.ef: flame body and moving cat silhouette
      return (x, y, t) => {
        const cx = phase(t, 5.4); const body = clamp(1 - Math.hypot(x - cx, (y - 0.57) * 1.9) * 7, 0, 1);
        const head = clamp(1 - Math.hypot(x - cx - 0.08, (y - 0.43) * 2.2) * 11, 0, 1);
        const tail = clamp(1 - Math.abs(y - 0.58 - Math.sin((x - cx) * 18) * 0.14) * 12, 0, 1) * (x < cx ? 1 : 0);
        const flame = clamp(Math.sin(x * 21 + y * 13 - t * 4.8) * 0.3 + body + head + tail, 0, 1);
        return { color: mix('#c61b00', '#fff07a', flame), light: 0.06 + flame * 0.94 };
      };
    case 'ani-33': // yinhe.ef: buildGalaxy + buildStars + moving trail
      return (x, y, t, row, col) => {
        const railY = 0.72 - x * 0.42 + Math.sin(x * 8 + t * 0.6) * 0.04; const rail = clamp(1 - Math.abs(y - railY) * 13, 0, 1);
        const head = phase(t, 6); const d = (head - x + 1) % 1; const trail = d < 0.42 ? (1 - d / 0.42) * rail : 0;
        const star = hash(col, row) > 0.87 && Math.sin(t * 3 + col * 2) > 0.3 ? 0.75 : 0;
        return { color: mix(hsv(x * 0.7 - t * 0.04, 0.9, 1), '#ffffff', star), light: 0.06 + rail * 0.3 + trail * 0.8 + star };
      };
    case 'ani-34': // longzhou.ef: updateFire, sparks and wake
      return (x, y, t, row, col) => {
        const boatX = phase(t, 7); const hull = clamp(1 - Math.hypot(x - boatX, (y - 0.62) * 2.2) * 8, 0, 1);
        const wake = x < boatX ? clamp(1 - Math.abs(y - 0.65 - Math.sin((boatX - x) * 25 - t * 3) * 0.11) * 10, 0, 1) * clamp(1 - (boatX - x), 0, 1) : 0;
        const spark = hash(col, row, Math.floor(t * 8)) > 0.94 ? 0.55 : 0;
        return { color: mix(mix('#08785c', '#71e5c1', wake), '#ffe19a', hull + spark), light: 0.1 + wake * 0.48 + hull * 0.9 + spark };
      };
    case 'ani-35': // pengran.ef: beat, explode, melt and water phases
      return (x, y, t) => {
        const p = phase(t, 7.5); const beat = p < 0.28 ? Math.exp(-((p - 0.08) ** 2) / 0.0018) + Math.exp(-((p - 0.19) ** 2) / 0.003) * 0.75 : 0;
        const explode = p > 0.25 && p < 0.55 ? ring(x, y, 0.5, 0.5, (p - 0.25) * 1.8, 0.08) : 0;
        const water = p > 0.55 ? ring(x, y, 0.5, 0.55, (p - 0.55) * 1.5, 0.055) : 0;
        const shape = heart(x, y, 0.72 + beat * 0.12);
        return { color: mix('#bd1645', '#ffebef', beat + water), light: 0.07 + shape * (0.55 + beat * 0.42) + explode * 0.85 + water * 0.55 };
      };
    case 'ani-36': // xigua.ef: staged roll, split, bounce and juice bubbles
      return (x, y, t, row, col) => {
        const p = phase(t, 7.2); const cx = p < 0.42 ? -0.12 + p / 0.42 * 0.72 : 0.6;
        const ball = clamp(1 - Math.hypot(x - cx, (y - 0.58) * 2.2) * 5.5, 0, 1);
        const split = p > 0.42 ? clamp(1 - Math.abs(y - (0.5 - Math.abs(x - 0.6) * 0.55)) * 11, 0, 1) * clamp(1 - Math.abs(x - 0.6) * 5, 0, 1) : 0;
        const seed = hash(col, row) > 0.88 ? split * 0.8 : 0;
        return { color: mix(mix('#087336', '#5df05a', ball), '#ff4d62', split), light: 0.05 + ball * 0.8 + split * 0.78 + seed };
      };
    case 'ani-37': // Exact TypeScript port of haiyanqishui.ef draw().
      return (x0, y0, frameTime) => {
        const t = frameTime * 2 / 3;
        const w = COLS;
        const h = ROWS;
        const aspect = w / h;
        const x = (Math.round(x0 * (w - 1)) + 0.5) / w;
        const y = (Math.round(y0 * (h - 1)) + 0.5) / h;
        const cycle = phase(t, 7.2);
        const p1 = easeInOutSine(phaseProgress(cycle, 0, 0.3));
        const holdPower = phaseProgress(cycle, 0.3, 0.04) * (1 - phaseProgress(cycle, 0.48, 0.02));
        const p2 = easeInOutSine(phaseProgress(cycle, 0.5, 0.18));
        const p4 = phaseProgress(cycle, 0.8, 0.2);
        const surfaceY = 1.18 - 1.08 * p1;
        const coverY = 0.08 + 0.98 * p2;
        const fullFoam = phaseProgress(cycle, 0.68, 0.06) * (1 - p4);
        const dissolve = p4;
        const overflow = smoothstep(0.78, 1, p1) * (1 - p4);
        const c1 = 0.28 + Math.sin(t * 0.72) * 0.025;
        const c2 = 0.5 + Math.sin(t * 0.64 + 1.4) * 0.035;
        const c3 = 0.72 + Math.sin(t * 0.76 + 2.1) * 0.026;

        const bgDepth = clamp(1 - Math.sqrt((x - 0.5) ** 2 * 2.2 + (y - 0.55) ** 2 * 1.8), 0, 1);
        let r = 1 + 3 * bgDepth + y;
        let g = 3 + 5 * bgDepth + 2 * y;
        let b = 7 + 10 * bgDepth + 4 * y;
        let liquidMask: number;
        if (cycle < 0.5) liquidMask = smoothstep(surfaceY - 0.08, surfaceY + 0.07, y);
        else if (cycle < 0.8) liquidMask = 1;
        else liquidMask = 1 - smoothstep(0.1, 0.92, dissolve);

        const liquidWave = 0.5 + 0.5 * Math.sin(x * 13 + y * 8 - t * 2);
        const syrupWave = 0.5 + 0.5 * Math.sin(x * 21 - y * 14 + t * 2.8);
        const bottomGlow = smoothstep(0.58, 1.04, y);
        const centerGlow = clamp(1 - Math.sqrt((x - 0.5) ** 2 * 2.1 + (y - 0.68) ** 2 * 1.5), 0, 1);
        const liquidLight = clamp(0.5 + liquidWave * 0.13 + syrupWave * 0.1 + bottomGlow * 0.26 + centerGlow * 0.28, 0, 1);
        let lr: number; let lg: number; let lb: number;
        if (liquidLight < 0.25) {
          const p = liquidLight / 0.25; lr = 120 + 70 * p; lg = 76 + 64 * p; lb = 2 * p;
        } else if (liquidLight < 0.58) {
          const p = (liquidLight - 0.25) / 0.33; lr = 190 + 40 * p; lg = 140 + 75 * p; lb = 2 + 8 * p;
        } else if (liquidLight < 0.84) {
          const p = (liquidLight - 0.58) / 0.26; lr = 230 + 23 * p; lg = 215 + 35 * p; lb = 10 + 10 * p;
        } else {
          const p = (liquidLight - 0.84) / 0.16; lr = 253 + 2 * p; lg = 250 + 5 * p; lb = 20 + 16 * p;
        }
        r = r * (1 - liquidMask) + lr * liquidMask;
        g = g * (1 - liquidMask) + lg * liquidMask;
        b = b * (1 - liquidMask) + lb * liquidMask;

        let foam = 0;
        if (cycle < 0.5) {
          const surfaceWave = surfaceY + Math.sin(x * 10 + t * 2.2) * 0.025;
          const cap = clamp(1 - Math.abs(y - surfaceWave) * h * 0.78, 0, 1);
          const capBody = clamp(1 - Math.abs(y - (surfaceWave + 0.045)) * h * 0.58, 0, 1) * 0.62;
          foam = clamp((cap + capBody) * smoothstep(0.06, 0.22, p1), 0, 1);
          const topBand = clamp(1 - Math.abs(y - (0.075 + Math.sin(x * 11 + t * 1.7) * 0.018)) * h * 0.82, 0, 1);
          const topSpill = clamp(1 - Math.abs(y - 0.16) * h * 0.62, 0, 1) * clamp(1 - Math.abs(x - 0.5) * 1.65, 0, 1);
          foam = clamp(foam + topBand * overflow + topSpill * overflow * 0.68, 0, 1);
        } else if (cycle < 0.68) {
          const coverWave = coverY + Math.sin(x * 9 + t * 2.6) * 0.032;
          const sheet = 1 - smoothstep(coverWave - 0.07, coverWave + 0.08, y);
          const column = (center: number, scale: number) => clamp(1 - Math.abs(x - center) * w * scale, 0, 1);
          const columns = clamp(column(c1, 0.46) + column(c2, 0.4) + column(c3, 0.46), 0, 1);
          const dripBody = smoothstep(0.08, coverWave + 0.05, y) * (1 - smoothstep(coverWave + 0.04, coverWave + 0.32, y));
          const churn = 0.64 + 0.36 * Math.sin(t * 7 + x * 14 - y * 10);
          foam = clamp(sheet + columns * dripBody * churn * 0.86, 0, 1);
        } else if (cycle < 0.8) {
          foam = clamp(0.84 + fullFoam * (0.82 + 0.18 * Math.sin(x * 19 + y * 15 + t * 5.2)), 0, 1);
        } else {
          const holes = 0.5 + 0.5 * Math.sin(x * 18 + y * 16 + t * 5);
          const melt = 0.5 + 0.5 * Math.sin(x * 9 - y * 11 + t * 3.8);
          foam = clamp(1 - dissolve * 1.15 + (holes + melt) * 0.12, 0, 1);
        }

        let bubble = 0;
        const bubbleTime = t * 1.2 + p1 * 1.5;
        for (let i = 1; i <= 16; i += 1) {
          const bx = 0.08 + (i * 0.257 + bubbleTime * 0.02) % 0.84;
          const by = 1.08 - (bubbleTime * (0.1 + (i % 4) * 0.018) + i * 0.121) % 1.18;
          const size = 0.034 + (i % 3) * 0.012;
          const d = ((x - bx) * aspect / size) ** 2 + ((y - by) / size) ** 2;
          if (d < 1.85) bubble = Math.max(bubble, clamp(1 - Math.abs(Math.sqrt(d) - 0.58) * 2.6, 0, 1) + clamp(1 - d * 0.7, 0, 1) * 0.28);
        }
        bubble = clamp(bubble, 0, 1) * clamp(liquidMask + foam, 0, 1);

        let holdBubble = 0;
        for (let i = 1; i <= 28; i += 1) {
          const bx = 0.06 + (i * 0.173 % 0.88) + Math.sin(t * 1.55 * 0.72 + i * 1.9) * 0.018;
          const by = 1.12 - (t * 1.55 * (0.2 + (i % 5) * 0.036) + i * 0.071) % 1.08;
          const size = 0.034 + (i % 4) * 0.012;
          const d = ((x - bx) * aspect / size) ** 2 + ((y - by) / size) ** 2;
          if (d < 1.95) {
            const shell = clamp(1 - Math.abs(Math.sqrt(d) - 0.56) * 2.5, 0, 1);
            const glow = clamp(1 - d * 0.62, 0, 1) * 0.48;
            holdBubble = Math.max(holdBubble, (shell + glow) * smoothstep(0.04, 0.35, by));
          }
        }
        const streams = clamp(
          clamp(1 - Math.abs(x - 0.27) * aspect / 0.18, 0, 1) +
          clamp(1 - Math.abs(x - 0.5) * aspect / 0.2, 0, 1) +
          clamp(1 - Math.abs(x - 0.73) * aspect / 0.18, 0, 1), 0, 1);
        holdBubble = Math.max(holdBubble, streams * (0.5 + 0.5 * Math.sin(t * 1.55 * 8.8 - y * 30)) * smoothstep(0.42, 1.02, y) * 1.1);
        holdBubble *= holdPower * liquidMask * (1 - foam * 0.42);

        let spark = 0;
        for (let i = 1; i <= 6; i += 1) {
          const sx = 0.12 + (i * 0.317 + t * 0.024) % 0.76;
          const sy = 0.13 + (i * 0.171 + t * 0.036) % 0.76;
          spark = Math.max(spark, clamp(1 - (Math.abs((x - sx) * aspect) + Math.abs(y - sy)) / (0.022 + (i % 2) * 0.01), 0, 1));
        }
        spark *= clamp(foam + holdBubble * 0.6, 0, 1);
        r += 122 * bubble + 224 * holdBubble;
        g += 124 * bubble + 228 * holdBubble;
        b += 86 * bubble + 178 * holdBubble;
        if (foam > 0) {
          const texture = 0.5 + 0.5 * Math.sin(x * 25 + y * 18 + t * 4.8);
          r = r * (1 - foam) + (248 + 7 * foam + 8 * texture) * foam;
          g = g * (1 - foam) + (250 + 5 * foam + 6 * texture) * foam;
          b = b * (1 - foam) + (238 + 17 * foam + 8 * texture) * foam;
        }
        r += 76 * spark; g += 76 * spark; b += 76 * spark;
        const glassSide = clamp(1 - x * 10, 0, 1) + clamp(1 - (1 - x) * 10, 0, 1);
        const glassVisibility = clamp(liquidMask + foam, 0, 1);
        r += 8 * glassSide * glassVisibility; g += 10 * glassSide * glassVisibility; b += 14 * glassSide * glassVisibility;
        const vignette = clamp(1.26 - Math.sqrt((x - 0.5) ** 2 * 1.35 + (y - 0.54) ** 2 * 1.1), 0.72, 1);
        return exactColor(r * vignette, g * vignette, b * vignette);
      };
    default:
      return null;
  }
}

export function buildXsEngineFrame(effectId: string, tick: number): DirectDrivePixel[][] | null {
  const draw = renderer(effectId);
  if (!draw) return null;
  const t = tick / 20;
  return Array.from({ length: ROWS }, (_, row) => Array.from({ length: COLS }, (_, col) => {
    const x = col / (COLS - 1);
    const y = row / (ROWS - 1);
    const sample = draw(x, y, t, row, col);
    const rgb = hexToRgb(sample.color);
    const light = clamp(sample.light, 0, 1);
    return { R: Math.round(rgb.r * light), G: Math.round(rgb.g * light), B: Math.round(rgb.b * light), isCustom: true };
  }));
}
