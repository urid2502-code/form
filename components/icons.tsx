/* Thin line icons, 24px grid, currentColor, one stroke weight everywhere. */
type P = { size?: number };
const S = ({ size = 22, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

// Navigation
export const IconToday = (p: P) => <S {...p}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1Z" /></S>;
export const IconTrain = (p: P) => <S {...p}><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 9.5h16M8.5 3v4M15.5 3v4M9 14l2 2 4-4" /></S>;
export const IconLog = (p: P) => <S {...p}><path d="M12 20.5c4.2 0 6.8-3.4 6.8-7.6 0-3.2-2-5.2-4.4-5.2-1 0-1.7.3-2.4.7-.7-.4-1.4-.7-2.4-.7-2.4 0-4.4 2-4.4 5.2 0 4.2 2.6 7.6 6.8 7.6Z" /><path d="M12 7.7c0-1.9.9-3.3 2.8-4.2" /></S>;
export const IconProgress = (p: P) => <S {...p}><path d="M5 20V13M10 20V9M15 20v-5M20 20V5" /></S>;
export const IconCoaches = (p: P) => <S {...p}><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19.5c.8-3 2.9-4.5 5.5-4.5s4.7 1.5 5.5 4.5" /><circle cx="16.5" cy="9" r="2.4" /><path d="M16.5 14.5c2 0 3.5 1.2 4.1 3.6" /></S>;

// Header and common
export const IconBell = (p: P) => <S {...p}><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></S>;
export const IconChevron = (p: P) => <S {...p}><path d="M9.5 6l6 6-6 6" /></S>;
export const IconBack = (p: P) => <S {...p}><path d="M14.5 6l-6 6 6 6" /></S>;
export const IconPlus = (p: P) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IconCheck = (p: P) => <S {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></S>;
export const IconPlay = (p: P) => <S {...p}><path d="M8 5.5v13l10.5-6.5Z" /></S>;
export const IconSend = (p: P) => <S {...p}><path d="M4.5 12 19.5 5l-4 14.5-3.5-6Z" /><path d="M12 13.5 19.5 5" /></S>;
export const IconSettings = (p: P) => <S {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6" /></S>;
export const IconLink = (p: P) => <S {...p}><path d="M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1-1" /></S>;
export const IconBook = (p: P) => <S {...p}><path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3Z" /><path d="M5 17a3 3 0 0 1 3-3h9.5" /></S>;
export const IconClock = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></S>;
export const IconSearch = (p: P) => <S {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></S>;

// Training kinds and coaches
export const IconLift = (p: P) => <S {...p}><path d="M3.5 10v4M6.5 7.5v9M17.5 7.5v9M20.5 10v4M6.5 12h11" /></S>;
export const IconRun = (p: P) => <S {...p}><circle cx="14.5" cy="4.8" r="1.7" /><path d="M7 20.5l3-5 3 2 1.2-5 2.8 2.8H20M9.5 9.5l3.2-2 2.5 2.5-2.5 3.5-3-2-3 2" /></S>;
export const IconStretch = (p: P) => <S {...p}><circle cx="12" cy="5" r="1.7" /><path d="M5 10.5l7 1 7-1M12 11.5v4l-3 5.5M12 15.5l3 5.5" /></S>;
export const IconMoon = (p: P) => <S {...p}><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" /></S>;
export const IconHead = (p: P) => <S {...p}><circle cx="12" cy="8" r="3.2" /><path d="M5.5 20c.9-3.6 3.4-5.5 6.5-5.5s5.6 1.9 6.5 5.5" /></S>;

// Food logging
export const IconCamera = (p: P) => <S {...p}><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z" /><circle cx="12" cy="12.5" r="3.5" /></S>;
export const IconBarcode = (p: P) => <S {...p}><path d="M4 6v12M7 6v12M10.5 6v12M13 6v12M16.5 6v12M20 6v12" /></S>;
export const IconMic = (p: P) => <S {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></S>;
export const IconType = (p: P) => <S {...p}><path d="M5 7V5h14v2M12 5v14M9 19h6" /></S>;
export const IconSync = (p: P) => <S {...p}><path d="M20 11a8 8 0 0 0-14.5-4M4 13a8 8 0 0 0 14.5 4" /><path d="M5 3v4h4M19 21v-4h-4" /></S>;
export const IconWatch = (p: P) => <S {...p}><rect x="6.5" y="6.5" width="11" height="11" rx="3" /><path d="M9 6.5 9.6 3h4.8l.6 3.5M9 17.5l.6 3.5h4.8l.6-3.5M12 9.5V12l1.5 1" /></S>;
export const IconHeart = (p: P) => <S {...p}><path d="M12 19.5s-7.5-4.4-7.5-9.7A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6c0 5.3-7.5 9.7-7.5 9.7Z" /></S>;
export const IconPulse = (p: P) => <S {...p}><path d="M3 12h4l2-4.5 3.5 9 2.5-6 1.5 1.5H21" /></S>;

// Legacy names
export const IconNutrition = IconLog;
export const IconProfile = IconHead;
export const IconDevices = IconLink;
