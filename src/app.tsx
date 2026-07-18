import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AE68_CONFIG,
  Ae68StudioClient,
  LIGHTING_PRESETS,
  LIGHT_AREAS,
  clamp,
  hexToRgb,
  rgbToHex,
  type DeviceSummary,
  type DirectDrivePixel,
  type KeyLayoutStyleItem,
  type LightingReadDiagnostic,
} from './sdk/ae68';
import { XS_BUILTIN_EFFECTS, XS_MUSIC_SCENES } from './xsEngineCatalog';
import { buildXsEngineFrame, XS_ENGINE_SCRIPT_BY_EFFECT } from './xsEngineEffects';

type ConnectionStatus = 'idle' | 'searching' | 'connected' | 'error';
type AppView = 'custom' | 'sync' | 'music' | 'game' | 'builtin' | 'device' | 'settings';
type AudioSource = 'mic' | 'system' | 'file';

type LightingState = {
  area: (typeof LIGHT_AREAS)[number]['value'];
  lamp: 'SingleLighting' | 'DoubleLighting';
  mode: number;
  luminance: number;
  speed: number;
  direction: 'Forward' | 'Backward';
  selectStaticColor: number;
  color: string;
  palette: 'single' | 'gradient' | 'colorful' | 'builtin';
};

type AudioState = {
  active: boolean;
  source: AudioSource;
  level: number;
  bass: number;
  mid: number;
  treble: number;
  gain: number;
  smoothing: number;
  fileName: string;
  lastError: string | null;
};

type MusicScene = {
  id: 'flow' | 'moon' | 'jump' | 'motion';
  xsId: string;
  name: string;
  description: string;
  tags: string[];
  image: string;
  palette: string[];
  strategy: 'flow' | 'wave' | 'bars' | 'pulse';
};

type NativeBuiltInEffectCard = {
  id: number;
  mode: number;
  name: string;
  description: string;
  labels: string[];
  tone: string;
};

type FeatureBuiltInEffectCard = {
  id: string;
  name: string;
  description: string;
  labels: string[];
  image: string;
  tone: string;
};

type BuiltInCategory = 'native' | 'feature';

type ActiveBuiltInEffect = {
  category: BuiltInCategory;
  id: string;
  name: string;
  description: string;
  image?: string;
  implemented?: boolean;
  source?: 'sdk' | 'directDrive';
};

type SavedProfile = {
  id: string;
  name: string;
  createdAt: string;
  lighting: LightingState;
};

type LightingBaseRead = {
  area?: LightingState['area'];
  mode?: number;
  luminance?: number;
  speed?: number;
  direction?: LightingState['direction'];
  selectStaticColor?: number;
};

type LightingPaletteRead = {
  staticColors?: Array<{ R?: number; G?: number; B?: number }>;
};

type AudioSession = {
  stream?: MediaStream;
  context: AudioContext;
  analyser: AnalyserNode;
  element?: HTMLAudioElement;
};

type FeatureDriveStrategy = 'fire' | 'flow' | 'wave' | 'galaxy' | 'flower' | 'vortex' | 'electric' | 'heart' | 'burst' | 'trail' | 'growth' | 'frost' | 'pulse' | 'shadow' | 'sunset';

type FeatureDriveRuntime = {
  effectId: string;
  strategy: FeatureDriveStrategy;
  palette: string[];
};

const client = new Ae68StudioClient();
const PROFILE_STORAGE_KEY = 'ae68-light-studio.profiles';
const DIRECT_ROWS = 6;
const DIRECT_COLS = 21;
const sampledPaletteCache = new Map<string, string[]>();

type LightingCoordinate = {
  x: number;
  y: number;
};

type LightingCoordinateMap = Map<string, LightingCoordinate>;

function buildFirmwareCoordinateMap(styles: KeyLayoutStyleItem[]) {
  const occupiedCoordinates = new Set<string>();
  const keys = styles.filter((style) => {
    if (style.type !== 'key') return false;
    const coordinate = `${style.row}:${style.col}`;
    if (occupiedCoordinates.has(coordinate)) return false;
    occupiedCoordinates.add(coordinate);
    return true;
  });
  if (!keys.length) {
    return new Map<string, LightingCoordinate>();
  }
  const minRow = Math.min(...keys.map((key) => key.row));
  const maxRow = Math.max(...keys.map((key) => key.row));
  const minCol = Math.min(...keys.map((key) => key.col));
  const maxCol = Math.max(...keys.map((key) => key.col));
  const width = Math.max(maxRow - minRow, 1);
  const height = Math.max(maxCol - minCol, 1);
  return new Map(keys.map((key) => [
    `${key.matrixRow}:${key.matrixCol}`,
    {
      // AE68 firmware names the physical horizontal axis `row` and reports it
      // from right to left. Its `col` value is the physical vertical axis.
      x: clamp((maxRow - key.row) / width, 0, 1),
      y: clamp((key.col - minCol) / height, 0, 1),
    },
  ]));
}

const AE68_ROW_KEY_WIDTHS = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1],
  [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25, 1],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25, 1, 1],
  [1.25, 1.25, 1.5, 6.25, 1.25, 1, 1.25, 1, 1, 1],
] as const;

const AE68_KEYS = AE68_ROW_KEY_WIDTHS.flatMap((widths, row) => {
  const totalWidth = widths.reduce<number>((sum, width) => sum + width, 0);
  let offset = 0;
  return widths.map((width) => {
    const center = offset + width / 2;
    offset += width;
    return {
      row,
      col: clamp(Math.round(center / totalWidth * (DIRECT_COLS - 1)), 0, DIRECT_COLS - 1),
      x: center / totalWidth,
      y: (row + 0.5) / AE68_ROW_KEY_WIDTHS.length,
    };
  });
});

const AE68_KEY_BY_SLOT = new Map(AE68_KEYS.map((key) => [`${key.row}:${key.col}`, key]));

function nearestAe68Coordinate(row: number, col: number) {
  const exact = AE68_KEY_BY_SLOT.get(`${row}:${col}`);
  if (exact) return exact;
  const targetX = col / (DIRECT_COLS - 1);
  const targetY = clamp((row + 0.5) / AE68_ROW_KEY_WIDTHS.length, 0, 1);
  let nearest = AE68_KEYS[0];
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const key of AE68_KEYS) {
    const distance = Math.abs(key.x - targetX) + Math.abs(key.y - targetY) * 1.5;
    if (distance < nearestDistance) {
      nearest = key;
      nearestDistance = distance;
    }
  }
  return nearest;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: string }> = [
  { id: 'custom', label: '自定义灯效', icon: '✣' },
  { id: 'sync', label: '屏幕同步', icon: '▣' },
  { id: 'music', label: '音乐律动', icon: '♫' },
  { id: 'game', label: '游戏交互', icon: '⌘' },
  { id: 'builtin', label: '内置灯效', icon: '☯' },
  { id: 'device', label: '设备管理', icon: '⚙' },
  { id: 'settings', label: '设置', icon: '◇' },
];

const MUSIC_SCENES: MusicScene[] = [
  {
    id: 'flow',
    xsId: XS_MUSIC_SCENES[0].id,
    name: XS_MUSIC_SCENES[0].name,
    description: XS_MUSIC_SCENES[0].description,
    tags: XS_MUSIC_SCENES[0].labels,
    image: XS_MUSIC_SCENES[0].image,
    palette: ['#ff2d55', '#ffcc00', '#34c759', '#00c7ff', '#af52de'],
    strategy: 'flow',
  },
  {
    id: 'moon',
    xsId: XS_MUSIC_SCENES[1].id,
    name: XS_MUSIC_SCENES[1].name,
    description: XS_MUSIC_SCENES[1].description,
    tags: XS_MUSIC_SCENES[1].labels,
    image: XS_MUSIC_SCENES[1].image,
    palette: ['#1028ff', '#4b7dff', '#79f2ff', '#b48cff', '#ffffff'],
    strategy: 'wave',
  },
  {
    id: 'jump',
    xsId: XS_MUSIC_SCENES[2].id,
    name: XS_MUSIC_SCENES[2].name,
    description: XS_MUSIC_SCENES[2].description,
    tags: XS_MUSIC_SCENES[2].labels,
    image: XS_MUSIC_SCENES[2].image,
    palette: ['#ff375f', '#ff9f0a', '#30d158', '#64d2ff', '#0a84ff'],
    strategy: 'bars',
  },
  {
    id: 'motion',
    xsId: XS_MUSIC_SCENES[3].id,
    name: XS_MUSIC_SCENES[3].name,
    description: XS_MUSIC_SCENES[3].description,
    tags: XS_MUSIC_SCENES[3].labels,
    image: XS_MUSIC_SCENES[3].image,
    palette: ['#ff453a', '#ff9f0a', '#ffd60a', '#32d74b', '#64d2ff'],
    strategy: 'pulse',
  },
];

const BUILTIN_TONES = [
  'lemon',
  'melon',
  'heart',
  'ink',
  'galaxy',
  'ember',
  'rose',
  'neon',
  'beach',
  'spring',
  'sunset',
  'aurora',
  'frost',
  'clock',
  'abyss',
  'forest',
];

const DEFAULT_XS_BUILTIN_EFFECT_ID = XS_BUILTIN_EFFECTS[XS_BUILTIN_EFFECTS.length - 1]?.id ?? 'ani-37';

const FEATURE_DRIVE_STRATEGIES: Partial<Record<string, FeatureDriveStrategy>> = {
  'ani-1': 'electric',
  'ani-2': 'heart',
  'ani-3': 'shadow',
  'ani-4': 'burst',
  'ani-5': 'flow',
  'ani-6': 'trail',
  'ani-7': 'flower',
  'ani-love': 'heart',
  'ani-8': 'electric',
  'ani-9': 'flower',
  'ani-10': 'flow',
  'ani-11': 'electric',
  'ani-12': 'shadow',
  'ani-13': 'fire',
  'ani-14': 'galaxy',
  'ani-15': 'electric',
  'ani-16': 'pulse',
  'ani-17': 'flow',
  'ani-18': 'fire',
  'ani-19': 'vortex',
  'ani-20': 'trail',
  'ani-21': 'trail',
  'ani-22': 'growth',
  'ani-23': 'vortex',
  'ani-24': 'pulse',
  'ani-25': 'frost',
  'ani-26': 'heart',
  'ani-27': 'sunset',
  'ani-28': 'flower',
  'ani-29': 'wave',
  'ani-30': 'vortex',
  'ani-31': 'flower',
  'ani-32': 'fire',
  'ani-33': 'galaxy',
  'ani-34': 'growth',
  'ani-35': 'heart',
  'ani-36': 'wave',
  'ani-37': 'wave',
};

function formatHexId(value: number) {
  return `0x${value.toString(16)}`;
}

function statusLabel(status: ConnectionStatus) {
  switch (status) {
    case 'connected':
      return '已连接';
    case 'searching':
      return '等待授权';
    case 'error':
      return '连接异常';
    default:
      return '未连接';
  }
}

function pickPreset(mode: number) {
  return LIGHTING_PRESETS.find((preset) => preset.id === mode) ?? LIGHTING_PRESETS[0];
}

function loadProfiles() {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedProfile[]) : [];
  } catch {
    return [];
  }
}

function storeProfiles(next: SavedProfile[]) {
  window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string) {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => {
      reject(new Error(`${label} 超时，请重试。`));
    }, timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(id);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(id);
        reject(error);
      },
    );
  });
}

function makePixel(hex: string, scale = 1): DirectDrivePixel {
  const { r, g, b } = hexToRgb(hex);
  return {
    R: clamp(Math.round(r * scale), 0, 255),
    G: clamp(Math.round(g * scale), 0, 255),
    B: clamp(Math.round(b * scale), 0, 255),
    isCustom: true,
  };
}

