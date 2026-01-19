import { Platform } from './types';

export const platformConfig = {
  yt: {
    label: 'YouTube',
    shortLabel: 'SnapYT',
    color: 'rgb(255, 0, 0)',
    placeholder: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    badgeClass: 'bg-red-500/20 text-red-400 border-red-500/30'
  },
  tt: {
    label: 'TikTok',
    shortLabel: 'SnapTik',
    color: 'rgb(37, 244, 238)',
    placeholder: 'https://www.tiktok.com/@user/video/1234567890',
    badgeClass: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
  },
  ig: {
    label: 'Instagram',
    shortLabel: 'SnapInsta',
    color: 'rgb(131, 58, 180)',
    placeholder: 'https://www.instagram.com/reel/ABC123/',
    badgeClass: 'bg-purple-500/20 text-purple-400 border-purple-500/30'
  }
} as const;

export const getPlatformConfig = (platform: Platform) => platformConfig[platform];
