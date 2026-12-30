import { useId, type ReactNode } from "react";
import type { BannerTheme, Classroom } from "@/lib/types";
import { bannerGradient, classroomColor, cn, darken } from "@/lib/utils";

/**
 * Illustrated class banners: the class color as a gradient, soft background
 * circles, and a drawing. Teachers can pick both; otherwise the drawing
 * matches the subject, picked from the title or subject (English and Bangla
 * words both work).
 */

/** Every drawing, in the order the Customize dialog lists them. */
export const bannerThemes: { value: BannerTheme; label: string }[] = [
  { value: "science", label: "Science" },
  { value: "math", label: "Math" },
  { value: "language", label: "Languages" },
  { value: "computer", label: "Computers" },
  { value: "social", label: "Social studies" },
  { value: "arts", label: "Arts & music" },
  { value: "general", label: "Sky" },
];

// First match wins, so "Computer Science" is computer and "Social Science" social.
const themeWords: [BannerTheme, RegExp][] = [
  ["computer", /comput|\bict\b|program|coding|\bcode\b|software|robot|আইসিটি|কম্পিউটার|প্রোগ্রাম/i],
  ["social", /histor|geograph|social|civic|politic|econom|sociolog|ইতিহাস|ভূগোল|সমাজ|অর্থনীতি|পৌরনীতি/i],
  ["math", /math|algebra|geometr|calcul|statist|trigon|arithm|গণিত|অঙ্ক|পরিসংখ্যান/i],
  ["science", /scien|physics|chemi|biolog|\blab\b|astronom|বিজ্ঞান|পদার্থ|রসায়ন/i],
  ["language", /english|bangla|bengali|literat|languag|grammar|reading|writing|poet|arabic|french|বাংলা|ইংরেজি|সাহিত্য|ব্যাকরণ|ভাষা/i],
  ["arts", /\bart|music|draw|paint|design|danc|drama|theat|চারু|সংগীত|শিল্প/i],
];

/** The title decides first, since it usually names the course; then the subject. */
export function bannerThemeFor(classroom: Pick<Classroom, "title" | "subject">): BannerTheme {
  for (const text of [classroom.title, classroom.subject]) {
    if (!text) continue;
    const match = themeWords.find(([, words]) => words.test(text));
    if (match) return match[0];
  }
  return "general";
}

export function ClassBanner({
  classroom,
  variant,
  className,
  children,
}: {
  classroom: Pick<Classroom, "id" | "title" | "subject" | "banner_theme" | "banner_color">;
  /** `card` shows just the main drawing; `hero` adds the smaller ones on screens 768px and up. */
  variant: "card" | "hero";
  className?: string;
  children?: ReactNode;
}) {
  const color = classroomColor(classroom);
  const theme = classroom.banner_theme ?? bannerThemeFor(classroom);
  return (
    <div className={cn("relative isolate overflow-hidden", className)} style={{ background: bannerGradient(color) }}>
      <svg
        aria-hidden
        viewBox="0 0 400 150"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 -z-10 size-full"
      >
        <circle cx={352} cy={-24} r={112} fill="#fff" fillOpacity={0.09} />
        <circle cx={236} cy={182} r={82} fill="#fff" fillOpacity={0.06} />
        <circle cx={-14} cy={158} r={92} fill="#000" fillOpacity={0.06} />
      </svg>
      {variant === "hero" && (
        <>
          {/* Keeps the white title readable on the lighter class colors. */}
          <div className="absolute inset-0 -z-10 bg-linear-to-tr from-black/25 via-black/5 via-45% to-transparent" />
          <BannerArt theme={theme} color={color} full className="hidden md:block" />
        </>
      )}
      <BannerArt theme={theme} color={color} className={variant === "hero" ? "md:hidden" : undefined} />
      {children}
    </div>
  );
}

/**
 * Drawn on a 240×120 canvas: the main drawing sits in the right half
 * (x 124–236) and the smaller ones in the top left (x < 118, y < 70), clear of
 * the title. Without `full`, only the right half is shown.
 */
