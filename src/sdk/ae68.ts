export const AE68_CONFIG = {
  vendorId: 0x1ca6,
  productId: 0x3006,
  usagePage: 0xffb0,
  usage: 0x01,
} as const;

export const LIGHT_DYNAMIC_MODE = {
  Ripple: 0x01,
  EbbAndFlow: 0x02,
  RippleGently: 0x03,
  RotatingStorm: 0x04,
  LuckyRainbow: 0x05,
  ShiningRainbow: 0x06,
  Shining: 0x07,
  MovingWindow: 0x08,
  WaveTransformation: 0x09,
  Jump: 0x10,
  Shift: 0x0a,
  SineCurve: 0x0b,
  CloudFlow: 0x0c,
  Blooming: 0x0d,
  Rainbow: 0x0e,
  Rainfall: 0x0f,
} as const;

export const LIGHT_AREA = {
  Keyboard: 'Keyboard',
  Decorate1: 'Decorate1',
  Decorate2: 'Decorate2',
  Decorate3: 'Decorate3',
  Decorate4: 'Decorate4',
  Decorate5: 'Decorate5',
} as const;

export const LIGHT_CONFIG = {
  Base: 'Base',
  Palette: 'Palette',
  ColorCorrection: 'ColorCorrection',
} as const;

export const LIGHT_DIR = {
  Forward: 'Forward',
  Backward: 'Backward',
} as const;

export type DeviceSummary = {
  id: string;
  productName: string;
  vendorId?: number;
  productId?: number;
  usagePage?: number;
  usage?: number;
};

export type LightingPreset = {
  id: number;
  name: string;
  description: string;
};

export const LIGHTING_PRESETS: LightingPreset[] = [
  { id: LIGHT_DYNAMIC_MODE.Ripple, name: '波纹荡漾', description: '柔和扩散的动态灯效' },
  { id: LIGHT_DYNAMIC_MODE.EbbAndFlow, name: '潮起潮落', description: '慢速呼吸感的节奏变化' },
  { id: LIGHT_DYNAMIC_MODE.RippleGently, name: '涟漪轻漾', description: '轻盈的水波扩散' },
  { id: LIGHT_DYNAMIC_MODE.RotatingStorm, name: '旋转风暴', description: '较强烈的旋转动态' },
  { id: LIGHT_DYNAMIC_MODE.LuckyRainbow, name: '幸运彩虹', description: '多彩渐变的活泼效果' },
  { id: LIGHT_DYNAMIC_MODE.ShiningRainbow, name: '闪耀彩虹', description: '更明亮的彩虹闪烁' },
  { id: LIGHT_DYNAMIC_MODE.Shining, name: '熠熠生辉', description: '高亮闪烁的单色动态' },
  { id: LIGHT_DYNAMIC_MODE.MovingWindow, name: '移动窗格', description: '平稳移动的条带感' },
  { id: LIGHT_DYNAMIC_MODE.WaveTransformation, name: '波形变换', description: '有起伏的流动灯效' },
  { id: LIGHT_DYNAMIC_MODE.Jump, name: '跃动不息', description: '偏快的跳变节奏' },
  { id: LIGHT_DYNAMIC_MODE.Shift, name: '移形换影', description: '方向明确的移动感' },
  { id: LIGHT_DYNAMIC_MODE.SineCurve, name: '正弦曲线', description: '非常适合音乐律动的平滑变化' },
  { id: LIGHT_DYNAMIC_MODE.CloudFlow, name: '行云流水', description: '柔滑连续的流动变化' },
  { id: LIGHT_DYNAMIC_MODE.Blooming, name: '百花争艳', description: '更强的色彩扩散' },
  { id: LIGHT_DYNAMIC_MODE.Rainbow, name: '斑斓镶嵌', description: '稳定的彩虹循环' },
  { id: LIGHT_DYNAMIC_MODE.Rainfall, name: '雨落如注', description: '偏快的下落效果' },
];

export const LIGHT_AREAS = [
  { value: LIGHT_AREA.Keyboard, label: '主键盘区' },
  { value: LIGHT_AREA.Decorate1, label: '装饰灯 1' },
  { value: LIGHT_AREA.Decorate2, label: '装饰灯 2' },
  { value: LIGHT_AREA.Decorate3, label: '装饰灯 3' },
  { value: LIGHT_AREA.Decorate4, label: '装饰灯 4' },
  { value: LIGHT_AREA.Decorate5, label: '装饰灯 5' },
];

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function toHex(value: number) {
  return value.toString(16).padStart(2, '0');
}

export function rgbToHex(rgb: { r: number; g: number; b: number }) {
  return `#${toHex(clamp(Math.round(rgb.r), 0, 255))}${toHex(clamp(Math.round(rgb.g), 0, 255))}${toHex(clamp(Math.round(rgb.b), 0, 255))}`;
}

export function hexToRgb(hex: string) {
  const normalized = hex.replace('#', '').trim();
  if (normalized.length !== 6) {
    return { r: 255, g: 76, b: 76 };
  }
  const value = Number.parseInt(normalized, 16);
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  };
}

