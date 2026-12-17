import React from 'react';
import { Globe } from 'lucide-react';

export function extractYouTubeId(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace('/', '').split('/')[0] || null;
    }
    if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/shorts/')) {
        return u.pathname.split('/')[2] || null;
      }
      return u.searchParams.get('v');
    }
  } catch (_) {
    return null;
  }
  return null;
}

export function getThumbnailForDownload(item) {
  if (item.thumbnail) return item.thumbnail;
  const ytId = extractYouTubeId(item.url);
  if (ytId) return `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
  return null;
}

export function getDomainLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (_) {
    return 'web';
  }
}

export function PlatformMark({ url }) {
  const domain = getDomainLabel(url);

  if (domain.includes('youtube.com') || domain.includes('youtu.be')) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000" />
        <polygon points="10,9 16,12 10,15" fill="#FFFFFF" />
      </svg>
    );
  }

  if (domain === 'x.com' || domain === 'twitter.com') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="5" fill="#18191C" />
        <path
          d="M17.3 5.5h2.2l-4.8 5.5L20.3 18.5h-4.4l-3.4-4.5-3.9 4.5H6.4l5.1-5.9L6.1 5.5h4.5l3.1 4.1 3.6-4.1z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (domain.includes('instagram.com')) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="6" fill="#E1306C" />
        <circle cx="12" cy="12" r="4.2" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="17.2" cy="6.8" r="1.2" fill="#FFFFFF" />
      </svg>
    );
  }

  return <Globe size={13} style={{ color: 'var(--ink-3)' }} />;
}