function BannerArt({
  theme,
  color,
  full = false,
  className,
}: {
  theme: BannerTheme;
  color: string;
  full?: boolean;
  className?: string;
}) {
  const Drawing = drawings[theme];
  return (
    <svg
      aria-hidden
      viewBox={full ? "0 0 240 120" : "120 0 120 120"}
      preserveAspectRatio="xMaxYMax meet"
      className={cn("absolute right-0 bottom-0 -z-10 h-full", full ? "aspect-2/1" : "aspect-square", className)}
    >
      <Drawing color={color} shade={darken(color, 0.3)} />
    </svg>
  );
}

type DrawingProps = { color: string; shade: string };

/** A four-pointed twinkle. */
function Sparkle({ x, y, size, opacity = 0.7 }: { x: number; y: number; size: number; opacity?: number }) {
  const s = size;
  return (
    <path
      d={`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`}
      fill="#fff"
      fillOpacity={opacity}
    />
  );
}

const serif = "Georgia, 'Times New Roman', serif";

function Science({ color, shade }: DrawingProps) {
  return (
    <>
      <g transform="translate(90 38)" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={2.4}>
        <ellipse rx={24} ry={8.5} />
        <ellipse rx={24} ry={8.5} transform="rotate(60)" />
        <ellipse rx={24} ry={8.5} transform="rotate(-60)" />
      </g>
      <circle cx={90} cy={38} r={4.5} fill="#fff" />
      <Sparkle x={52} y={22} size={5} opacity={0.5} />

      <circle cx={194} cy={20} r={3.5} fill="#fff" fillOpacity={0.55} />
      <circle cx={185} cy={10} r={2.5} fill="#fff" fillOpacity={0.45} />
      <circle cx={201} cy={7} r={1.8} fill="#fff" fillOpacity={0.4} />
      <g transform="rotate(-14 140 90)">
        <rect x={132} y={60} width={14} height={52} rx={7} fill="#fff" fillOpacity={0.4} />
        <path d="M132 88h14v17a7 7 0 0 1-14 0z" fill={shade} fillOpacity={0.65} />
      </g>
      <path
        d="M180 30h20v5h-3v27l27 47a7 7 0 0 1-6 10.5h-56a7 7 0 0 1-6-10.5l27-47v-27h-3z"
        fill="#fff"
        fillOpacity={0.94}
      />
      <path d="M168 88h44l12 21a7 7 0 0 1-6 10.5h-56a7 7 0 0 1-6-10.5z" fill={color} fillOpacity={0.6} />
      <circle cx={181} cy={103} r={3.2} fill="#fff" fillOpacity={0.85} />
      <circle cx={197} cy={110} r={2.2} fill="#fff" fillOpacity={0.85} />
      <circle cx={205} cy={98} r={2.6} fill="#fff" fillOpacity={0.85} />
      <Sparkle x={226} y={40} size={6} />
    </>
  );
}

function Maths({ shade }: DrawingProps) {
  return (
    <>
      <text x={74} y={54} fontSize={36} fontFamily={serif} fontStyle="italic" fill="#fff" fillOpacity={0.5}>
        π
      </text>
      <path d="M106 16v14M99 23h14" stroke="#fff" strokeOpacity={0.6} strokeWidth={3.5} strokeLinecap="round" />
      <path d="M50 34h14" stroke="#fff" strokeOpacity={0.45} strokeWidth={3.5} strokeLinecap="round" />
      <circle cx={57} cy={27} r={2.2} fill="#fff" fillOpacity={0.45} />
      <circle cx={57} cy={41} r={2.2} fill="#fff" fillOpacity={0.45} />

      <path fillRule="evenodd" d="M146 118V36l82 82zM158 106V65l41 41z" fill="#fff" fillOpacity={0.94} />
      <path
        d="M146 48h6M146 58h4M146 68h6M146 78h4M146 88h6M146 98h4M146 108h6"
        stroke={shade}
        strokeOpacity={0.45}
        strokeWidth={1.6}
      />
      <g transform="rotate(28 200 70)">
        <rect x={194} y={22} width={12} height={78} rx={2} fill={shade} fillOpacity={0.8} />
        <rect x={194} y={14} width={12} height={9} rx={2.5} fill="#fff" fillOpacity={0.65} />
        <path d="M194 100h12l-6 14z" fill="#fff" fillOpacity={0.92} />
        <path d="M198.3 110h3.4L200 114z" fill={shade} />
      </g>
      <Sparkle x={134} y={24} size={5} opacity={0.55} />
    </>
  );
}