type KeyboardSdk = {
  getDevices: () => Promise<Array<DeviceSummary>>;
  init: (id: string) => Promise<unknown>;
  closeDevice: () => Promise<void>;
  on: (eventName: string, handler: (payload: unknown) => void) => void;
  off: (eventName: string) => void;
  getDevicesInfo: () => Promise<unknown>;
  getKeyboardMode: () => Promise<unknown>;
  getLightingArea: () => Promise<unknown>;
  getDoubleLighting: () => Promise<unknown>;
  getSpecialLighting: () => Promise<unknown>;
  getKeyLayoutStyle: (params: { row: number }) => Promise<{
    keyLayoutStyle: Array<{ row: number; col: number; ratio: number; type: string }>;
  }>;
  getLightingBase: (params: LightingWriteParams, lamp?: 'SingleLighting' | 'DoubleLighting') => Promise<unknown>;
  getLightingPalette: (params: LightingWriteParams) => Promise<unknown>;
  setLightingBase: (params: LightingWriteParams, lamp?: 'SingleLighting' | 'DoubleLighting') => Promise<unknown>;
  setLightingPalette: (params: LightingWriteParams) => Promise<unknown>;
  setLightingColorCorrection: (params: LightingWriteParams) => Promise<unknown>;
  setLightingCaps: (params: { R: number; G: number; B: number }) => Promise<unknown>;
  setLightingDirectDrive: (
    params: LightingDirectDriveParams,
    layout?: { rows: number; cols: number },
  ) => Promise<{ rows: number; cols: number }>;
  GFSParamSave: (type: 'All' | 'Calibration' | 'Performance' | 'Lighting' | 'Layout' | 'HigherKey' | 'Macro' | 'Axis') => Promise<unknown>;
  sendCustomProtocol: <T>(data: Uint8Array, parseResult?: (res: Uint8Array) => T, timeout?: number) => Promise<T>;
};

type HidDeviceLike = {
  id?: string;
  productName?: string;
  vendorId?: number;
  productId?: number;
  collections?: Array<{ usagePage?: number; usage?: number }>;
};

export type LightingWriteParams = {
  area: 'Keyboard' | 'Decorate1' | 'Decorate2' | 'Decorate3' | 'Decorate4' | 'Decorate5';
  config: 'Base' | 'Palette' | 'ColorCorrection';
  lamp?: 'SingleLighting' | 'DoubleLighting';
  data?: {
    open?: 'Close' | 'OpenDown' | 'OpenUp' | 'Open';
    mode?: number;
    luminance?: number;
    speed?: number;
    direction?: 'Forward' | 'Backward';
    selectStaticColor?: number;
    staticColors?: Array<{ R: number; G: number; B: number; H: number }>;
    R?: number;
    G?: number;
    B?: number;
  };
};

export type DirectDrivePixel = {
  R: number;
  G: number;
  B: number;
  isCustom?: boolean;
};

export type KeyLayoutStyleItem = {
  matrixRow: number;
  matrixCol: number;
  row: number;
  col: number;
  ratio: number;
  type: string;
};

export type LightingDirectDriveParams = {
  area: LightingWriteParams['area'];
  data: DirectDrivePixel[][];
};

export type LightingReadDiagnostic = {
  label: string;
  command: number[];
  elapsedMs: number;
  ok: boolean;
  response?: number[];
  error?: string;
};

export class Ae68StudioClient {
  private sdk: KeyboardSdk | null = null;
  private usbChangeHandler: ((payload: unknown) => void) | null = null;

  async ensureSdk() {
    if (this.sdk) {
      return this.sdk;
    }
    const mod = await import('@sparklinkplayjoy/sdk-keyboard-v2');
    const Ctor = (mod.default ?? mod.XDKeyboardV2) as new (config: {
      configs: Array<{ vendorId: number; productId: number; usagePage: number; usage: number }>;
      usagePage: number[];
      usage: number;
    }) => KeyboardSdk;
    this.sdk = new Ctor({
      configs: [AE68_CONFIG],
      usagePage: [AE68_CONFIG.usagePage],
      usage: AE68_CONFIG.usage,
    });
    return this.sdk;
  }

  async getDevices() {
    const sdk = await this.ensureSdk();
    return sdk.getDevices();
  }

  async getAuthorizedDevices(): Promise<Array<DeviceSummary>> {
    if (!('hid' in navigator)) {
      throw new Error('当前浏览器不支持 WebHID，请使用 Chrome 或 Edge。');
    }
    const hid = navigator.hid as unknown as { getDevices: () => Promise<HidDeviceLike[]> };
    const devices = await hid.getDevices();
    return devices
      .filter((device) =>
        device.collections?.some(
          (collection) => collection.usagePage === AE68_CONFIG.usagePage && collection.usage === AE68_CONFIG.usage,
        ),
      )
      .map((device) => ({
        id: device.id ?? '',
        productName: device.productName ?? 'AE68 Pro',
        vendorId: device.vendorId,
        productId: device.productId,
        usagePage: device.collections?.[0]?.usagePage,
        usage: device.collections?.[0]?.usage,
      }))
      .filter((device) => device.id);
  }