function mixHex(a: string, b: string, t: number) {
  const first = hexToRgb(a);
  const second = hexToRgb(b);
  return rgbToHex({
    r: first.r + (second.r - first.r) * t,
    g: first.g + (second.g - first.g) * t,
    b: first.b + (second.b - first.b) * t,
  });
}

function bandAverage(data: Uint8Array, startRatio: number, endRatio: number) {
  const start = Math.floor(data.length * startRatio);
  const end = Math.max(start + 1, Math.floor(data.length * endRatio));
  let total = 0;
  for (let index = start; index < end; index += 1) {
    total += data[index];
  }
  return total / (end - start) / 255;
}

function frequencyColumns(data: Uint8Array, sampleRate: number, gain: number) {
  const nyquist = sampleRate / 2;
  const minFrequency = 55;
  const maxFrequency = Math.min(12000, nyquist);
  return Array.from({ length: DIRECT_COLS }, (_, col) => {
    const startFrequency = minFrequency * Math.pow(maxFrequency / minFrequency, col / DIRECT_COLS);
    const endFrequency = minFrequency * Math.pow(maxFrequency / minFrequency, (col + 1) / DIRECT_COLS);
    const start = clamp(Math.floor(startFrequency / nyquist * data.length), 0, data.length - 1);
    const end = clamp(Math.max(start + 1, Math.ceil(endFrequency / nyquist * data.length)), 1, data.length);
    let total = 0;
    let peak = 0;
    for (let index = start; index < end; index += 1) {
      const value = data[index] / 255;
      total += value;
      peak = Math.max(peak, value);
    }
    const average = total / Math.max(end - start, 1);
    const energy = Math.max(0, (average * 0.68 + peak * 0.32) * gain * 1.75 - 0.035);
    return clamp(Math.pow(energy, 0.72), 0, 1);
  });
}

function paletteForDirectDrive(scene: MusicScene, lighting: LightingState) {
  if (lighting.palette === 'single') {
    return [lighting.color, mixHex(lighting.color, '#ffffff', 0.28), lighting.color];
  }
  if (lighting.palette === 'gradient') {
    return [lighting.color, mixHex(lighting.color, '#00d5ff', 0.48), '#7c3cff', mixHex(lighting.color, '#ffcc00', 0.35)];
  }
  if (lighting.palette === 'builtin') {
    return ['#ff3b30', '#ffcc00', '#34c759', '#00c7ff', '#5856d6', '#ff2d55'];
  }
  return scene.palette;
}

function seededUnit(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function hsvHex(hue: number, saturation: number, value: number) {
  const h = ((hue % 1) + 1) % 1;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = value * (1 - saturation);
  const q = value * (1 - f * saturation);
  const t = value * (1 - (1 - f) * saturation);
  const [r, g, b] = [[value, t, p], [q, value, p], [p, value, t], [p, q, value], [t, p, value], [value, p, q]][i % 6];
  return rgbToHex({ r: r * 255, g: g * 255, b: b * 255 });
}

function spatialGradientColor(scene: MusicScene, lighting: LightingState, x: number, y: number, tick: number) {
  if (lighting.palette === 'single') {
    return mixHex(lighting.color, '#ffffff', clamp((1 - y) * 0.18 + x * 0.08, 0, 0.24));
  }
  const time = tick / 80;
  const epoch = Math.floor(time);
  const transition = (1 - Math.cos((time - epoch) * Math.PI)) / 2;
  const randomHue = (corner: number) => {
    const from = seededUnit(epoch * 11 + corner * 37 + 3);
    const to = seededUnit((epoch + 1) * 11 + corner * 37 + 3);
    let delta = to - from;
    if (delta > 0.5) delta -= 1;
    if (delta < -0.5) delta += 1;
    return from + delta * transition;
  };
  if (lighting.palette === 'builtin') {
    return hsvHex(x * 0.72 + y * 0.28 - tick * 0.006, 0.92, 1);
  }
  if (lighting.palette === 'gradient') {
    const originHue = randomHue(0);
    const lowerLeftDistance = Math.hypot(x, y * 1.7) / Math.hypot(1, 1.7);
    const spatialPhase = scene.strategy === 'wave'
      ? lowerLeftDistance * 0.72
      : x * 0.52 + y * 0.2;
    const coordinateHue = originHue + spatialPhase + Math.sin(tick * 0.025 + spatialPhase * 7) * 0.025;
    const brightness = clamp(0.82 + (1 - y) * 0.18, 0, 1);
    return hsvHex(coordinateHue, 0.86, brightness);
  }
  const palette = paletteForDirectDrive(scene, lighting);
  const position = (x * 0.68 + y * 0.32 + tick * 0.008) * (palette.length - 1);
  const index = Math.floor(position);
  return mixHex(palette[index % palette.length], palette[(index + 1) % palette.length], position - index);
}

function buildDirectDriveFrame(
  scene: MusicScene,
  lighting: LightingState,
  audio: Pick<AudioState, 'level' | 'bass' | 'mid' | 'treble'> & { spectrum?: number[] },
  tick: number,
  coordinateMap?: LightingCoordinateMap | null,
) {
  const matrix: DirectDrivePixel[][] = [];
  const energy = clamp(audio.level, 0, 1);
  for (let row = 0; row < DIRECT_ROWS; row += 1) {
    const line: DirectDrivePixel[] = [];
    for (let col = 0; col < DIRECT_COLS; col += 1) {
      const firmwareCoordinate = coordinateMap?.get(`${row}:${col}`);
      if (coordinateMap?.size && !firmwareCoordinate) {
        line.push(makePixel('#000000', 0));
        continue;
      }
      const fallback = nearestAe68Coordinate(row, col);
      const x = firmwareCoordinate?.x ?? fallback.x;
      const y = firmwareCoordinate?.y ?? 1 - fallback.y;
      const effectX = x;
      const effectY = y;
      const spectrumCol = clamp(Math.round(effectX * (DIRECT_COLS - 1)), 0, DIRECT_COLS - 1);
      const fallbackBand = effectX < 0.5
        ? audio.bass + (audio.mid - audio.bass) * effectX * 2
        : audio.mid + (audio.treble - audio.mid) * (effectX - 0.5) * 2;
      const currentBand = audio.spectrum?.[spectrumCol] ?? fallbackBand;
      const previousBand = audio.spectrum?.[Math.max(0, spectrumCol - 1)] ?? currentBand;
      const nextBand = audio.spectrum?.[Math.min(DIRECT_COLS - 1, spectrumCol + 1)] ?? currentBand;
      const columnEnergy = previousBand * 0.22 + currentBand * 0.56 + nextBand * 0.22;
      const columnHeight = clamp(columnEnergy * 1.18, 0, 1);
      const keyHeight = effectY;
      const barGate = clamp((columnHeight - keyHeight + 0.12) / 0.14, 0, 1);
      const centerDistance = Math.hypot((effectX - 0.5) * 1.25, (effectY - 0.5) * 0.9);
      const bassField = clamp(1.18 - centerDistance * 1.7, 0, 1) * audio.bass;
      const midField = clamp(0.35 + Math.sin((effectX * 1.7 - tick * 0.018) * Math.PI * 2 + effectY * 2.4) * 0.32, 0, 1) * audio.mid;
      const trebleSeed = seededUnit(col * 19 + row * 43 + Math.floor(tick / 2) * 7);
      const trebleField = trebleSeed > 0.7 ? audio.treble * (0.45 + trebleSeed * 0.55) : audio.treble * 0.12;
      let intensity = clamp(0.025 + energy * 0.42 + bassField * 0.48 + midField * 0.32 + trebleField * 0.55, 0, 1);
      if (scene.strategy === 'wave') {
        const lowerLeftDistance = Math.hypot(x, y * 1.7) / Math.hypot(1, 1.7);
        const wave = Math.sin((lowerLeftDistance * 2.35 - tick * 0.021) * Math.PI * 2) * 0.5 + 0.5;
        const originField = clamp(1.08 - lowerLeftDistance * 1.25, 0, 1);
        intensity = clamp(
          0.02 + audio.bass * originField * 0.82 + audio.mid * wave * 0.68 + trebleField * 0.28,
          0,
          1,
        );
      }
      if (scene.strategy === 'bars') {
        intensity = clamp(0.16 + columnEnergy * 0.84, 0, 1);
      }
      if (scene.strategy === 'pulse') {
        const radius = (tick * 0.022) % 1;
        const pulseRing = clamp(1 - Math.abs(centerDistance - radius) * 7, 0, 1);
        intensity = clamp(0.025 + energy * 0.32 + pulseRing * (audio.bass * 0.65 + audio.mid * 0.32) + trebleField * 0.45, 0, 1);
      }
      intensity *= barGate;
      if (barGate <= 0.02) intensity = 0;
      const color = spatialGradientColor(scene, lighting, x, y, tick);
      line.push(makePixel(color, intensity));
    }
    matrix.push(line);
  }
  return matrix;
}

  function featureStrategyFor(effect: FeatureBuiltInEffectCard | undefined): FeatureDriveStrategy | null {
    if (!effect) {
      return null;
    }
    return FEATURE_DRIVE_STRATEGIES[effect.id] ?? null;
  }

  function featureModeLabel(effect: FeatureBuiltInEffectCard | undefined) {
    if (effect && XS_ENGINE_SCRIPT_BY_EFFECT[effect.id]) {
      return 'WebHID 字节码转写';
    }
    return featureStrategyFor(effect) ? 'WebHID 兼容实现' : '待实现';
  }

function featurePalette(strategy: FeatureDriveStrategy) {
  switch (strategy) {
    case 'fire':
      return ['#170000', '#9f1200', '#ff3b00', '#ffb000', '#fff2a3'];
    case 'electric':
      return ['#020617', '#0a4cff', '#00d5ff', '#ffffff', '#7c3cff'];
    case 'heart':
      return ['#210010', '#ff2d55', '#ff8ac8', '#ffffff', '#ffccdd'];
    case 'burst':
      return ['#120008', '#ff3b30', '#ff9f0a', '#ffd60a', '#ffffff'];
    case 'wave':
      return ['#00396f', '#00a8ff', '#7ee7ff', '#fff2a6'];
    case 'galaxy':
      return ['#02051a', '#123bd8', '#7e4dff', '#00d5ff', '#ffffff'];
    case 'flower':
      return ['#ff8ac8', '#ffd7ee', '#fffafc', '#8fe7ff', '#68d391'];
    case 'trail':
      return ['#06111f', '#ffd60a', '#ff9f0a', '#34c759', '#00d5ff'];
    case 'growth':
      return ['#061a0d', '#14b85a', '#7cff6b', '#d9ff9c', '#00d5ff'];
    case 'frost':
      return ['#001226', '#0a84ff', '#7ee7ff', '#e9fbff', '#ffffff'];
    case 'pulse':
      return ['#07111f', '#34c759', '#d9ff9c', '#ffd60a', '#ffffff'];
    case 'shadow':
      return ['#07000f', '#3b145f', '#0c5a42', '#ff2d55', '#9b5cff'];
    case 'sunset':
      return ['#2b0613', '#ff453a', '#ff9f0a', '#ffd60a', '#fff0b3'];
    case 'vortex':
      return ['#050b19', '#00d5ff', '#7c3cff', '#ff2d55', '#ffd60a'];
    case 'flow':
    default:
      return ['#ff2d55', '#ffcc00', '#34c759', '#00c7ff', '#7c3cff'];
  }
}

function paletteColor(palette: string[], index: number) {
  if (!palette.length) {
    return '#ffffff';
  }
  const normalized = ((Math.floor(index) % palette.length) + palette.length) % palette.length;
  return palette[normalized] ?? '#ffffff';
}

function tonalColor(palette: string[], fallback: string, index: number) {
  return palette.length ? paletteColor(palette, index) : fallback;
}

async function samplePaletteFromImage(src: string) {
  const cached = sampledPaletteCache.get(src);
  if (cached) {
    return cached;
  }
  const fallback = ['#ff2d55', '#ffcc00', '#00d5ff', '#7c3cff', '#ffffff'];
  const palette = await new Promise<string[]>((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 32;
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) {
          resolve(fallback);
          return;
        }
        context.drawImage(image, 0, 0, size, size);
        const data = context.getImageData(0, 0, size, size).data;
        const buckets = new Map<string, { r: number; g: number; b: number; score: number; count: number }>();
        for (let index = 0; index < data.length; index += 16) {
          const r = data[index] ?? 0;
          const g = data[index + 1] ?? 0;
          const b = data[index + 2] ?? 0;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const saturation = max === 0 ? 0 : (max - min) / max;
          const brightness = max / 255;
          if (brightness < 0.12) {
            continue;
          }
          const key = `${Math.round(r / 32)}-${Math.round(g / 32)}-${Math.round(b / 32)}`;
          const current = buckets.get(key) ?? { r: 0, g: 0, b: 0, score: 0, count: 0 };
          current.r += r;
          current.g += g;
          current.b += b;
          current.count += 1;
          current.score += saturation * 1.8 + brightness;
          buckets.set(key, current);
        }
        const sampled = [...buckets.values()]
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
          .map((bucket) => rgbToHex({ r: bucket.r / bucket.count, g: bucket.g / bucket.count, b: bucket.b / bucket.count }));
        resolve(sampled.length >= 3 ? sampled : fallback);
      } catch {
        resolve(fallback);
      }
    };
    image.onerror = () => resolve(fallback);
    image.src = src;
  });
  sampledPaletteCache.set(src, palette);
  return palette;
}