function Language({ color, shade }: DrawingProps) {
  return (
    <>
      <text x={62} y={52} fontSize={34} fontFamily={serif} fill="#fff" fillOpacity={0.5}>
        Aa
      </text>
      <Sparkle x={48} y={22} size={5} opacity={0.5} />

      <rect x={136} y={104} width={94} height={15} rx={2.5} fill="#fff" fillOpacity={0.94} />
      <rect x={148} y={104} width={6} height={15} fill={color} fillOpacity={0.75} />
      <rect x={144} y={89} width={80} height={15} rx={2.5} fill={shade} fillOpacity={0.8} />
      <rect x={206} y={89} width={6} height={15} fill="#fff" fillOpacity={0.6} />
      <rect x={132} y={74} width={86} height={15} rx={2.5} fill="#fff" fillOpacity={0.75} />
      <rect x={142} y={80.5} width={40} height={2.5} rx={1.25} fill={shade} fillOpacity={0.5} />

      <path d="M176 72c-10-7-24-8-36-5V37c12-3 26-2 36 5z" fill="#fff" fillOpacity={0.94} />
      <path d="M176 72c10-7 24-8 36-5V37c-12-3-26-2-36 5z" fill="#fff" fillOpacity={0.82} />
      <path
        d="M147 46c8-2 16-1 23 2M147 53c8-2 16-1 23 2M147 60c8-2 16-1 23 2M182 48c7-3 15-4 23-2M182 55c7-3 15-4 23-2M182 62c7-3 15-4 23-2"
        fill="none"
        stroke={shade}
        strokeOpacity={0.35}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Sparkle x={226} y={24} size={6} />
    </>
  );
}

function Computer({ shade }: DrawingProps) {
  return (
    <>
      <path
        d="M72 28 60 40l12 12M104 28l12 12-12 12M93 24 83 56"
        fill="none"
        stroke="#fff"
        strokeOpacity={0.55}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <rect x={142} y={46} width={84} height={60} rx={5} fill="#fff" fillOpacity={0.94} />
      <rect x={148} y={52} width={72} height={48} rx={2} fill={shade} fillOpacity={0.88} />
      <g fill="#fff">
        <rect x={155} y={59} width={22} height={4} rx={2} fillOpacity={0.85} />
        <rect x={181} y={59} width={14} height={4} rx={2} fillOpacity={0.45} />
        <rect x={163} y={68} width={30} height={4} rx={2} fillOpacity={0.6} />
        <rect x={197} y={68} width={12} height={4} rx={2} fillOpacity={0.85} />
        <rect x={163} y={77} width={18} height={4} rx={2} fillOpacity={0.85} />
        <rect x={185} y={77} width={22} height={4} rx={2} fillOpacity={0.45} />
        <rect x={155} y={86} width={16} height={4} rx={2} fillOpacity={0.6} />
        <rect x={175} y={86} width={3} height={6} rx={1} fillOpacity={0.9} />
      </g>
      <path d="M130 106h108l-7 11.5a3 3 0 0 1-2.6 1.5H139.6a3 3 0 0 1-2.6-1.5z" fill="#fff" fillOpacity={0.8} />
      <rect x={176} y={106} width={16} height={3} rx={1.5} fill={shade} fillOpacity={0.35} />
      <Sparkle x={134} y={26} size={5} opacity={0.55} />
      <Sparkle x={228} y={30} size={6} />
    </>
  );
}

