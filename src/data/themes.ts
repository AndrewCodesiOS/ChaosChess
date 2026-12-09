import type { BoardTheme, BoardThemeId } from '../types/chess';

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  nordic: {
    id: 'nordic',
    name: 'Nordic Slate',
    lightSquare: '#E6EAEF',
    darkSquare: '#5C6F82',
    coordLight: '#526577',
    coordDark: '#DCE3EC',
    selected: 'rgba(15, 118, 110, 0.42)',
    lastMoveLight: '#C5DDD8',
    lastMoveDark: '#3F6F6D',
  },
  sage: {
    id: 'sage',
    name: 'Tournament Sage',
    lightSquare: '#EAECE6',
    darkSquare: '#647C6A',
    coordLight: '#516958',
    coordDark: '#E1E6DC',
    selected: 'rgba(180, 83, 9, 0.35)',
    lastMoveLight: '#D9DFC1',
    lastMoveDark: '#537351',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Stone',
    lightSquare: '#C8CDD4',
    darkSquare: '#374151',
    coordLight: '#374151',
    coordDark: '#CBD5E1',
    selected: 'rgba(13, 148, 136, 0.46)',
    lastMoveLight: '#A8C7C4',
    lastMoveDark: '#2A5956',
  },
};
