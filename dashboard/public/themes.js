export const DEFAULT_PALETTE = 'burgundy';

export const THEME_PRESETS = {
  burgundy: {
    name: 'Burgundy',
    colors: ['#561C24', '#6D2932', '#C7B7A3', '#E8D8C4'],
    dashboardAccent: '#E8D8C4',
    dashboardBackground: '#561C24',
  },
  velvet: {
    name: 'Velvet',
    colors: ['#190019', '#2B124C', '#522B5B', '#854F6C', '#DFB6B2', '#FBE4DB'],
    dashboardAccent: '#DFB6B2',
    dashboardBackground: '#190019',
  },
  midnight: {
    name: 'Midnight',
    colors: ['#06141B', '#11212D', '#253745', '#4A5C6A', '#9BA8AB', '#CCD0CE'],
    dashboardAccent: '#9BA8AB',
    dashboardBackground: '#06141B',
  },
  ocean: {
    name: 'Ocean',
    colors: ['#05161A', '#072E33', '#0C7075', '#0F969C', '#6DA5C0', '#294D61'],
    dashboardAccent: '#6DA5C0',
    dashboardBackground: '#05161A',
  },
  spectrum: {
    name: 'Spectrum',
    colors: ['#F04770', '#F78C6A', '#FFD167', '#06D7A0', '#108AB1', '#073A4B'],
    dashboardAccent: '#06D7A0',
    dashboardBackground: '#073A4B',
  },
  rosewood: {
    name: 'Rosewood',
    colors: ['#FFBB94', '#FB9590', '#DC586D', '#A33757', '#852E4E', '#4C1D3D'],
    dashboardAccent: '#FB9590',
    dashboardBackground: '#4C1D3D',
  },
  violet: {
    name: 'Violet',
    colors: ['#34117E', '#491AB1', '#6631DB', '#7B45F0', '#A981FF', '#B796FE', '#D0BCFC'],
    dashboardAccent: '#B796FE',
    dashboardBackground: '#34117E',
  },
  slate: {
    name: 'Slate',
    colors: ['#191D23', '#57707A', '#7B919C', '#989DAA', '#C5BAC4', '#DEDCDC'],
    dashboardAccent: '#57707A',
    dashboardBackground: '#DEDCDC',
  },
  mint: {
    name: 'Mint',
    colors: ['#0B3D3B', '#14B8A6', '#99F6E4', '#E6FFFB', '#F8FFFE'],
    dashboardAccent: '#14B8A6',
    dashboardBackground: '#F8FFFE',
  },
};

export const DEFAULT_THEME = {
  palette: DEFAULT_PALETTE,
  dashboardAccent: THEME_PRESETS[DEFAULT_PALETTE].dashboardAccent,
  dashboardBackground: THEME_PRESETS[DEFAULT_PALETTE].dashboardBackground,
};

export function normalizeTheme(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const palette = Object.hasOwn(THEME_PRESETS, source.palette) ? source.palette : DEFAULT_PALETTE;
  const preset = THEME_PRESETS[palette];
  const color = (candidate, fallback) => typeof candidate === 'string' && /^#[0-9a-f]{6}$/i.test(candidate)
    ? candidate.toUpperCase()
    : fallback;
  return {
    palette,
    dashboardAccent: color(source.dashboardAccent, preset.dashboardAccent),
    dashboardBackground: color(source.dashboardBackground, preset.dashboardBackground),
  };
}
