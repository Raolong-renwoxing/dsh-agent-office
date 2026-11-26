/**
 * 32-Bit HD Cozy Pixel Guild Palette ("深夜霓虹爆肝工坊" Dark & "清晨阳光木屋公会" Light).
 * Hue-shifted 4-tone material ramps inspired by Eastward, Stardew Valley, and Sea of Stars.
 */

export interface PixelGuildPalette {
  readonly theme: 'dark' | 'light';
  readonly voidBg: string;
  readonly outline: string;
  readonly outlineSoft: string;
  readonly floorA: string;
  readonly floorB: string;
  readonly floorC: string;
  readonly floorGrain: string;
  readonly floorGroove: string;
  readonly wallTop: string;
  readonly wallFace: string;
  readonly wallShade: string;
  readonly wallTrim: string;
  readonly wallBeam: string;
  readonly baseboard: string;
  readonly rugBorder: string;
  readonly rugMain: string;
  readonly rugPattern: string;
  readonly rugCenter: string;
  readonly woodDeep: string;
  readonly woodDark: string;
  readonly woodMid: string;
  readonly woodLight: string;
  readonly woodHighlight: string;
  readonly stoneDark: string;
  readonly stoneMid: string;
  readonly stoneLight: string;
  readonly metalDark: string;
  readonly metalMid: string;
  readonly metalLight: string;
  readonly metalSpec: string;
  readonly windowSkyTop: string;
  readonly windowSkyBot: string;
  readonly windowGlow: string;
  readonly shadowRgba: string;
  readonly aoRgba: string;
  readonly lampGlowRgba: string;
  readonly fireGlowRgba: string;
  readonly portalGlowRgba: string;
  readonly bubbleBg: string;
  readonly bubbleBorder: string;
  readonly bubbleText: string;
  readonly signBg: string;
  readonly signBorder: string;
  readonly signText: string;
  // Vivid accents
  readonly cyan: string;
  readonly green: string;
  readonly gold: string;
  readonly orange: string;
  readonly red: string;
  readonly purple: string;
  readonly pink: string;
  readonly white: string;
}

export interface RoleCostumeColors {
  readonly outfitDeep: string;
  readonly outfitMain: string;
  readonly outfitLight: string;
  readonly pants: string;
  readonly shoes: string;
  readonly hatDark: string;
  readonly hatMain: string;
  readonly hatTrim: string;
  readonly hairDark: string;
  readonly hairMain: string;
  readonly hairLight: string;
  readonly eyeColor: string;
  readonly skin: string;
  readonly skinShadow: string;
}

export const ROLE_COSTUMES: readonly RoleCostumeColors[] = [
  // 0: 主工程师 Tech Lead (Patagonia Navy Tech Vest over Hoodie + Gold Studio Headphones)
  {
    outfitDeep: '#0f294a',
    outfitMain: '#1d4ed8',
    outfitLight: '#60a5fa',
    pants: '#1f2937',
    shoes: '#f8fafc',
    hatDark: '#1e293b',
    hatMain: '#f59e0b',
    hatTrim: '#fef08a',
    hairDark: '#231715',
    hairMain: '#3e2923',
    hairLight: '#6b473e',
    eyeColor: '#0284c7',
    skin: '#ffd6b8',
    skinShadow: '#e0a27c',
  },
  // 1: 系统架构师 Architect (Minimalist Violet Crewneck + Silver Rim AR Glasses)
  {
    outfitDeep: '#3b1578',
    outfitMain: '#6d28d9',
    outfitLight: '#a78bfa',
    pants: '#1e293b',
    shoes: '#e2e8f0',
    hatDark: '#64748b',
    hatMain: '#cbd5e1',
    hatTrim: '#38bdf8',
    hairDark: '#1e1b4b',
    hairMain: '#312e81',
    hairLight: '#6366f1',
    eyeColor: '#7c3aed',
    skin: '#ffe0c8',
    skinShadow: '#dfab8a',
  },
  // 2: 安全研究员 Security Engineer (Forest Tech Fleece + Charcoal Baseball Cap)
  {
    outfitDeep: '#064e3b',
    outfitMain: '#059669',
    outfitLight: '#34d399',
    pants: '#1f2937',
    shoes: '#334155',
    hatDark: '#1e293b',
    hatMain: '#334155',
    hatTrim: '#34d399',
    hairDark: '#3b2316',
    hairMain: '#633c26',
    hairLight: '#8c5739',
    eyeColor: '#059669',
    skin: '#ffd4b5',
    skinShadow: '#dd9d76',
  },
  // 3: 基础设施/CI 工程师 Infra Engineer (Silicon Valley Terracotta Hoodie + White Athletic Headband / AirPods)
  {
    outfitDeep: '#9a3412',
    outfitMain: '#ea580c',
    outfitLight: '#fb923c',
    pants: '#1e293b',
    shoes: '#f8fafc',
    hatDark: '#cbd5e1',
    hatMain: '#f8fafc',
    hatTrim: '#38bdf8',
    hairDark: '#171717',
    hairMain: '#2e2e36',
    hairLight: '#52525b',
    eyeColor: '#b45309',
    skin: '#f6c29d',
    skinShadow: '#d4946a',
  },
  // 4: 研究/文档工程师 AI Researcher (Coral Cardigan + Sleek Round Glasses)
  {
    outfitDeep: '#881337',
    outfitMain: '#e11d48',
    outfitLight: '#fb7185',
    pants: '#1e293b',
    shoes: '#f1f5f9',
    hatDark: '#475569',
    hatMain: '#94a3b8',
    hatTrim: '#fde047',
    hairDark: '#171a3b',
    hairMain: '#2b326b',
    hairLight: '#4f58a8',
    eyeColor: '#e11d48',
    skin: '#ffe2cc',
    skinShadow: '#dfb090',
  },
];

