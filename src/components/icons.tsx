import type { SocialPlatform } from "@/types/contracts";

const paths = {
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  link: "M9 15l6-6M11 6l2-2a5 5 0 0 1 7 7l-3 3M13 18l-2 2a5 5 0 0 1-7-7l3-3",
  paste: "M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM9 12h6M9 16h4",
  close: "M6 6l12 12M18 6 6 18",
  gallery: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM2 17l5-5 5 5 4-4 6 6M15 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z",
  next: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  check: "m5 12 4.5 4.5L19 7",
  crop: "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M9 8l7 4-7 4z",
  movie: "M3 5h18v14H3zM7 5v14M17 5v14M3 10h4m10 0h4M3 14h4m10 0h4",
};
export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

export function Mark() {
  return <svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="3.3" aria-hidden="true">
    <path d="M3 12V4Q3 3 4 3H12M24 3H32Q33 3 33 4V12M33 24V32Q33 33 32 33H24M12 33H4Q3 33 3 32V24"/>
    <path d="M12 16v8m6-15v18m6-16v10" strokeWidth="4" />
  </svg>;
}

export const networkNames = {
  tiktok: "TikTok", x: "X", youtube: "YouTube", instagram: "Reels", kwai: "Kwai", reddit: "Reddit",
} satisfies Record<SocialPlatform, string>;

export function Networks() {
  const symbols = {
    tiktok: <path fill="currentColor" stroke="none" d="M14 2h3c.3 3 2.6 5 5 5v4c-2 0-4-.7-5.5-1.8V16A6.5 6.5 0 1 1 9 9.5v4a2.7 2.7 0 1 0 3.5 2.5V2Z" />,
    x: <path d="M3 3h5L21 21h-5ZM3 21l7.6-9M14 9.5 20 3"/>,
    youtube: <><rect x="1" y="5" width="22" height="15" rx="4" fill="currentColor" stroke="none"/><path d="M10 9v7l6-3.5Z" fill="#11141B" stroke="none"/></>,
    instagram: <><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".5"/></>,
    kwai: <><circle cx="8" cy="6" r="3.5"/><circle cx="16" cy="6" r="3.5"/><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 13v5m8-5-4 2.5 4 2.5"/></>,
    reddit: <><path d="m12 8 2-5 4 1m-1 13q-5 4-10 0"/><circle cx="19.5" cy="4" r="1.5"/><ellipse cx="12" cy="14" rx="10" ry="7"/><path d="M8 13h1m6 0h1" strokeWidth="3"/></>,
  };
  return <ul className="networks" aria-label="Redes suportadas">
    {(Object.keys(networkNames) as SocialPlatform[]).map(key => <li key={key}>
      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">{symbols[key]}</svg>
      {networkNames[key]}
    </li>)}
  </ul>;
}
