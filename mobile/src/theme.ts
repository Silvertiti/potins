import { LinkType } from './types';

export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  card: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentPressed: string;
  accentSoft: string;
  dotGrid: string;
  danger: string;
  success: string;
  appleBtnBg: string;
  appleBtnText: string;
}

export const LIGHT_THEME: ThemeColors = {
  background: '#FAF9F6',
  card: '#FFFFFF',
  surface: '#F2F0EA',
  border: '#E5E2D9',
  text: '#111114',
  muted: '#6B6B76',
  accent: '#FF4D6D',
  accentPressed: '#E6395B',
  accentSoft: '#FFE5EA',
  dotGrid: '#D6D3CB',
  danger: '#DC2626',
  success: '#10B981',
  appleBtnBg: '#111114',
  appleBtnText: '#FFFFFF',
};

export const DARK_THEME: ThemeColors = {
  background: '#111114',
  card: '#1C1C22',
  surface: '#26262F',
  border: '#2E2E39',
  text: '#FAF9F6',
  muted: '#9A9AA6',
  accent: '#FF4D6D',
  accentPressed: '#E6395B',
  accentSoft: '#3A1922',
  dotGrid: '#2C2C38',
  danger: '#EF4444',
  success: '#10B981',
  appleBtnBg: '#FAF9F6',
  appleBtnText: '#111114',
};

export const AVATAR_PALETTE = [
  '#FB7185',
  '#818CF8',
  '#F472B6',
  '#34D399',
  '#FBBF24',
  '#60A5FA',
  '#A78BFA',
  '#F97316',
];

export function avatarColorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export const DEFAULT_LINK_TYPES: LinkType[] = [
  {
    id: 'lt-hookup',
    slug: 'hookup',
    label: 'Couché ensemble',
    color_hex: '#FF4D6D',
    stroke_style: 'solid',
    icon_name: 'flame',
    sort_order: 1,
  },
  {
    id: 'lt-ex',
    slug: 'ex',
    label: 'Ex',
    color_hex: '#8B5CF6',
    stroke_style: 'dashed',
    icon_name: 'heart-dislike',
    sort_order: 2,
  },
  {
    id: 'lt-flirt',
    slug: 'flirt',
    label: 'Flirt / Crush',
    color_hex: '#EC4899',
    stroke_style: 'solid',
    icon_name: 'sparkles',
    sort_order: 3,
  },
  {
    id: 'lt-beef',
    slug: 'beef',
    label: 'Embrouille',
    color_hex: '#F59E0B',
    stroke_style: 'solid',
    icon_name: 'flash',
    sort_order: 4,
  },
  {
    id: 'lt-duo',
    slug: 'duo',
    label: 'Meilleurs potes',
    color_hex: '#10B981',
    stroke_style: 'solid',
    icon_name: 'link',
    sort_order: 5,
  },
  {
    id: 'lt-friend',
    slug: 'friend',
    label: 'Pote / Ami(e)',
    color_hex: '#14B8A6',
    stroke_style: 'solid',
    icon_name: 'people',
    sort_order: 6,
  },
  {
    id: 'lt-rumor',
    slug: 'rumor',
    label: 'Rumeur / Secret',
    color_hex: '#3B82F6',
    stroke_style: 'dotted',
    icon_name: 'radio',
    sort_order: 7,
  },
];

export function ioniconForLink(slugOrIcon: string): string {
  switch (slugOrIcon) {
    case 'hookup':
    case 'flame.fill':
    case 'flame':
      return 'flame';
    case 'ex':
    case 'heart.slash.fill':
    case 'heart-dislike':
      return 'heart-dislike';
    case 'flirt':
    case 'sparkles':
      return 'sparkles';
    case 'beef':
    case 'bolt.fill':
    case 'flash':
      return 'flash';
    case 'duo':
    case 'link':
      return 'link';
    case 'friend':
    case 'person.2.fill':
    case 'people':
      return 'people';
    case 'rumor':
    case 'waveform':
    case 'radio':
      return 'radio';
    default:
      return 'ellipse';
  }
}