const DARK_GUILD: PixelGuildPalette = {
  theme: 'dark',
  voidBg: '#090c14',
  outline: '#0e111b',
  outlineSoft: '#1f2638',
  floorA: '#2a2838',
  floorB: '#252332',
  floorC: '#302d3f',
  floorGrain: '#201e2b',
  floorGroove: '#171520',
  wallTop: '#141926',
  wallFace: '#23293b',
  wallShade: '#1b2030',
  wallTrim: '#3d4761',
  wallBeam: '#2c3448',
  baseboard: '#333b4f',
  rugBorder: '#38bdf8',
  rugMain: '#1e354d',
  rugPattern: '#274663',
  rugCenter: '#17293c',
  woodDeep: '#241b18',
  woodDark: '#3f2e27',
  woodMid: '#63493c',
  woodLight: '#8c6b56',
  woodHighlight: '#b58d72',
  stoneDark: '#1f2633',
  stoneMid: '#374151',
  stoneLight: '#64748b',
  metalDark: '#1e293b',
  metalMid: '#475569',
  metalLight: '#94a3b8',
  metalSpec: '#e2e8f0',
  windowSkyTop: '#070e22',
  windowSkyBot: '#172a4f',
  windowGlow: 'rgba(130, 190, 255, 0.12)',
  shadowRgba: 'rgba(6, 8, 16, 0.48)',
  aoRgba: 'rgba(8, 10, 20, 0.34)',
  lampGlowRgba: 'rgba(255, 208, 118, 0.18)',
  fireGlowRgba: 'rgba(56, 189, 248, 0.22)',
  portalGlowRgba: 'rgba(167, 139, 250, 0.22)',
  bubbleBg: '#161b2a',
  bubbleBorder: '#38bdf8',
  bubbleText: '#f8fafc',
  signBg: '#151b2b',
  signBorder: '#3b4a6b',
  signText: '#f8fafc',
  cyan: '#38d9f5',
  green: '#3ee07f',
  gold: '#ffd147',
  orange: '#ff9333',
  red: '#ff4d6d',
  purple: '#b57cff',
  pink: '#ff7eb6',
  white: '#fffdf7',
};

const LIGHT_GUILD: PixelGuildPalette = {
  theme: 'light',
  voidBg: '#dad5cc',
  outline: '#1e222b',
  outlineSoft: '#3d4454',
  floorA: '#dfd0ba',
  floorB: '#d6c6ae',
  floorC: '#e6d8c3',
  floorGrain: '#c9b79d',
  floorGroove: '#b5a288',
  wallTop: '#2c3340',
  wallFace: '#f5f2eb',
  wallShade: '#e8e3d9',
  wallTrim: '#d1cbc0',
  wallBeam: '#2c3340',
  baseboard: '#475569',
  rugBorder: '#0284c7',
  rugMain: '#2d586b',
  rugPattern: '#3a6f85',
  rugCenter: '#234757',
  woodDeep: '#3d2c20',
  woodDark: '#5e4431',
  woodMid: '#8a664a',
  woodLight: '#b38967',
  woodHighlight: '#d4ac88',
  stoneDark: '#334155',
  stoneMid: '#64748b',
  stoneLight: '#94a3b8',
  metalDark: '#334155',
  metalMid: '#64748b',
  metalLight: '#94a3b8',
  metalSpec: '#f1f5f9',
  windowSkyTop: '#38bdf8',
  windowSkyBot: '#bae6fd',
  windowGlow: 'rgba(255, 246, 200, 0.26)',
  shadowRgba: 'rgba(30, 35, 48, 0.22)',
  aoRgba: 'rgba(42, 48, 62, 0.15)',
  lampGlowRgba: 'rgba(255, 224, 138, 0.20)',
  fireGlowRgba: 'rgba(56, 189, 248, 0.20)',
  portalGlowRgba: 'rgba(139, 92, 246, 0.20)',
  bubbleBg: '#ffffff',
  bubbleBorder: '#1e293b',
  bubbleText: '#0f172a',
  signBg: '#1e2433',
  signBorder: '#475569',
  signText: '#f8fafc',
  cyan: '#0284c7',
  green: '#16a34a',
  gold: '#eab308',
  orange: '#ea580c',
  red: '#e11d48',
  purple: '#7c3aed',
  pink: '#db2777',
  white: '#ffffff',
};

export function getPixelGuildPalette(theme: 'dark' | 'light'): PixelGuildPalette {
  return theme === 'light' ? LIGHT_GUILD : DARK_GUILD;
}