function Social({ color }: DrawingProps) {
  const clip = useId();
  return (
    <>
      <path
        d="M80 18a13 13 0 0 1 13 13c0 10-13 24-13 24S67 41 67 31a13 13 0 0 1 13-13z"
        fill="#fff"
        fillOpacity={0.6}
      />
      <circle cx={80} cy={31} r={4.5} fill={color} />
      <path
        d="M92 60c6 8 14 6 22 0"
        fill="none"
        stroke="#fff"
        strokeOpacity={0.5}
        strokeWidth={2}
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
      <Sparkle x={108} y={20} size={5} opacity={0.5} />

      <clipPath id={clip}>
        <circle cx={186} cy={60} r={34} />
      </clipPath>
      <circle cx={186} cy={60} r={34} fill="#fff" fillOpacity={0.94} />
      <g clipPath={`url(#${clip})`} fill={color} fillOpacity={0.55}>
        <path d="M158 38c8-6 18-4 22 2s-2 12 4 16-2 12-10 10-8-8-14-8-8-6-6-12 2-6 4-8z" />
        <path d="M198 28c8 0 16 6 18 14s-6 8-10 4-10-2-12-8 0-10 4-10z" />
        <path d="M192 72c6-4 16-2 18 6s-4 14-10 14-12-4-12-10 2-8 4-10z" />
      </g>
      <path
        d="M144 60A42 42 0 0 0 207 96.4"
        fill="none"
        stroke="#fff"
        strokeOpacity={0.75}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <rect x={183} y={101} width={6} height={11} fill="#fff" fillOpacity={0.75} />
      <rect x={166} y={111} width={40} height={7} rx={3.5} fill="#fff" fillOpacity={0.92} />
      <Sparkle x={230} y={30} size={6} />
    </>
  );
}

function Arts({ color, shade }: DrawingProps) {
  return (
    <>
      <g fill="#fff" fillOpacity={0.55}>
        <path d="M70 50V24l22-6v26" fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={3} strokeLinejoin="round" />
        <ellipse cx={65} cy={50} rx={6} ry={4.5} transform="rotate(-20 65 50)" />
        <ellipse cx={87} cy={44} rx={6} ry={4.5} transform="rotate(-20 87 44)" />
        <path d="M110 46V24c4 2 8 4 8 10" fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={3} strokeLinecap="round" />
        <ellipse cx={105} cy={46} rx={5.5} ry={4} transform="rotate(-20 105 46)" />
      </g>

      <path
        d="M186 40C158 40 138 57 138 79s18 39 42 39c9 0 12-7 7-13s-1-11 7-11h14c16 0 26-8 26-20 0-20-20-34-48-34z"
        fill="#fff"
        fillOpacity={0.94}
      />
      <circle cx={160} cy={68} r={7} fill="#F28B82" />
      <circle cx={180} cy={55} r={7} fill="#FDD663" />
      <circle cx={204} cy={54} r={7} fill="#81C995" />
      <circle cx={222} cy={68} r={6.5} fill="#8AB4F8" />
      <circle cx={158} cy={92} r={6.5} fill={color} />
      <g transform="rotate(-25 222 70)">
        <rect x={219} y={28} width={6} height={56} rx={3} fill={shade} fillOpacity={0.9} />
        <rect x={218} y={82} width={8} height={9} rx={1} fill="#fff" fillOpacity={0.75} />
        <path d="M218 91h8c0 8-2 14-4 19-2-5-4-11-4-19z" fill={color} />
      </g>
      <Sparkle x={134} y={28} size={5} opacity={0.55} />
    </>
  );
}

function General({ shade }: DrawingProps) {
  return (
    <>
      <path d="M58 40 104 22 92 58 82 46z" fill="#fff" fillOpacity={0.85} />
      <path d="M82 46 80 58 88 51z" fill={shade} fillOpacity={0.5} />
      <path
        d="M54 62c-8-6-4-16 6-15"
        fill="none"
        stroke="#fff"
        strokeOpacity={0.5}
        strokeWidth={2}
        strokeDasharray="3 4"
        strokeLinecap="round"
      />
      <Sparkle x={112} y={52} size={4.5} opacity={0.5} />

      <circle cx={206} cy={34} r={15} fill="#fff" fillOpacity={0.92} />
      <g fill="#fff" opacity={0.72}>
        <circle cx={150} cy={44} r={7} />
        <circle cx={161} cy={38} r={10} />
        <circle cx={173} cy={44} r={7} />
        <rect x={150} y={44} width={23} height={7} />
      </g>
      <path d="M110 120c22-34 52-44 78-30s40 30 52 30z" fill="#fff" fillOpacity={0.3} />
      <path d="M146 120c20-26 46-30 66-18s28 18 28 18z" fill="#fff" fillOpacity={0.6} />
      <Sparkle x={232} y={62} size={5} />
    </>
  );
}

const drawings: Record<BannerTheme, (props: DrawingProps) => ReactNode> = {
  science: Science,
  math: Maths,
  language: Language,
  computer: Computer,
  social: Social,
  arts: Arts,
  general: General,
};