  async connect(deviceId: string) {
    const sdk = await this.ensureSdk();
    const device = await sdk.init(deviceId);
    if (this.usbChangeHandler) {
      sdk.off('usbChange');
    }
    this.usbChangeHandler = null;
    return device;
  }

  async disconnect() {
    if (!this.sdk) {
      return;
    }
    await this.sdk.closeDevice();
  }

  onUsbChange(handler: (payload: unknown) => void) {
    void this.ensureSdk().then((sdk) => {
      if (this.usbChangeHandler) {
        sdk.off('usbChange');
      }
      this.usbChangeHandler = handler;
      sdk.on('usbChange', handler);
    });
  }

  async getDeviceInfo() {
    const sdk = await this.ensureSdk();
    return Promise.allSettled([sdk.getDevicesInfo(), sdk.getKeyboardMode(), sdk.getLightingArea(), sdk.getDoubleLighting(), sdk.getSpecialLighting()]).then(([info, mode, lightingArea, doubleLighting, specialLighting]) => ({
      info: info.status === 'fulfilled' ? info.value : null,
      mode: mode.status === 'fulfilled' ? mode.value : null,
      lightingArea: lightingArea.status === 'fulfilled' ? lightingArea.value : null,
      doubleLighting: doubleLighting.status === 'fulfilled' ? doubleLighting.value : null,
      specialLighting: specialLighting.status === 'fulfilled' ? specialLighting.value : null,
    }));
  }

  async getKeyLayoutStyles(rows = 6) {
    const sdk = await this.ensureSdk();
    const styles: KeyLayoutStyleItem[] = [];
    for (let row = 0; row < rows; row += 1) {
      const result = await sdk.getKeyLayoutStyle({ row });
      styles.push(...(result.keyLayoutStyle ?? []).map((style, matrixCol) => ({ ...style, matrixRow: row, matrixCol })));
    }
    return styles;
  }

  async readLighting(area: LightingWriteParams['area'], lamp: LightingWriteParams['lamp'] = 'SingleLighting') {
    const sdk = await this.ensureSdk();
    return sdk.getLightingBase({ area, config: 'Base' as const }, lamp);
  }

  async readLightingPalette(area: LightingWriteParams['area']) {
    const sdk = await this.ensureSdk();
    return sdk.getLightingPalette({ area, config: 'Palette' as const });
  }

  async diagnoseLightingRead(area: LightingWriteParams['area']) {
    const areaIndex = LIGHT_AREAS.findIndex((item) => item.value === area);
    const commands = [
      { label: 'Base', bytes: [0x05, 0x01, Math.max(areaIndex, 0), 0x00] },
      { label: 'Palette', bytes: [0x05, 0x01, Math.max(areaIndex, 0), 0x01] },
      { label: 'ColorCorrection', bytes: [0x05, 0x01, Math.max(areaIndex, 0), 0x02] },
    ];
    const sdk = await this.ensureSdk();
    const results: LightingReadDiagnostic[] = [];
    for (const command of commands) {
      const report = new Uint8Array(64).fill(0);
      command.bytes.forEach((byte, index) => {
        report[index] = byte;
      });
      const startedAt = performance.now();
      try {
        const response = await sdk.sendCustomProtocol(report, (res) => Array.from(res.slice(0, 16)), 450);
        results.push({
          label: command.label,
          command: command.bytes,
          elapsedMs: Math.round(performance.now() - startedAt),
          ok: true,
          response,
        });
      } catch (error) {
        results.push({
          label: command.label,
          command: command.bytes,
          elapsedMs: Math.round(performance.now() - startedAt),
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return results;
  }

  async setLighting(params: LightingWriteParams) {
    const sdk = await this.ensureSdk();
    const lamp = params.lamp ?? 'SingleLighting';
    if (params.config === 'Base') {
      return sdk.setLightingBase(params, lamp);
    }
    if (params.config === 'Palette') {
      return sdk.setLightingPalette(params);
    }
    if (params.config === 'ColorCorrection') {
      return sdk.setLightingColorCorrection(params);
    }
    return null;
  }

  async setCapsColor(rgb: { r: number; g: number; b: number }) {
    const sdk = await this.ensureSdk();
    return sdk.setLightingCaps({
      R: clamp(Math.round(rgb.r), 0, 255),
      G: clamp(Math.round(rgb.g), 0, 255),
      B: clamp(Math.round(rgb.b), 0, 255),
    });
  }

  async setLightingDirectDrive(
    area: LightingWriteParams['area'],
    matrix: DirectDrivePixel[][],
    layout = { rows: 6, cols: 21 },
  ) {
    const sdk = await this.ensureSdk();
    return sdk.setLightingDirectDrive({ area, data: matrix }, layout);
  }

  async saveLightingToDevice() {
    const sdk = await this.ensureSdk();
    return sdk.GFSParamSave('Lighting');
  }
}