function buildFeatureDirectDriveFrame(runtime: FeatureDriveRuntime, tick: number) {
  const translatedFrame = buildXsEngineFrame(runtime.effectId, tick);
  if (translatedFrame) {
    return translatedFrame;
  }
  const matrix: DirectDrivePixel[][] = [];
  const { effectId, strategy } = runtime;
  const palette = runtime.palette.length ? runtime.palette : featurePalette(strategy);
  const phase = tick * 0.05;
  for (let row = 0; row < DIRECT_ROWS; row += 1) {
    const line: DirectDrivePixel[] = [];
    for (let col = 0; col < DIRECT_COLS; col += 1) {
      const x = col / Math.max(DIRECT_COLS - 1, 1);
      const y = row / Math.max(DIRECT_ROWS - 1, 1);
      let color = paletteColor(palette, 0);
      let intensity = 0.35;

      if (effectId === 'ani-37') {
        const wave = (Math.sin((x * 2.2 - phase * 0.62) * Math.PI * 2 + y * 1.8) + 1) / 2;
        const foam = Math.max(0, 1 - Math.abs(y - (0.14 + Math.sin(x * 8 + phase) * 0.04)) * 8);
        const bubbleSeed = Math.sin(col * 12.989 + row * 78.233 + tick * 0.47);
        const bubbleColumn = Math.max(0, 1 - Math.abs(((y + phase * 0.12 + (col % 5) * 0.17) % 1) - 0.18) * 8);
        const bubble = bubbleSeed > 0.18 ? bubbleColumn : 0;
        const lemon = tonalColor(palette, '#ffe45c', 1);
        const soda = tonalColor(palette, '#ffd166', 2);
        const water = tonalColor(palette, '#65d6ff', 3);
        color = mixHex(mixHex(soda, water, wave * 0.42), '#ffffff', foam * 0.75 + bubble * 0.36);
        intensity = clamp(0.2 + wave * 0.38 + foam * 0.5 + bubble * 0.42 + (1 - y) * 0.16, 0, 1);
        if (x < 0.18 && y > 0.48) {
          color = mixHex(lemon, color, 0.28);
          intensity = clamp(intensity + 0.18, 0, 1);
        }
      } else if (effectId === 'ani-32') {
        const leap = (phase * 0.22) % 1;
        const bodyLine = Math.abs(y - (0.56 + Math.sin((x - leap) * 10) * 0.1));
        const tail = Math.max(0, 1 - ((x - leap + 1) % 1) / 0.44);
        const flame = Math.sin(x * 12 - phase * 2.7) * 0.18 + Math.sin((x + y) * 20 + phase * 3.3) * 0.14;
        const body = Math.max(0, 1 - bodyLine * 8) * tail;
        const eyeBand = Math.max(0, 1 - Math.abs(y - 0.42) * 16) * Math.max(0, 1 - Math.abs(x - ((leap + 0.18) % 1)) * 22);
        color = mixHex(tonalColor(palette, '#ff3b00', 1), tonalColor(palette, '#ffd166', 3), clamp(body + flame, 0, 1));
        intensity = clamp(0.1 + body * 0.92 + tail * 0.34 + flame * 0.45 + eyeBand, 0, 1);
        if (eyeBand > 0.1) {
          color = '#fff6a5';
        }
      } else if (effectId === 'ani-34') {
        const river = (Math.sin((x * 2.8 - phase * 0.5) * Math.PI * 2 + y * 2.4) + 1) / 2;
        const boat = Math.max(0, 1 - Math.abs(x - ((phase * 0.18) % 1)) * 9) * Math.max(0, 1 - Math.abs(y - 0.62) * 7);
        const leaf = Math.max(0, 1 - Math.abs(y - (0.28 + Math.sin(x * 7 + phase) * 0.08)) * 9) * Math.max(0, 1 - Math.abs(((x + phase * 0.13) % 1) - 0.62) * 5);
        const wake = Math.max(0, 1 - Math.abs(x - (((phase * 0.18) - 0.16 + 1) % 1)) * 6) * Math.max(0, 1 - Math.abs(y - 0.7) * 8);
        color = mixHex(tonalColor(palette, '#1fbf84', 1), tonalColor(palette, '#8fffd1', 3), river * 0.55);
        color = mixHex(color, '#f6e7a8', boat * 0.8);
        color = mixHex(color, '#d9ff8f', leaf * 0.65);
        intensity = clamp(0.16 + river * 0.42 + boat * 0.72 + leaf * 0.48 + wake * 0.28, 0, 1);
      } else if (effectId === 'ani-33') {
        const railY = 0.66 - x * 0.38 + Math.sin(x * 8 + phase) * 0.04;
        const rail = Math.max(0, 1 - Math.abs(y - railY) * 10);
        const trainHead = (phase * 0.17) % 1;
        const train = Math.max(0, 1 - Math.abs(x - trainHead) * 12) * Math.max(0, 1 - Math.abs(y - railY) * 7);
        const rainbowTail = Math.max(0, 1 - ((x - trainHead + 1) % 1) / 0.38) * rail;
        const stars = Math.sin(x * 67 + y * 41 + tick * 0.9) > 0.9 ? 0.78 : 0;
        const colorIndex = Math.floor((x * 3 + phase * 0.18) * palette.length);
        color = mixHex(tonalColor(palette, '#1039ff', colorIndex), tonalColor(palette, '#7df9ff', colorIndex + 1), y);
        color = mixHex(color, '#ffffff', train * 0.75 + stars * 0.5);
        intensity = clamp(0.08 + rail * 0.48 + rainbowTail * 0.62 + train * 0.9 + stars, 0, 1);
      } else if (strategy === 'fire') {
        const flame = Math.sin(x * 7 + phase * 1.6) * 0.22 + Math.sin((x + y) * 13 - phase * 2.4) * 0.18;
        const heat = clamp(1 - y * 0.72 + flame, 0, 1);
        const colorIndex = Math.min(palette.length - 2, Math.floor(heat * (palette.length - 1)));
        color = mixHex(paletteColor(palette, colorIndex), paletteColor(palette, colorIndex + 1), (heat * (palette.length - 1)) % 1);
        intensity = clamp(0.18 + heat * 0.88, 0, 1);
      } else if (strategy === 'electric') {
        const boltCenter = (0.5 + Math.sin(phase * 1.7) * 0.26 + Math.sin(y * 9 + phase) * 0.06 + 1) % 1;
        const bolt = Math.max(0, 1 - Math.abs(x - boltCenter) * 18);
        const spark = Math.sin((x * 53 + y * 29 + tick * 1.9)) > 0.86 ? 0.75 : 0;
        color = mixHex(paletteColor(palette, 1 + Math.floor((y + phase * 0.18) * 3) % 3), '#ffffff', bolt * 0.62 + spark * 0.2);
        intensity = clamp(0.08 + bolt * 0.95 + spark, 0, 1);
      } else if (strategy === 'heart') {
        const beat = Math.max(
          Math.exp(-Math.pow(((phase * 0.72) % 1) - 0.08, 2) / 0.004),
          Math.exp(-Math.pow(((phase * 0.72) % 1) - 0.28, 2) / 0.008) * 0.72,
        );
        const dx = (x - 0.5) * 2.0;
        const dy = (y - 0.52) * 2.2;
        const heartShape = Math.pow(dx * dx + dy * dy - 0.34, 3) - dx * dx * dy * dy * dy;
        const glow = clamp((0.08 - heartShape) * 2.8 + beat * 0.62, 0, 1);
        color = mixHex(paletteColor(palette, 1), paletteColor(palette, 3), glow * 0.45 + beat * 0.2);
        intensity = clamp(0.12 + glow * 0.78 + beat * 0.25, 0, 1);
      } else if (strategy === 'burst') {
        const dx = x - 0.5;
        const dy = (y - 0.5) * 2.6;
        const radius = Math.sqrt(dx * dx + dy * dy);
        const ring = Math.max(0, 1 - Math.abs(radius - ((phase * 0.22) % 0.9)) * 7);
        const core = Math.max(0, 1 - radius * 4);
        const blast = clamp(ring + core * 0.8, 0, 1);
        color = mixHex(paletteColor(palette, Math.floor(clamp(blast, 0, 0.99) * (palette.length - 1))), '#ffffff', core * 0.45);
        intensity = clamp(0.08 + blast * 0.92, 0, 1);
      } else if (strategy === 'wave') {
        const wave = (Math.sin((x * 2.8 - phase) * Math.PI * 2 + y * 2.2) + 1) / 2;
        const foam = Math.max(0, 1 - Math.abs(wave - 0.72) * 5);
        color = mixHex(paletteColor(palette, Math.floor((x + phase * 0.08) * 3) % 3), paletteColor(palette, 3), foam);
        intensity = clamp(0.18 + wave * 0.58 + foam * 0.28, 0, 1);
      } else if (strategy === 'galaxy') {
        const rail = Math.abs(y - (0.55 + Math.sin(x * 5 + phase) * 0.18));
        const star = Math.sin((x * 41 + y * 23 + tick) * 1.7) > 0.93 ? 0.9 : 0;
        const glow = clamp(1 - rail * 5.2 + star, 0, 1);
        const colorIndex = Math.floor((x * 2.6 + phase * 0.25) * palette.length) % palette.length;
        color = mixHex(paletteColor(palette, colorIndex), paletteColor(palette, colorIndex + 1), y);
        intensity = clamp(0.1 + glow * 0.9, 0, 1);
      } else if (strategy === 'flower') {
        const cx = 0.5 + Math.sin(phase * 0.7) * 0.08;
        const cy = 0.5 + Math.cos(phase * 0.5) * 0.08;
        const dx = x - cx;
        const dy = (y - cy) * 2.6;
        const angle = Math.atan2(dy, dx);
        const radius = Math.sqrt(dx * dx + dy * dy);
        const petal = (Math.cos(angle * 6 - phase * 2) + 1) / 2;
        const bloom = clamp(1 - radius * 2.2 + petal * 0.42, 0, 1);
        color = mixHex(paletteColor(palette, Math.floor((angle + Math.PI) / (Math.PI * 2) * palette.length)), '#ffffff', bloom * 0.3);
        intensity = clamp(0.12 + bloom * 0.86, 0, 1);
      } else if (strategy === 'trail') {
        const head = (phase * 0.23) % 1;
        const path = (x + Math.sin(y * Math.PI * 2 + phase) * 0.08 + 1) % 1;
        const distance = (path - head + 1) % 1;
        const trail = distance < 0.32 ? 1 - distance / 0.32 : 0;
        const dot = Math.max(0, 1 - Math.abs(distance) * 24);
        color = mixHex(paletteColor(palette, 1 + Math.floor((y + phase * 0.12) * 3) % 3), paletteColor(palette, 4), dot * 0.5);
        intensity = clamp(0.06 + trail * 0.72 + dot * 0.42, 0, 1);
      } else if (strategy === 'growth') {
        const reach = (phase * 0.13) % 1.25;
        const branch = Math.abs(y - (0.5 + Math.sin(x * 9 + phase) * 0.18));
        const front = Math.max(0, 1 - Math.abs(x - reach) * 8);
        const vine = Math.max(0, 1 - branch * 8) * (x < reach ? 1 : front);
        color = mixHex(paletteColor(palette, 1 + Math.floor(y * 2) % 2), paletteColor(palette, 3), front * 0.5);
        intensity = clamp(0.08 + vine * 0.84 + front * 0.2, 0, 1);
      } else if (strategy === 'frost') {
        const gust = (x - phase * 0.18 + y * 0.22 + 1) % 1;
        const edge = Math.max(0, 1 - Math.abs(gust - 0.42) * 4.5);
        const crystal = Math.sin(x * 31 + y * 17 - phase * 4) > 0.74 ? 0.38 : 0;
        color = mixHex(paletteColor(palette, Math.floor(gust * (palette.length - 1))), '#ffffff', edge * 0.45 + crystal);
        intensity = clamp(0.14 + edge * 0.72 + crystal, 0, 1);
      } else if (strategy === 'pulse') {
        const dx = x - 0.5;
        const dy = (y - 0.5) * 2.7;
        const radius = Math.sqrt(dx * dx + dy * dy);
        const ring = Math.max(0, 1 - Math.abs(radius - ((phase * 0.18) % 0.75)) * 9);
        const breath = (Math.sin(phase * Math.PI * 1.2) + 1) / 2;
        color = mixHex(paletteColor(palette, 1), paletteColor(palette, 4), ring * 0.46 + breath * 0.16);
        intensity = clamp(0.12 + ring * 0.76 + breath * 0.22, 0, 1);
      } else if (strategy === 'shadow') {
        const seam = Math.sin(x * 8 + phase) * Math.cos(y * 7 - phase * 1.4);
        const ember = Math.sin((x + y) * 23 + phase * 3) > 0.82 ? 0.45 : 0;
        const colorIndex = Math.floor(((seam + 1) / 2) * (palette.length - 1));
        color = mixHex(paletteColor(palette, colorIndex), paletteColor(palette, colorIndex + 1), (x + y + phase * 0.1) % 1);
        intensity = clamp(0.12 + Math.abs(seam) * 0.38 + ember, 0, 1);
      } else if (strategy === 'sunset') {
        const glowLine = Math.max(0, 1 - Math.abs(y - (0.72 - Math.sin(phase * 0.7) * 0.08)) * 4);
        const sweep = (x + phase * 0.08) % 1;
        color = mixHex(paletteColor(palette, Math.floor(sweep * (palette.length - 1))), paletteColor(palette, 4), glowLine * 0.35);
        intensity = clamp(0.18 + glowLine * 0.55 + (1 - y) * 0.24, 0, 1);
      } else if (strategy === 'vortex') {
        const dx = x - 0.5;
        const dy = (y - 0.5) * 2.8;
        const radius = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx);
        const swirl = (angle / (Math.PI * 2) + radius * 2.7 - phase * 0.32 + 2) % 1;
        const colorIndex = Math.floor(swirl * palette.length) % palette.length;
        color = mixHex(paletteColor(palette, colorIndex), paletteColor(palette, colorIndex + 1), (swirl * palette.length) % 1);
        intensity = clamp(0.16 + (1 - Math.min(radius * 1.8, 1)) * 0.48 + Math.sin(swirl * Math.PI * 8) * 0.18, 0, 1);
      } else {
        const sweep = (x + phase * 0.2 + Math.sin(y * Math.PI + phase) * 0.08 + 2) % 1;
        const colorIndex = Math.floor(sweep * palette.length) % palette.length;
        color = mixHex(paletteColor(palette, colorIndex), paletteColor(palette, colorIndex + 1), (sweep * palette.length) % 1);
        intensity = clamp(0.22 + Math.sin((x - phase * 0.22) * Math.PI * 2) * 0.22 + 0.42, 0, 1);
      }

      line.push(makePixel(color, intensity));
    }
    matrix.push(line);
  }
  return matrix;
}

