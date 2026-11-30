/* eslint-disable react-refresh/only-export-components -- icons are components made by a small factory */
import type { ReactNode } from 'react'

/**
 * Line icons for categories, "how it works", guidelines and reviews. Decorative (aria-hidden):
 * every icon sits next to visible text that says the same thing.
 */
function glyph(paths: ReactNode) {
  return function Glyph({ className, size = 24 }: { className?: string; size?: number }) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        {paths}
      </svg>
    )
  }
}

// ---- Categories ----
export const BeautyGlyph = glyph(
  <>
    {/* sparkles */}
    <path d="M12 3.5 13.6 8.4 18.5 10l-4.9 1.6L12 16.5l-1.6-4.9L5.5 10l4.9-1.6Z" />
    <path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z" />
  </>,
)
export const FashionGlyph = glyph(
  <path d="M9 3.5 4 6 2.5 10.5l3 1.3V20.5h13v-8.7l3-1.3L20 6l-5-2.5a3 3 0 0 1-6 0Z" />,
)
export const FoodGlyph = glyph(
  <>
    {/* fork and knife */}
    <path d="M6 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M8 3v18" />
    <path d="M17.5 21V3c-2 1-3.5 3.5-3.5 7v3h3.5" />
  </>,
)
export const ServicesGlyph = glyph(
  <>
    {/* handshake */}
    <path d="m11 17 2 2a1.4 1.4 0 0 0 2-2" />
    <path d="m14 14 2.5 2.5a1.4 1.4 0 0 0 2-2l-3.9-3.9a3 3 0 0 0-4.2 0l-.9.9a1.4 1.4 0 1 1-2-2l2.8-2.8a5.2 5.2 0 0 1 6.4-.8l.5.3a3 3 0 0 0 2.1.4L21 6.5" />
    <path d="m21 3.5 1 11h-2" />
    <path d="M3 3.5 2 14.5l6.5 6.5a1.4 1.4 0 0 0 2-2" />
    <path d="M3 4.5h8" />
  </>,
)
export const DigitalGlyph = glyph(
  <>
    <rect x="4" y="4.5" width="16" height="11" rx="1.5" />
    <path d="M2 19.5h20" />
  </>,
)
export const EventsGlyph = glyph(
  <>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <path d="m9.5 15 1.8 1.8 3.4-3.6" />
  </>,
)
export const StarGlyph = glyph(<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z" />)

const CATEGORY_GLYPHS: Record<string, ReturnType<typeof glyph>> = {
  beauty: BeautyGlyph,
  fashion: FashionGlyph,
  food: FoodGlyph,
  services: ServicesGlyph,
  digital: DigitalGlyph,
  events: EventsGlyph,
}

export function CategoryGlyph({ slug, className, size }: { slug: string; className?: string; size?: number }) {
  const G = CATEGORY_GLYPHS[slug] ?? StarGlyph
  return <G className={className} size={size} />
}

// ---- How it works / guidelines ----
export const SearchGlyph = glyph(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </>,
)
export const DetailsGlyph = glyph(
  <>
    {/* clipboard with ticks */}
    <rect x="5" y="4.5" width="14" height="16.5" rx="2" />
    <path d="M9 3h6v3H9z" />
    <path d="m8.5 11 1.3 1.3 2.2-2.3M8.5 16l1.3 1.3 2.2-2.3M14 11h2M14 16h2" />
  </>,
)
export const ChatGlyph = glyph(
  <>
    <path d="M4 5.5h16v11H9l-5 4Z" />
    <path d="M8 10h8M8 13h5" />
  </>,
)
export const ShieldGlyph = glyph(
  <>
    <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6Z" />
    <path d="m8.8 12 2.2 2.2 4.2-4.4" />
  </>,
)
export const PinGlyph = glyph(
  <>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.4" />
  </>,
)
export const WalletGlyph = glyph(
  <>
    <path d="M4 7.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 18Z" />
    <path d="M4 7.5 15.5 4v3.5" />
    <circle cx="16" cy="13.5" r="1" fill="currentColor" />
  </>,
)
export const FlagGlyph = glyph(
  <>
    <path d="M5 21V4" />
    <path d="M5 4.5h11l-2 4 2 4H5" />
  </>,
)
export const BadgeGlyph = glyph(
  <>
    {/* verified badge */}
    <path d="m12 2.8 2.2 1.6 2.7-.1.8 2.6 2.2 1.6-.9 2.5.9 2.5-2.2 1.6-.8 2.6-2.7-.1L12 19.2l-2.2-1.6-2.7.1-.8-2.6-2.2-1.6.9-2.5-.9-2.5 2.2-1.6.8-2.6 2.7.1Z" />
    <path d="m8.8 11 2.2 2.2 4.2-4.4" />
  </>,
)
export const PencilGlyph = glyph(
  <>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17Z" />
    <path d="m14.5 7.5 2 2" />
  </>,
)
/** Shopping bag: physical products. */
export const ProductGlyph = glyph(
  <>
    <path d="M5 8h14l-1 12.5H6Z" />
    <path d="M9 10V7a3 3 0 0 1 6 0v3" />
  </>,
)
export const TruckGlyph = glyph(
  <>
    <path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.5v3h-7" />
    <circle cx="6.5" cy="17.5" r="1.8" />
    <circle cx="17" cy="17.5" r="1.8" />
  </>,
)
export const BanGlyph = glyph(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m6 6 12 12" />
  </>,
)
export const LockGlyph = glyph(
  <>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </>,
)
export const CheckGlyph = glyph(<path d="m5 12.5 4.5 4.5L19 7.5" />)
export const XGlyph = glyph(<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />)
export const ChevronDownGlyph = glyph(<path d="m6 9 6 6 6-6" />)

// ---- Dashboard menu / About ----
export const UserGlyph = glyph(
  <>
    {/* head and shoulders: "account" */}
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6" />
  </>,
)
export const OverviewGlyph = glyph(
  <>
    {/* bar chart: overview / stats */}
    <path d="M4 20h16" />
    <path d="M7 16v-5M12 16V6M17 16v-8" />
  </>,
)
export const PlusGlyph = glyph(
  <>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </>,
)
export const StoreGlyph = glyph(
  <>
    <path d="M4 9.5 5.5 4h13L20 9.5" />
    <path d="M4 9.5c0 1.4 1.1 2.5 2.7 2.5S9.3 10.9 9.3 9.5c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.2 2.5 2.6 2.5S20 10.9 20 9.5" />
    <path d="M5.5 12v8h13v-8" />
    <path d="M10 20v-4.5h4V20" />
  </>,
)
export const LinkGlyph = glyph(
  <>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" />
  </>,
)
export const HeartGlyph = glyph(<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" />)
export const AccessGlyph = glyph(
  <>
    {/* accessibility: person with open arms */}
    <circle cx="12" cy="4.8" r="1.8" />
    <path d="M5 8.5c2.3.7 4.6 1 7 1s4.7-.3 7-1" />
    <path d="M12 9.5V14m0 0-3 6.5M12 14l3 6.5" />
  </>,
)
export const CameraGlyph = glyph(
  <>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2L9.2 5h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5Z" />
    <circle cx="12" cy="12.8" r="3.3" />
  </>,
)
