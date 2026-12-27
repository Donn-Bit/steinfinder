const PATHS: Record<string, string> = {
  bestimmen: 'M12 3l7 4v6l-7 8-7-8V7l7-4zm0 0v18M5 7l7 4 7-4',
  karte: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zm0 0v14m6-12v14',
  lexikon: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4zm0 13a3 3 0 013-3h11M9 8h6',
  funde: 'M12 21s-6-5.6-6-10.5A6 6 0 0112 4a6 6 0 016 6.5C18 15.400 12 21 12 21zm0-8a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  offline: 'M12 4v11m0 0l-4-4m4 4l4-4M5 19h14',
  kamera: 'M4 8h3l2-3h6l2 3h3v11H4V8zm8 8a3.500 3.500 0 100-7 3.500 3.500 0 000 7z',
  ziel: 'M12 8a4 4 0 100 8 4 4 0 000-8zm0-6v4m0 12v4M2 12h4m12 0h4',
  zu: 'M6 6l12 12M18 6L6 18',
  rechts: 'M9 6l6 6-6 6',
};

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