async function createMicAudioSession(smoothing: number): Promise<AudioSession> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error('当前浏览器不支持 Web Audio API');
  }
  const context = new AudioContextCtor();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = smoothing;
  source.connect(analyser);
  return { stream, context, analyser };
}

async function createSystemAudioSession(smoothing: number): Promise<AudioSession> {
  if (!navigator.mediaDevices.getDisplayMedia) {
    throw new Error('当前浏览器不支持系统音频捕获');
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  if (!stream.getAudioTracks().length) {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error('共享内容没有音频，请重新选择并勾选“共享音频”');
  }
  const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error('当前浏览器不支持 Web Audio API');
  }
  const context = new AudioContextCtor();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = smoothing;
  source.connect(analyser);
  return { stream, context, analyser };
}

async function createFileAudioSession(file: File, smoothing: number): Promise<AudioSession> {
  const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error('当前浏览器不支持 Web Audio API');
  }
  const context = new AudioContextCtor();
  const element = new Audio(URL.createObjectURL(file));
  element.loop = true;
  element.crossOrigin = 'anonymous';
  const source = context.createMediaElementSource(element);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = smoothing;
  source.connect(analyser);
  analyser.connect(context.destination);
  await element.play();
  return { context, analyser, element };
}

function hexToRgbToStatic(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  return { R: r, G: g, B: b };
}

