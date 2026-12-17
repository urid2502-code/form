/* Minimal line icons, 24px grid, currentColor. */
type P = { size?: number };
const S = ({ size = 22, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const IconToday = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></S>;
export const IconNutrition = (p: P) => <S {...p}><path d="M12 21c4.5 0 7-3.6 7-8 0-3.4-2.2-5.5-4.6-5.5-1.1 0-1.8.4-2.4.8-.6-.4-1.3-.8-2.4-.8C7.2 7.5 5 9.6 5 13c0 4.4 2.5 8 7 8Z" /><path d="M12 7.5c0-2 1-3.5 3-4.5" /></S>;
export const IconDevices = (p: P) => <S {...p}><rect x="7" y="4" width="10" height="16" rx="3" /><path d="M10 2h4M10 22h4" /><path d="M10 12h1.5l1-2 1 4 1-2H15" /></S>;
export const IconProfile = (p: P) => <S {...p}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5" /></S>;
export const IconPlus = (p: P) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IconCamera = (p: P) => <S {...p}><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z" /><circle cx="12" cy="12.5" r="3.5" /></S>;
export const IconBarcode = (p: P) => <S {...p}><path d="M4 6v12M7 6v12M10.5 6v12M13 6v12M16.5 6v12M20 6v12" /></S>;
export const IconMic = (p: P) => <S {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></S>;
export const IconType = (p: P) => <S {...p}><path d="M5 7V5h14v2M12 5v14M9 19h6" /></S>;
export const IconRun = (p: P) => <S {...p}><circle cx="14.5" cy="4.5" r="1.8" /><path d="M7 21l3-5 3 2 1-5 3 3h3M10 9l3-2 2.5 2.5L13 13l-3-2-3 2" /></S>;
export const IconLift = (p: P) => <S {...p}><path d="M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12" /></S>;
export const IconStretch = (p: P) => <S {...p}><circle cx="12" cy="5" r="1.8" /><path d="M5 10l7 1 7-1M12 11v4l-3 6M12 15l3 6" /></S>;
export const IconSync = (p: P) => <S {...p}><path d="M20 11a8 8 0 0 0-14.5-4M4 13a8 8 0 0 0 14.5 4" /><path d="M5 3v4h4M19 21v-4h-4" /></S>;
export const IconChevron = (p: P) => <S {...p}><path d="M9 6l6 6-6 6" /></S>;