export function App() {
  const [view, setView] = useState<AppView>('music');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [statusNote, setStatusNote] = useState('等待设备授权。');
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [deviceInfo, setDeviceInfo] = useState<Record<string, unknown> | null>(null);
  const [keyboardMode, setKeyboardMode] = useState<Record<string, unknown> | null>(null);
  const [lighting, setLighting] = useState<LightingState>({
    area: 'Keyboard',
    lamp: 'SingleLighting',
    mode: LIGHTING_PRESETS[0].id,
    luminance: 70,
    speed: 35,
    direction: 'Forward',
    selectStaticColor: 0,
    color: '#ffcc00',
    palette: 'colorful',
  });
  const [audio, setAudio] = useState<AudioState>({
    active: false,
    source: 'mic',
    level: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    gain: 1.35,
    smoothing: 0.72,
    fileName: '',
    lastError: null,
  });
  const [selectedSceneId, setSelectedSceneId] = useState<MusicScene['id']>('flow');
  const [builtInCategory, setBuiltInCategory] = useState<BuiltInCategory>('native');
  const [selectedNativeMode, setSelectedNativeMode] = useState(LIGHTING_PRESETS[0].id);
  const [selectedFeatureId, setSelectedFeatureId] = useState(DEFAULT_XS_BUILTIN_EFFECT_ID);
  const [activeBuiltInEffect, setActiveBuiltInEffect] = useState<ActiveBuiltInEffect | null>(null);
  const [profiles, setProfiles] = useState<SavedProfile[]>(() => loadProfiles());
  const [profileName, setProfileName] = useState('AE68 灯效配置');
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [diagnosticBusy, setDiagnosticBusy] = useState(false);
  const [diagnostics, setDiagnostics] = useState<LightingReadDiagnostic[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<AudioSession | null>(null);
  const lastAudioFileRef = useRef<File | null>(null);
  const audioTimerWorkerRef = useRef<Worker | null>(null);
  const featureAnimationFrameRef = useRef<number | null>(null);
  const tickRef = useRef(0);
  const spectrumRef = useRef<number[]>(Array(DIRECT_COLS).fill(0));
  const lightingCoordinateMapRef = useRef<LightingCoordinateMap | null>(null);
  const featureTickRef = useRef(0);
  const lastDirectFrameAtRef = useRef(0);
  const lastFeatureFrameAtRef = useRef(0);
  const latestAudioRef = useRef(audio);
  const latestLightingRef = useRef(lighting);
  const latestSceneRef = useRef<MusicScene>(MUSIC_SCENES[0]);
  const latestConnectionStatusRef = useRef<ConnectionStatus>('idle');
  const baseLightingWriteInFlightRef = useRef(false);
  const directDriveInFlightRef = useRef(false);
  const pendingRealtimeLightingRef = useRef<LightingState | null>(null);
  const pendingDirectFrameRef = useRef<DirectDrivePixel[][] | null>(null);
  const directDriveAreaRef = useRef<LightingState['area']>('Keyboard');
  const realtimePausedRef = useRef(false);

  const selectedScene = useMemo(() => MUSIC_SCENES.find((scene) => scene.id === selectedSceneId) ?? MUSIC_SCENES[0], [selectedSceneId]);
  const nativeEffectCards: NativeBuiltInEffectCard[] = useMemo(
    () =>
      LIGHTING_PRESETS.map((preset, index) => ({
        id: preset.id,
        mode: preset.id,
        name: preset.name,
        description: preset.description,
        labels: ['SDK', '自带灯效'],
        tone: BUILTIN_TONES[index % BUILTIN_TONES.length],
      })),
    [],
  );
  const featureEffectCards: FeatureBuiltInEffectCard[] = useMemo(
    () =>
      [...XS_BUILTIN_EFFECTS].reverse().map((effect, index) => ({
        id: effect.id,
        name: effect.name,
        description: effect.description,
        labels: effect.labels,
        image: effect.image,
        tone: BUILTIN_TONES[index % BUILTIN_TONES.length],
      })),
    [],
  );
  const selectedNativePreset = useMemo(() => pickPreset(selectedNativeMode), [selectedNativeMode]);
  const selectedFeatureEffect = useMemo(
    () => featureEffectCards.find((effect) => effect.id === selectedFeatureId) ?? featureEffectCards[0],
    [featureEffectCards, selectedFeatureId],
  );

  useEffect(() => {
    client.onUsbChange((payload) => {
      setStatusNote(`USB 事件：${JSON.stringify(payload)}`);
    });
  }, []);

  useEffect(() => {
    latestAudioRef.current = audio;
    if (audioRef.current) {
      audioRef.current.analyser.smoothingTimeConstant = audio.smoothing;
    }
  }, [audio]);

  useEffect(() => {
    latestLightingRef.current = lighting;
  }, [lighting]);

  useEffect(() => {
    latestSceneRef.current = selectedScene;
    if (audio.active) {
      setStatusNote(`已切换律动模式：${selectedScene.name}。`);
    }
  }, [selectedScene, audio.active]);

  useEffect(() => {
    latestConnectionStatusRef.current = connectionStatus;
    if (connectionStatus === 'connected') {
      flushQueuedDirectFrame();
      flushQueuedRealtimeLighting();
    }
  }, [connectionStatus]);

  useEffect(() => {
    const styles = deviceInfo?.keyLayoutStyles;
    if (Array.isArray(styles)) {
      lightingCoordinateMapRef.current = buildFirmwareCoordinateMap(styles as KeyLayoutStyleItem[]);
    }
  }, [deviceInfo]);

  useEffect(() => {
    void refreshAuthorizedDevices();
    const id = window.setInterval(() => {
      void refreshAuthorizedDevices();
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => () => {
    stopAudioSession();
    stopFeatureDirectDrive(false);
  }, []);

  function normalizeDevices(list: DeviceSummary[]) {
    return list.map((item) => ({
      id: item.id,
      productName: item.productName ?? 'AE68 Pro',
      vendorId: item.vendorId,
      productId: item.productId,
      usagePage: item.usagePage,
      usage: item.usage,
    }));
  }

  function updateDeviceList(list: DeviceSummary[], emptyMessage: string) {
    const normalized = normalizeDevices(list);
    setDevices(normalized);
    if (!selectedDeviceId && normalized[0]) {
      setSelectedDeviceId(normalized[0].id);
    }
    setConnectionStatus((prev) => (prev === 'connected' ? prev : normalized.length ? 'idle' : 'searching'));
    setStatusNote(normalized.length ? `发现 ${normalized.length} 台已授权 HID 设备。` : emptyMessage);
  }

  async function refreshAuthorizedDevices() {
    try {
      const list = await client.getAuthorizedDevices();
      updateDeviceList(list, '未发现已授权设备，请点击“授权设备”并在浏览器弹窗里选择 AE68 Pro。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '读取已授权设备失败';
      setConnectionStatus('error');
      setStatusNote(message);
    }
  }

  async function requestDevices() {
    try {
      setDeviceBusy(true);
      setConnectionStatus('searching');
      setStatusNote('请在浏览器弹出的 HID 设备窗口里选择 AE68 Pro。');
      const list = await client.getDevices();
      updateDeviceList(list, '没有选择设备，请重新点击“授权设备”。');
      const normalized = normalizeDevices(list);
      const target = normalized.find((device) => device.id === selectedDeviceId) ?? normalized[0];
      if (target) {
        setSelectedDeviceId(target.id);
        await connectSelected(target.id, false);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '读取设备失败';
      setConnectionStatus('error');
      setStatusNote(message);
    } finally {
      setDeviceBusy(false);
    }
  }

  async function connectSelected(deviceId = selectedDeviceId, manageBusy = true) {
    if (!deviceId) {
      setStatusNote('请先选择一个设备。');
      return;
    }
    if (manageBusy) {
      setDeviceBusy(true);
    }
    setConnectionStatus('searching');
    setStatusNote('设备已授权，正在自动连接...');
    try {
      await client.connect(deviceId);
      const { info, mode, lightingArea, doubleLighting, specialLighting } = await client.getDeviceInfo();
      setDeviceInfo({
        info,
        lightingArea,
        doubleLighting,
        specialLighting,
      });
      setKeyboardMode((mode as Record<string, unknown> | null) ?? null);
      setConnectionStatus('connected');
      setStatusNote(`已授权并连接 ${deviceId}，正在读取固件键位矩阵...`);
      try {
        const keyLayoutStyles = await client.getKeyLayoutStyles(DIRECT_ROWS);
        const coordinateMap = buildFirmwareCoordinateMap(keyLayoutStyles);
        lightingCoordinateMapRef.current = coordinateMap;
        setDeviceInfo((current) => ({ ...(current ?? {}), keyLayoutStyles }));
        setStatusNote(`已连接 ${deviceId}，固件矩阵识别到 ${coordinateMap.size} 个灯位。`);
      } catch (layoutError) {
        lightingCoordinateMapRef.current = null;
        const message = layoutError instanceof Error ? layoutError.message : '未知错误';
        setStatusNote(`已连接 ${deviceId}，但固件矩阵读取失败，将使用兼容布局：${message}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '连接失败';
      setConnectionStatus('error');
      setStatusNote(message);
    } finally {
      if (manageBusy) {
        setDeviceBusy(false);
      }
    }
  }

  async function disconnect() {
    setDeviceBusy(true);
    try {
      stopAudioSession();
      setActiveBuiltInEffect(null);
      await client.disconnect();
      setConnectionStatus('idle');
      setStatusNote('已断开连接。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '断开失败';
      setStatusNote(message);
    } finally {
      setDeviceBusy(false);
    }
  }

  function wait(ms: number) {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  async function waitForLightingIdle() {
    while (baseLightingWriteInFlightRef.current || directDriveInFlightRef.current) {
      await wait(25);
    }
  }

  function flushQueuedRealtimeLighting() {
    if (realtimePausedRef.current || baseLightingWriteInFlightRef.current || latestConnectionStatusRef.current !== 'connected') {
      return;
    }
    const state = pendingRealtimeLightingRef.current;
    if (!state) {
      return;
    }
    pendingRealtimeLightingRef.current = null;
    baseLightingWriteInFlightRef.current = true;
    void sendLightingState(state, true).finally(() => {
      baseLightingWriteInFlightRef.current = false;
      flushQueuedRealtimeLighting();
    });
  }

  function queueRealtimeLighting(next: LightingState) {
    if (realtimePausedRef.current) {
      return;
    }
    pendingRealtimeLightingRef.current = next;
    flushQueuedRealtimeLighting();
  }

  function flushQueuedDirectFrame() {
    if (realtimePausedRef.current || directDriveInFlightRef.current || latestConnectionStatusRef.current !== 'connected') {
      return;
    }
    const frame = pendingDirectFrameRef.current;
    if (!frame) {
      return;
    }
    pendingDirectFrameRef.current = null;
    directDriveInFlightRef.current = true;
    void client.setLightingDirectDrive(directDriveAreaRef.current, frame, { rows: DIRECT_ROWS, cols: DIRECT_COLS })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        setStatusNote(`键盘直驱写入失败：${message}`);
      })
      .finally(() => {
        directDriveInFlightRef.current = false;
        flushQueuedDirectFrame();
      });
  }

  function queueDirectFrame(frame: DirectDrivePixel[][]) {
    if (realtimePausedRef.current) {
      return;
    }
    pendingDirectFrameRef.current = frame;
    flushQueuedDirectFrame();
  }

  async function clearKeyboardBeforeMusic() {
    stopFeatureDirectDrive(false);
    setActiveBuiltInEffect(null);
    pendingRealtimeLightingRef.current = null;
    pendingDirectFrameRef.current = null;
    directDriveAreaRef.current = 'Keyboard';
    tickRef.current = 0;
    lastDirectFrameAtRef.current = 0;
    if (latestConnectionStatusRef.current !== 'connected') {
      return;
    }
    await waitForLightingIdle();
    const clearFrame = Array.from({ length: DIRECT_ROWS }, () =>
      Array.from({ length: DIRECT_COLS }, () => makePixel('#000000')),
    );
    directDriveInFlightRef.current = true;
    try {
      await client.setLightingDirectDrive('Keyboard', clearFrame, { rows: DIRECT_ROWS, cols: DIRECT_COLS });
      const activationFrame = buildDirectDriveFrame(
        latestSceneRef.current,
        latestLightingRef.current,
        { level: 0.24, bass: 0.22, mid: 0.18, treble: 0.14 },
        0,
        lightingCoordinateMapRef.current,
      );
      await client.setLightingDirectDrive('Keyboard', activationFrame, { rows: DIRECT_ROWS, cols: DIRECT_COLS });
    } finally {
      directDriveInFlightRef.current = false;
    }
  }

  async function runWithoutRealtimeLighting<T>(operation: () => Promise<T>) {
    const wasPaused = realtimePausedRef.current;
    realtimePausedRef.current = true;
    pendingRealtimeLightingRef.current = null;
    pendingDirectFrameRef.current = null;
    await waitForLightingIdle();
    try {
      return await operation();
    } finally {
      realtimePausedRef.current = wasPaused;
      if (!wasPaused) {
        flushQueuedRealtimeLighting();
        flushQueuedDirectFrame();
      }
    }
  }

  async function sendLightingState(state: LightingState, silent = false) {
    const presetName = pickPreset(state.mode).name;
    try {
      const baseResult = await client.setLighting({
        area: state.area,
        config: 'Base',
        lamp: state.lamp,
        data: {
          open: 'Open',
          mode: state.mode,
          luminance: state.luminance,
          speed: state.speed,
          direction: state.direction,
          selectStaticColor: state.selectStaticColor,
        },
      });
      let paletteError = '';
      try {
        await client.setLighting({
          area: state.area,
          config: 'Palette',
          lamp: state.lamp,
          data: {
            staticColors: paletteColorsFor(state),
          },
        });
      } catch (error) {
        paletteError = error instanceof Error ? error.message : '调色盘写入失败';
      }
      let readBackMode: number | null = null;
      let readBackError = '';
      if (!silent) {
        try {
          await wait(90);
          const readBack = (await withTimeout(client.readLighting(state.area, state.lamp), 1800, '写入后回读灯效')) as LightingBaseRead;
          readBackMode = readBack.mode ?? null;
        } catch (error) {
          readBackError = error instanceof Error ? error.message : '写入后回读失败';
        }
      }
      if (!silent) {
        const readBackText = readBackMode === null ? (readBackError ? `；回读失败：${readBackError}` : '') : `；回读 mode=${readBackMode}`;
        const paletteText = paletteError ? `；${paletteError}` : '';
        const prefix = readBackMode !== null && readBackMode !== state.mode ? '已发送但设备未切换到目标灯效' : '已写入自带灯效';
        setStatusNote(`${prefix}：${presetName}，目标 mode=${state.mode}${readBackText}${paletteText}。`);
      }
      if (readBackMode !== null && readBackMode !== state.mode) {
        return false;
      }
      return Boolean(baseResult);
    } catch (error) {
      const message = error instanceof Error ? error.message : '写入灯效失败';
      setStatusNote(message);
      return false;
    }
  }

  function paletteColorsFor(state: LightingState) {
    if (state.palette === 'gradient') {
      return [
        { ...hexToRgbToStatic(state.color), H: 0 },
        { ...hexToRgbToStatic(mixHex(state.color, '#00d5ff', 0.5)), H: 0 },
        { ...hexToRgbToStatic('#7c3cff'), H: 0 },
      ];
    }
    if (state.palette === 'colorful') {
      return [
        { ...hexToRgbToStatic('#ffcc00'), H: 0 },
        { ...hexToRgbToStatic('#00e676'), H: 0 },
        { ...hexToRgbToStatic('#ff2d55'), H: 0 },
      ];
    }
    if (state.palette === 'builtin') {
      return [
        { ...hexToRgbToStatic('#ff3b30'), H: 0 },
        { ...hexToRgbToStatic('#34c759'), H: 0 },
        { ...hexToRgbToStatic('#0a84ff'), H: 0 },
      ];
    }
    return [
      { ...hexToRgbToStatic(state.color), H: 0 },
      { ...hexToRgbToStatic(state.color), H: 0 },
      { ...hexToRgbToStatic(state.color), H: 0 },
    ];
  }

  async function applyLighting(next?: LightingState) {
    const state = next ?? lighting;
    if (latestConnectionStatusRef.current !== 'connected') {
      setStatusNote('请先连接设备，再应用灯效。');
      return false;
    }
    return runWithoutRealtimeLighting(async () => {
      baseLightingWriteInFlightRef.current = true;
      try {
        return await sendLightingState(state);
      } finally {
        baseLightingWriteInFlightRef.current = false;
      }
    });
  }

  async function applyNativeBuiltInEffect(mode = selectedNativeMode) {
    const preset = pickPreset(mode);
    const next: LightingState = { ...lighting, area: 'Keyboard', lamp: 'SingleLighting', mode };
    setBuiltInCategory('native');
    setSelectedNativeMode(mode);
    setLighting(next);
    stopAudioSession();
    stopFeatureDirectDrive(false);
    setStatusNote(`正在应用自带灯效：${preset.name}...`);
    const applied = await applyLighting(next);
    if (applied) {
      setActiveBuiltInEffect({
        category: 'native',
        id: String(mode),
        name: preset.name,
        description: preset.description,
        source: 'sdk',
      });
    } else {
      setActiveBuiltInEffect(null);
    }
  }

  function selectNativeBuiltInEffect(effect: NativeBuiltInEffectCard) {
    setBuiltInCategory('native');
    setSelectedNativeMode(effect.mode);
  }

  function selectFeatureBuiltInEffect(effect: FeatureBuiltInEffectCard) {
    setBuiltInCategory('feature');
    setSelectedFeatureId(effect.id);
    const strategy = featureStrategyFor(effect);
    setStatusNote(strategy ? `已选中特色灯效：${effect.name}。点击图片直接启动 WebHID 灯效。` : `已选中特色灯效：${effect.name}。该效果仍待实现，不会写入键盘。`);
  }

  async function startFeatureBuiltInEffect(effect = selectedFeatureEffect) {
    if (!effect) {
      return;
    }
    await startFeatureBuiltInApproximation(effect);
  }

  async function startFeatureBuiltInApproximation(effect = selectedFeatureEffect) {
    if (!effect) {
      return;
    }
    const strategy = featureStrategyFor(effect);
    if (!strategy) {
      stopFeatureDirectDrive();
      setBuiltInCategory('feature');
      setSelectedFeatureId(effect.id);
      setStatusNote(`特色灯效待实现：${effect.name}。不会写入键盘，也不会启动音乐律动。`);
      return;
    }
    if (latestConnectionStatusRef.current !== 'connected') {
      setBuiltInCategory('feature');
      setSelectedFeatureId(effect.id);
      setStatusNote('请先连接设备，再启动 WebHID 特色灯效。');
      return;
    }
    stopAudioSession();
    setAudio((prev) => ({ ...prev, active: false, level: 0, bass: 0, mid: 0, treble: 0 }));
    setBuiltInCategory('feature');
    setSelectedFeatureId(effect.id);
    const scriptName = XS_ENGINE_SCRIPT_BY_EFFECT[effect.id];
    setStatusNote(`正在启动 ${scriptName ? `${scriptName} 字节码转写` : 'WebHID 直驱'}：${effect.name}...`);
    const sampledPalette = await samplePaletteFromImage(effect.image);
    startFeatureDirectDriveLoop(effect, { effectId: effect.id, strategy, palette: sampledPalette });
    setStatusNote(`已开启 WebHID 特色灯效：${effect.name}${scriptName ? `（${scriptName}）` : ''}。`);
  }

  function stopActiveBuiltInEffect() {
    if (!activeBuiltInEffect) {
      return;
    }
    const stoppedName = activeBuiltInEffect.name;
    if (activeBuiltInEffect.category === 'feature') {
      stopFeatureDirectDrive(false);
    }
    setActiveBuiltInEffect(null);
    setStatusNote(`已停用特效：${stoppedName}。`);
  }

  async function toggleNativeBuiltInEffect(effect: NativeBuiltInEffectCard) {
    if (activeBuiltInEffect?.category === 'native' && activeBuiltInEffect.id === String(effect.mode)) {
      stopActiveBuiltInEffect();
      return;
    }
    await applyNativeBuiltInEffect(effect.mode);
  }

  function toggleFeatureBuiltInEffect(effect: FeatureBuiltInEffectCard) {
    if (activeBuiltInEffect?.category === 'feature' && activeBuiltInEffect.id === effect.id) {
      stopActiveBuiltInEffect();
      return;
    }
    void startFeatureBuiltInEffect(effect);
  }

  async function applyCaps() {
    const rgb = hexToRgb(lighting.color);
    try {
      await client.setCapsColor(rgb);
      setStatusNote('Caps 指示灯已同步。');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Caps 写入失败';
      setStatusNote(message);
    }
  }

  async function readCurrentLighting() {
    setDeviceBusy(true);
    try {
      setStatusNote('正在读取当前灯效...');
      const { base, palette } = await runWithoutRealtimeLighting(async () => {
        const base = (await withTimeout(client.readLighting(lighting.area, lighting.lamp), 2800, '读取基础灯效')) as LightingBaseRead;
        const palette = await withTimeout(client.readLightingPalette(lighting.area), 1800, '读取调色盘')
          .then((value) => value as LightingPaletteRead)
          .catch(() => null);
        return { base, palette };
      });
      const selectedColor = palette?.staticColors?.[base.selectStaticColor ?? lighting.selectStaticColor];
      const next: LightingState = {
        ...lighting,
        area: base.area ?? lighting.area,
        mode: base.mode ?? lighting.mode,
        luminance: base.luminance ?? lighting.luminance,
        speed: base.speed ?? lighting.speed,
        direction: base.direction ?? lighting.direction,
        selectStaticColor: base.selectStaticColor ?? lighting.selectStaticColor,
        color: selectedColor ? rgbToHex({ r: selectedColor.R ?? 255, g: selectedColor.G ?? 204, b: selectedColor.B ?? 0 }) : lighting.color,
      };
      setLighting(next);
      setBuiltInCategory('native');
      setSelectedNativeMode(next.mode);
      setStatusNote(palette ? `已读取当前灯效：${pickPreset(next.mode).name}。` : `已读取基础灯效：${pickPreset(next.mode).name}；调色盘读取超时，保留当前颜色。`);
    } catch (error) {
      const message = error instanceof Error ? error.message : '读取当前灯效失败';
      setStatusNote(message);
    } finally {
      setDeviceBusy(false);
    }
  }

  async function runReadDiagnostics() {
    setDiagnosticBusy(true);
    setStatusNote('正在诊断灯光读取回包...');
    try {
      const results = await runWithoutRealtimeLighting(() => client.diagnoseLightingRead(lighting.area));
      setDiagnostics(results);
      const failed = results.filter((item) => !item.ok);
      setStatusNote(failed.length ? `读取诊断完成：${failed.map((item) => item.label).join(' / ')} 没有按时回包。` : '读取诊断完成：三个读取命令都收到了回包。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '读取诊断失败';
      setStatusNote(message);
    } finally {
      setDiagnosticBusy(false);
    }
  }

  async function saveLightingParams() {
    setDeviceBusy(true);
    try {
      setStatusNote('正在保存灯光参数到设备...');
      await withTimeout(client.saveLightingToDevice(), 2500, '保存灯光参数');
      setStatusNote('灯光参数已保存到设备。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '保存到设备失败';
      setStatusNote(message);
    } finally {
      setDeviceBusy(false);
    }
  }

  function saveLocalProfile() {
    const nextProfile: SavedProfile = {
      id: crypto.randomUUID(),
      name: profileName.trim() || 'AE68 灯效配置',
      createdAt: new Date().toISOString(),
      lighting,
    };
    const next = [nextProfile, ...profiles].slice(0, 8);
    setProfiles(next);
    storeProfiles(next);
    setStatusNote(`已保存本地配置：${nextProfile.name}。`);
  }

  function loadLocalProfile(profile: SavedProfile) {
    setLighting(profile.lighting);
    setBuiltInCategory('native');
    setSelectedNativeMode(profile.lighting.mode);
    setStatusNote(`已载入本地配置：${profile.name}。`);
  }

  function deleteLocalProfile(profileId: string) {
    const next = profiles.filter((profile) => profile.id !== profileId);
    setProfiles(next);
    storeProfiles(next);
    setStatusNote('已删除本地配置。');
  }

  function updateLighting<K extends keyof LightingState>(key: K, value: LightingState[K]) {
    setLighting((prev) => ({ ...prev, [key]: value }));
  }

  function selectMusicPalette(palette: LightingState['palette']) {
    const next = { ...latestLightingRef.current, palette };
    latestLightingRef.current = next;
    setLighting(next);
    setStatusNote(`已切换 ${selectedScene.name} 颜色：${{
      single: '单色',
      gradient: '渐变随机色',
      colorful: '彩虹色',
      builtin: '内置彩虹色',
    }[palette]}。`);
  }

  function selectMusicColor(color: string) {
    const next = { ...latestLightingRef.current, color, palette: 'single' as const };
    latestLightingRef.current = next;
    setLighting(next);
    setStatusNote(`已切换 ${selectedScene.name} 主色：${color}。`);
  }

  function stopAudioSession() {
    audioTimerWorkerRef.current?.terminate();
    audioTimerWorkerRef.current = null;
    audioRef.current?.stream?.getTracks().forEach((track) => track.stop());
    if (audioRef.current?.element) {
      audioRef.current.element.pause();
      URL.revokeObjectURL(audioRef.current.element.src);
      audioRef.current.element.src = '';
    }
    audioRef.current?.context.close().catch(() => undefined);
    audioRef.current = null;
    spectrumRef.current = Array(DIRECT_COLS).fill(0);
    pendingDirectFrameRef.current = null;
    setAudio((prev) => ({ ...prev, active: false, level: 0, bass: 0, mid: 0, treble: 0 }));
  }

  function stopFeatureDirectDrive(clearActive = true) {
    if (featureAnimationFrameRef.current) {
      cancelAnimationFrame(featureAnimationFrameRef.current);
      featureAnimationFrameRef.current = null;
    }
    pendingDirectFrameRef.current = null;
    if (clearActive) {
      setActiveBuiltInEffect((prev) => (prev?.category === 'feature' ? null : prev));
    }
  }

  function startFeatureDirectDriveLoop(effect: FeatureBuiltInEffectCard, runtime: FeatureDriveRuntime) {
    stopFeatureDirectDrive(false);
    directDriveAreaRef.current = 'Keyboard';
    featureTickRef.current = 0;
    lastFeatureFrameAtRef.current = 0;
    const tick = () => {
      featureTickRef.current += 1;
      const now = performance.now();
      if (now - lastFeatureFrameAtRef.current >= 50) {
        lastFeatureFrameAtRef.current = now;
        queueDirectFrame(buildFeatureDirectDriveFrame(runtime, featureTickRef.current));
      }
      featureAnimationFrameRef.current = window.requestAnimationFrame(tick);
    };
    tick();
    setActiveBuiltInEffect({
      category: 'feature',
      id: effect.id,
      name: effect.name,
      description: effect.description,
      image: effect.image,
      implemented: true,
      source: 'directDrive',
    });
  }

  function startAudioLoop(session: AudioSession) {
    const data = new Uint8Array(session.analyser.frequencyBinCount);
    spectrumRef.current = Array(DIRECT_COLS).fill(0);
    const tick = () => {
      session.analyser.getByteFrequencyData(data);
      const currentAudio = latestAudioRef.current;
      const currentScene = latestSceneRef.current;
      const currentLighting = latestLightingRef.current;
      const bass = clamp(bandAverage(data, 0, 0.12) * currentAudio.gain, 0, 1);
      const mid = clamp(bandAverage(data, 0.12, 0.45) * currentAudio.gain, 0, 1);
      const treble = clamp(bandAverage(data, 0.45, 1) * currentAudio.gain, 0, 1);
      const level = clamp((bass * 0.48 + mid * 0.32 + treble * 0.2) * currentAudio.gain, 0, 1);
      const nextSpectrum = frequencyColumns(data, session.context.sampleRate, currentAudio.gain);
      spectrumRef.current = nextSpectrum.map((value, index) => {
        const previous = spectrumRef.current[index] ?? 0;
        const response = value > previous ? 0.58 : 0.2;
        return previous + (value - previous) * response;
      });
      setAudio((prev) => ({ ...prev, active: true, level, bass, mid, treble, lastError: null }));
      tickRef.current += 1;
      directDriveAreaRef.current = 'Keyboard';
      queueDirectFrame(buildDirectDriveFrame(
        currentScene,
        currentLighting,
        { level, bass, mid, treble, spectrum: spectrumRef.current },
        tickRef.current,
        lightingCoordinateMapRef.current,
      ));
    };
    const workerSource = `let timer; onmessage = () => { clearInterval(timer); timer = setInterval(() => postMessage('tick'), 50); };`;
    const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    const worker = new Worker(workerUrl);
    URL.revokeObjectURL(workerUrl);
    worker.onmessage = tick;
    audioTimerWorkerRef.current = worker;
    worker.postMessage('start');
    tick();
  }

  async function startMicRhythm() {
    let session: AudioSession | null = null;
    try {
      if (connectionStatus !== 'connected') {
        setStatusNote('未连接设备：可以先预览音频电平，连接后会直驱灯光。');
      }
      stopAudioSession();
      setAudio((prev) => ({ ...prev, source: 'mic', lastError: null }));
      session = await createMicAudioSession(audio.smoothing);
      await clearKeyboardBeforeMusic();
      audioRef.current = session;
      startAudioLoop(session);
      setStatusNote(`已清除原灯效并开启整键盘拾音律动：${selectedScene.name}。`);
    } catch (error) {
      session?.stream?.getTracks().forEach((track) => track.stop());
      session?.context.close().catch(() => undefined);
      const message = error instanceof Error ? error.message : '麦克风初始化失败';
      setAudio((prev) => ({ ...prev, active: false, lastError: message }));
      setStatusNote(message);
    }
  }

  async function startSystemRhythm() {
    let session: AudioSession | null = null;
    try {
      stopAudioSession();
      setAudio((prev) => ({ ...prev, source: 'system', lastError: null }));
      session = await createSystemAudioSession(audio.smoothing);
      await clearKeyboardBeforeMusic();
      audioRef.current = session;
      for (const track of session.stream?.getTracks() ?? []) {
        track.addEventListener('ended', () => {
          if (audioRef.current === session) {
            stopAudioSession();
            setStatusNote('系统音频共享已停止。');
          }
        }, { once: true });
      }
      startAudioLoop(session);
      setStatusNote(`已捕获系统播放音频并开启律动：${selectedScene.name}。`);
    } catch (error) {
      session?.stream?.getTracks().forEach((track) => track.stop());
      session?.context.close().catch(() => undefined);
      const message = error instanceof Error ? error.message : '系统音频捕获失败';
      setAudio((prev) => ({ ...prev, active: false, lastError: message }));
      setStatusNote(message);
    }
  }

  async function startFileRhythm(file: File) {
    let session: AudioSession | null = null;
    try {
      stopAudioSession();
      lastAudioFileRef.current = file;
      setAudio((prev) => ({ ...prev, source: 'file', fileName: file.name, lastError: null }));
      session = await createFileAudioSession(file, audio.smoothing);
      await clearKeyboardBeforeMusic();
      audioRef.current = session;
      startAudioLoop(session);
      setStatusNote(`已清除原灯效，正在整键盘分析：${file.name}`);
    } catch (error) {
      session?.element?.pause();
      if (session?.element?.src) URL.revokeObjectURL(session.element.src);
      session?.context.close().catch(() => undefined);
      const message = error instanceof Error ? error.message : '音频文件初始化失败';
      setAudio((prev) => ({ ...prev, active: false, lastError: message }));
      setStatusNote(message);
    }
  }

  async function togglePlayback() {
    if (audio.active) {
      stopAudioSession();
      setStatusNote('已停止音乐律动。');
      return;
    }
    if (audio.source === 'file') {
      if (lastAudioFileRef.current) {
        await startFileRhythm(lastAudioFileRef.current);
      } else {
        fileInputRef.current?.click();
      }
      return;
    }
    if (audio.source === 'system') {
      await startSystemRhythm();
      return;
    }
    await startMicRhythm();
  }

  function switchScene(step: 1 | -1) {
    const currentIndex = MUSIC_SCENES.findIndex((scene) => scene.id === selectedSceneId);
    const nextIndex = (currentIndex + step + MUSIC_SCENES.length) % MUSIC_SCENES.length;
    setSelectedSceneId(MUSIC_SCENES[nextIndex].id);
    setView('music');
  }

  function renderMainView() {
    switch (view) {
      case 'music':
        return renderMusicView();
      case 'builtin':
        return renderBuiltInView();
      case 'device':
        return renderDeviceView();
      case 'custom':
        return renderCustomView();
      case 'sync':
      case 'game':
      case 'settings':
        return <PlaceholderView title={NAV_ITEMS.find((item) => item.id === view)?.label ?? '功能'} note="这个模块已保留入口，后续可以按 xs Engine 的具体交互继续扩展。" />;
      default:
        return null;
    }
  }

  function renderCustomView() {
    return (
      <section className="custom-stage">
        <button className="pill-action" type="button">编辑</button>
        <div className="create-grid">
          <button className="create-card" type="button">
            <span>⊕</span>
            增加灯效
          </button>
          <button className="create-card" type="button">
            <span>⊙</span>
            AI 灯效
          </button>
        </div>
      </section>
    );
  }

  function renderMusicView() {
    return (
      <section className="music-layout">
        <div className="scene-tabs">
          {MUSIC_SCENES.map((scene) => (
            <button className={scene.id === selectedSceneId ? 'active' : ''} key={scene.id} onClick={() => setSelectedSceneId(scene.id)} type="button">
              {scene.name}
            </button>
          ))}
        </div>
        <div className="music-hero">
          <div className={`scene-art ${selectedScene.id}`}>
            <img src={selectedScene.image} alt={selectedScene.name} />
            <strong>{selectedScene.name}</strong>
          </div>
          <div className="scene-copy">
            <h1>{selectedScene.name}</h1>
            <p>{selectedScene.description}</p>
            <div className="tag-row">
              {selectedScene.tags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
            <div className="source-row">
              <button className={audio.source === 'mic' ? 'source active' : 'source'} onClick={() => setAudio((prev) => ({ ...prev, source: 'mic' }))} type="button">
                麦克风
              </button>
              <button className={audio.source === 'system' ? 'source active' : 'source'} onClick={() => setAudio((prev) => ({ ...prev, source: 'system' }))} type="button">
                系统音频
              </button>
              <button className={audio.source === 'file' ? 'source active' : 'source'} onClick={() => setAudio((prev) => ({ ...prev, source: 'file' }))} type="button">
                本地音频
              </button>
            </div>
            <button className="apply-scene" onClick={() => void togglePlayback()} type="button">
              <span>◉</span>
              {audio.active ? '停止律动' : audio.source === 'file' ? '选择音乐并应用' : audio.source === 'system' ? '共享系统音频并应用' : `应用 ${selectedScene.name}`}
            </button>
          </div>
        </div>
        <div className="color-section">
          <h2>颜色选择</h2>
          <div className="palette-grid">
            <PaletteCard active={lighting.palette === 'single'} label="单色" sample="single" colors={[lighting.color]} onClick={() => selectMusicPalette('single')} />
            <PaletteCard active={lighting.palette === 'gradient'} label="渐变随机色" note="键盘坐标" sample="gradient" colors={['#ffcc00', '#00e676', '#0a84ff']} onClick={() => selectMusicPalette('gradient')} />
            <PaletteCard active={lighting.palette === 'colorful'} label="彩虹色" sample="colorful" colors={selectedScene.palette.slice(0, 3)} onClick={() => selectMusicPalette('colorful')} />
            <PaletteCard active={lighting.palette === 'builtin'} label="内置彩虹色" note="不可调" sample="rainbow" colors={['#ff3b30', '#34c759', '#0a84ff']} onClick={() => selectMusicPalette('builtin')} />
          </div>
          <label className="music-color-picker">
            <span>主色</span>
            <input type="color" value={lighting.color} onChange={(event) => selectMusicColor(event.target.value)} />
            <code>{lighting.color.toUpperCase()}</code>
          </label>
        </div>
        <div className="audio-controls">
          <Slider label="灵敏度" value={Math.round(audio.gain * 100)} min={50} max={250} onChange={(value) => setAudio((prev) => ({ ...prev, gain: value / 100 }))} />
          <Slider label="平滑" value={Math.round(audio.smoothing * 100)} min={10} max={95} onChange={(value) => setAudio((prev) => ({ ...prev, smoothing: value / 100 }))} />
          <Meter label="Bass" value={audio.bass} />
          <Meter label="Mid" value={audio.mid} />
          <Meter label="Treble" value={audio.treble} />
        </div>
      </section>
    );
  }

  function renderBuiltInView() {
    const isNative = builtInCategory === 'native';
    const selectedFeatureStrategy = featureStrategyFor(selectedFeatureEffect);
    const detailTitle = isNative ? selectedNativePreset.name : selectedFeatureEffect?.name ?? '特色灯效';
    const detailDescription = isNative ? selectedNativePreset.description : selectedFeatureEffect?.description ?? '等待从 xs Engine 资源实现的特色灯效。';
    const detailLabels = isNative ? ['SDK', '自带灯效', '可写入键盘'] : [...(selectedFeatureEffect?.labels ?? ['特色灯效']), featureModeLabel(selectedFeatureEffect)];

    return (
      <section className="builtin-layout">
        <div className="effect-catalog">
          <div className="builtin-tabs">
            <button className={isNative ? 'active' : ''} onClick={() => setBuiltInCategory('native')} type="button">自带灯效</button>
            <button className={!isNative ? 'active' : ''} onClick={() => setBuiltInCategory('feature')} type="button">特色灯效</button>
          </div>
          <div className="effect-grid">
            {isNative ? nativeEffectCards.map((effect) => (
              <article
                className={[
                  'effect-card',
                  effect.mode === selectedNativeMode ? 'active' : '',
                  activeBuiltInEffect?.category === 'native' && activeBuiltInEffect.id === String(effect.mode) ? 'running' : '',
                ].filter(Boolean).join(' ')}
                key={effect.id}
                onClick={() => selectNativeBuiltInEffect(effect)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectNativeBuiltInEffect(effect);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <button
                  aria-label={`${activeBuiltInEffect?.category === 'native' && activeBuiltInEffect.id === String(effect.mode) ? '停用' : '开启'}${effect.name}`}
                  className={`effect-art native-preview ${effect.tone}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    void toggleNativeBuiltInEffect(effect);
                  }}
                  type="button"
                >
                  <span>{activeBuiltInEffect?.category === 'native' && activeBuiltInEffect.id === String(effect.mode) ? '停用' : '▶'}</span>
                </button>
                <strong>{effect.name}</strong>
                <p>{effect.description}</p>
              </article>
            )) : featureEffectCards.map((effect) => (
              <article
                className={[
                  'effect-card',
                  featureStrategyFor(effect) ? 'implemented' : 'pending',
                  effect.id === selectedFeatureId ? 'active' : '',
                  activeBuiltInEffect?.category === 'feature' && activeBuiltInEffect.id === effect.id ? 'running' : '',
                ].filter(Boolean).join(' ')}
                key={effect.id}
                onClick={() => selectFeatureBuiltInEffect(effect)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectFeatureBuiltInEffect(effect);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <button
                  aria-label={`${activeBuiltInEffect?.category === 'feature' && activeBuiltInEffect.id === effect.id ? '停用' : '开启'}${effect.name}`}
                  className={`effect-art ${effect.tone}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleFeatureBuiltInEffect(effect);
                  }}
                  type="button"
                >
                  <img src={effect.image} alt={effect.name} />
                  <span>{activeBuiltInEffect?.category === 'feature' && activeBuiltInEffect.id === effect.id ? '停用' : featureStrategyFor(effect) ? '▶' : '待实现'}</span>
                </button>
                <strong>{effect.name}</strong>
                <p>{effect.description}</p>
              </article>
            ))}
          </div>
        </div>
        <aside className="effect-detail">
          {isNative ? (
            <div className={`effect-detail-cover native-preview ${nativeEffectCards.find((effect) => effect.mode === selectedNativeMode)?.tone ?? 'lemon'}`}>
              <span>SDK</span>
            </div>
          ) : selectedFeatureEffect ? (
            <img className="effect-detail-cover" src={selectedFeatureEffect.image} alt={selectedFeatureEffect.name} />
          ) : null}
          <h1>{detailTitle}</h1>
          <p>{detailDescription}</p>
          <div className="tag-row compact">
            {detailLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <p className="compat-note">
            {isNative
              ? '自带灯效来自 AE68 SDK，会通过 setLightingBase / setLightingPalette 写入键盘。'
              : selectedFeatureStrategy
                ? `特色灯效来自 xs Engine 资源 ${selectedFeatureEffect?.id ?? 'ani-*'}。点击图片会直接运行参考 ${selectedFeatureEffect ? XS_ENGINE_SCRIPT_BY_EFFECT[selectedFeatureEffect.id] ?? '对应效果' : '对应效果'} 转写的 TypeScript/WebHID 灯效。`
                : `特色灯效来自 xs Engine 资源 ${selectedFeatureEffect?.id ?? 'ani-*'}，该 ani-* 暂未实现专属逻辑，不会写入键盘。`}
          </p>
          {isNative ? (
            <>
              <div className="field">
                <label htmlFor="builtin-area">灯光区域</label>
                <select id="builtin-area" value={lighting.area} onChange={(event) => updateLighting('area', event.target.value as LightingState['area'])}>
                  {LIGHT_AREAS.map((area) => (
                    <option key={area.value} value={area.value}>{area.label}</option>
                  ))}
                </select>
              </div>
              <Slider label="亮度" value={lighting.luminance} onChange={(value) => updateLighting('luminance', value)} />
              <Slider label="速度" value={lighting.speed} onChange={(value) => updateLighting('speed', value)} />
              <div className="field">
                <label htmlFor="builtin-direction">方向</label>
                <select id="builtin-direction" value={lighting.direction} onChange={(event) => updateLighting('direction', event.target.value as LightingState['direction'])}>
                  <option value="Forward">Forward</option>
                  <option value="Backward">Backward</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="builtin-color">主色</label>
                <input id="builtin-color" type="color" value={lighting.color} onChange={(event) => updateLighting('color', event.target.value)} />
              </div>
              <div className="row">
                <button className="primary" onClick={() => void applyNativeBuiltInEffect()} type="button">应用自带灯效</button>
                <button className="ghost" onClick={() => void saveLightingParams()} type="button">保存到设备</button>
              </div>
            </>
          ) : (
            <div className="feature-pending">
              <strong>{selectedFeatureStrategy ? 'xsEngine 脚本转写' : '特色灯效待实现'}</strong>
              <p>{selectedFeatureStrategy ? `已从 neizhi.yhf 中提取并反汇编 ${selectedFeatureEffect ? XS_ENGINE_SCRIPT_BY_EFFECT[selectedFeatureEffect.id] ?? '对应 .ef' : '对应 .ef'}，在浏览器中以 WebHID 直驱运行。` : '该效果只展示 xs Engine 资源，暂不写键盘，也不会启动音乐律动。'}</p>
              <button className="primary" onClick={() => {
                if (!selectedFeatureEffect) {
                  return;
                }
                void startFeatureBuiltInEffect(selectedFeatureEffect);
              }} type="button">
                {activeBuiltInEffect?.category === 'feature' && activeBuiltInEffect.id === selectedFeatureEffect?.id ? '重新启动 Web 版' : '启动 Web 版'}
              </button>
            </div>
          )}
        </aside>
      </section>
    );
  }

  function renderDeviceView() {
    return (
      <section className="device-layout">
        <article className="panel-light">
          <div className="panel-head">
            <h2>设备连接</h2>
            <span className={`status-dot ${connectionStatus}`}>{statusLabel(connectionStatus)}</span>
          </div>
          <p className="panel-note">{statusNote}</p>
          <div className="field">
            <label htmlFor="device">可用设备</label>
            <select id="device" value={selectedDeviceId} onChange={(event) => setSelectedDeviceId(event.target.value)}>
              <option value="">选择一个 HID 设备</option>
              {devices.map((device) => (
                <option key={device.id} value={device.id}>{device.productName} · {device.id}</option>
              ))}
            </select>
          </div>
          <div className="row">
            <button className="primary" onClick={() => void requestDevices()} disabled={deviceBusy} type="button">授权设备</button>
            <button className="ghost" onClick={() => void connectSelected()} disabled={deviceBusy || !selectedDeviceId} type="button">重新连接</button>
            <button className="ghost" onClick={() => void disconnect()} disabled={deviceBusy} type="button">断开</button>
          </div>
          <div className="info-stack">
            <InfoRow label="设备信息" value={deviceInfo ? JSON.stringify(deviceInfo) : '尚未读取'} />
            <InfoRow label="键盘模式" value={keyboardMode ? JSON.stringify(keyboardMode) : '尚未读取'} />
          </div>
        </article>
        <article className="panel-light">
          <div className="panel-head">
            <h2>读取与配置</h2>
          </div>
          <div className="row wrap">
            <button className="ghost" onClick={() => void readCurrentLighting()} disabled={deviceBusy} type="button">读取当前</button>
            <button className="ghost" onClick={() => void runReadDiagnostics()} disabled={diagnosticBusy} type="button">读取诊断</button>
            <button className="ghost" onClick={() => void applyCaps()} type="button">同步 Caps 色</button>
          </div>
          <div className="profile-box">
            <div className="field">
              <label htmlFor="profile">本地配置</label>
              <input id="profile" type="text" value={profileName} onChange={(event) => setProfileName(event.target.value)} />
            </div>
            <button className="ghost full" onClick={saveLocalProfile} type="button">保存当前配置</button>
            <div className="profile-list">
              {profiles.length ? profiles.map((profile) => (
                <div className="profile-item" key={profile.id}>
                  <button className="profile-main" onClick={() => loadLocalProfile(profile)} type="button">
                    <span>{profile.name}</span>
                    <small>{pickPreset(profile.lighting.mode).name}</small>
                  </button>
                  <button className="icon-button" onClick={() => deleteLocalProfile(profile.id)} type="button" aria-label={`删除 ${profile.name}`}>×</button>
                </div>
              )) : <p className="help">还没有本地配置。</p>}
            </div>
          </div>
        </article>
        <article className="panel-light wide">
          <h2>读取诊断</h2>
          <div className="diagnostic-list">
            {diagnostics.length ? diagnostics.map((item) => (
              <div className={`diagnostic-item ${item.ok ? 'ok' : 'fail'}`} key={item.label}>
                <div>
                  <strong>{item.label}</strong>
                  <span>{item.elapsedMs} ms</span>
                </div>
                <code>cmd [{item.command.join(', ')}]{item.response ? ` -> [${item.response.join(', ')}]` : ` -> ${item.error ?? 'no response'}`}</code>
              </div>
            )) : <p className="help">还没有诊断结果。</p>}
          </div>
        </article>
      </section>
    );
  }

  const playerTitle = activeBuiltInEffect
    ? activeBuiltInEffect.name
    : audio.source === 'file'
      ? audio.fileName || '--'
      : audio.source === 'system' && audio.active
        ? `系统音频 · ${selectedScene.name}`
      : audio.active
        ? selectedScene.name
        : '--';
  const playerSubtitle = activeBuiltInEffect
    ? activeBuiltInEffect.category === 'native'
      ? '自带灯效运行中'
      : `特色灯效 · ${activeBuiltInEffect.source === 'directDrive' ? 'WebHID 运行中' : '待实现'}`
    : audio.lastError ?? (audio.active ? `${Math.round(audio.level * 100)}% 音频能量` : '--');
  const playerCoverStyle = activeBuiltInEffect?.image ? { backgroundImage: `url(${activeBuiltInEffect.image})` } : undefined;
  const isPlayerRunning = Boolean(activeBuiltInEffect) || audio.active;

  function togglePlayerPrimary() {
    if (activeBuiltInEffect) {
      stopActiveBuiltInEffect();
      return;
    }
    void togglePlayback();
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-mark">
          <div className="planet-logo">∿</div>
          <strong>EchoRGB</strong>
        </div>
        <nav className="nav-list">
          {NAV_ITEMS.map((item) => (
            <button className={view === item.id ? 'active' : ''} key={item.id} onClick={() => setView(item.id)} type="button">
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
      </aside>
      <section className="workbench">
        <header className="topbar">
          <div className="status-summary">
            <span className={`status-dot ${connectionStatus}`}>{statusLabel(connectionStatus)}</span>
            <span>USB {formatHexId(AE68_CONFIG.vendorId)} / {formatHexId(AE68_CONFIG.productId)}</span>
            <span className="status-message">{statusNote}</span>
          </div>
          <div className="user-strip">
            <span className="gift">12</span>
            <span className="avatar">Echo</span>
            <strong>echo_014179</strong>
            <button type="button">♕</button>
            <i />
            <button type="button">−</button>
            <button type="button">□</button>
            <button type="button">×</button>
          </div>
        </header>
        <div className="content-scroll">{renderMainView()}</div>
      </section>
      <input
        ref={fileInputRef}
        className="hidden-input"
        type="file"
        accept="audio/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void startFileRhythm(file);
          }
          event.target.value = '';
        }}
      />
      <footer className="player">
        <div className={activeBuiltInEffect?.image ? 'cover image-cover' : 'cover'} style={playerCoverStyle}>
          {activeBuiltInEffect?.image ? null : activeBuiltInEffect ? '▶' : audio.active ? '♫' : '☯'}
        </div>
        <div className="track-text">
          <strong>{playerTitle}</strong>
          <span>{playerSubtitle}</span>
        </div>
        <div className="player-controls">
          <button onClick={() => switchScene(-1)} type="button">◀</button>
          <button className="play" onClick={togglePlayerPrimary} type="button">{isPlayerRunning ? 'Ⅱ' : '▶'}</button>
          <button onClick={() => switchScene(1)} type="button">▶</button>
        </div>
        <div className="player-tools">
          <button onClick={togglePlayerPrimary} type="button">↻</button>
          <button type="button" onClick={() => {
            setAudio((prev) => ({ ...prev, source: 'file' }));
            fileInputRef.current?.click();
          }}>☷</button>
          <button type="button" onClick={() => setAudio((prev) => ({
            ...prev,
            source: prev.source === 'mic' ? 'system' : prev.source === 'system' ? 'file' : 'mic',
          }))}>{audio.source === 'mic' ? 'Mic' : audio.source === 'system' ? 'System' : 'File'}</button>
        </div>
      </footer>
    </main>
  );
}

function PaletteCard({ active, label, note, sample, colors, onClick }: { active: boolean; label: string; note?: string; sample: string; colors: string[]; onClick: () => void }) {
  return (
    <button aria-pressed={active} className={active ? 'palette-card active' : 'palette-card'} onClick={onClick} type="button">
      <div className={`palette-sample ${sample}`} />
      <strong>{label} {note ? <span>({note})</span> : null}</strong>
      <div className="swatches">
        {colors.map((color) => (
          <i key={color} style={{ background: color }} />
        ))}
      </div>
    </button>
  );
}

function PlaceholderView({ title, note }: { title: string; note: string }) {
  return (
    <section className="placeholder-view">
      <h1>{title}</h1>
      <p>{note}</p>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="info-row">
      <span>{label}</span>
      <code>{value}</code>
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className="meter">
      <span>{label}</span>
      <div>
        <i style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="slider">
      <span>
        {label}
        <strong>{value}</strong>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}
