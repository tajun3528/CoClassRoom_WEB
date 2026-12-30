"use client";

import { Check, Wand2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ClassBanner, bannerThemeFor, bannerThemes } from "@/components/class-banner";
import { FormModal } from "@/components/overlay";
import { setClassroomBanner } from "@/lib/api/classroom";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import type { BannerTheme, Classroom } from "@/lib/types";
import { classColorFor, classroomColors, cn } from "@/lib/utils";

/** Lets a teacher pick the banner's drawing and color, like Google Classroom's "Customize". */
export function CustomizeBannerModal({ classroom, onClose }: { classroom: Classroom; onClose: () => void }) {
  // null means automatic, for each.
  const [theme, setTheme] = useState<BannerTheme | null>(classroom.banner_theme);
  const [color, setColor] = useState<string | null>(classroom.banner_color);
  const invalidate = useInvalidate();
  const { pending, run } = useAction();
  const preview = { ...classroom, banner_theme: theme, banner_color: color };

  async function save() {
    const saved = await run(() => setClassroomBanner(classroom.id, theme, color), "Banner updated");
    if (!saved) return;
    void invalidate(qk.classroom(classroom.id));
    void invalidate(qk.classrooms);
    onClose();
  }

  return (
    <FormModal title="Customize banner" wide onClose={onClose} onSubmit={save} submitLabel="Save" submitting={pending}>
      <ClassBanner classroom={preview} variant="hero" className="flex min-h-32 flex-col rounded-xl">
        <div className="flex max-w-[58%] flex-1 flex-col justify-end p-4 md:max-w-[50%]">
          <p className="line-clamp-2 text-xl leading-tight font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.25)]">
            {classroom.title}
          </p>
          {classroom.subject && <p className="truncate text-sm text-white/90">{classroom.subject}</p>}
        </div>
      </ClassBanner>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Drawing</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          <ThemeOption
            label="Automatic"
            checked={theme === null}
            onSelect={() => setTheme(null)}
            classroom={{ ...preview, banner_theme: bannerThemeFor(classroom) }}
            badge={<Wand2 className="size-3" aria-hidden />}
          />
          {bannerThemes.map((t) => (
            <ThemeOption
              key={t.value}
              label={t.label}
              checked={theme === t.value}
              onSelect={() => setTheme(t.value)}
              classroom={{ ...preview, banner_theme: t.value }}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Color</legend>
        <div className="flex flex-wrap gap-2.5">
          <ColorOption
            label="Automatic"
            hex={classColorFor(classroom.id)}
            checked={color === null}
            onSelect={() => setColor(null)}
            icon={<Wand2 className="size-4" aria-hidden />}
          />
          {classroomColors.map((c) => (
            <ColorOption
              key={c.hex}
              label={c.name}
              hex={c.hex}
              checked={color?.toUpperCase() === c.hex}
              onSelect={() => setColor(c.hex)}
            />
          ))}
        </div>
      </fieldset>
    </FormModal>
  );
}

function ThemeOption({
  label,
  checked,
  onSelect,
  classroom,
  badge,
}: {
  label: string;
  checked: boolean;
  onSelect: () => void;
  classroom: Classroom;
  badge?: ReactNode;
}) {
  return (
    <label className="group cursor-pointer text-center">
      <input type="radio" name="banner-drawing" checked={checked} onChange={onSelect} className="peer sr-only" />
      <ClassBanner
        classroom={classroom}
        variant="card"
        className={cn(
          "h-14 rounded-lg ring-offset-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand/60",
          checked ? "ring-3 ring-brand" : "group-hover:opacity-90",
        )}
      >
        {badge && (
          <span className="absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-black/25 text-white">
            {badge}
          </span>
        )}
      </ClassBanner>
      <span className={cn("mt-1 block truncate text-xs", checked ? "font-medium text-ink" : "text-ink-muted")}>
        {label}
      </span>
    </label>
  );
}

function ColorOption({
  label,
  hex,
  checked,
  onSelect,
  icon,
}: {
  label: string;
  hex: string;
  checked: boolean;
  onSelect: () => void;
  icon?: ReactNode;
}) {
  return (
    <label className="cursor-pointer" title={label}>
      <input type="radio" name="banner-color" checked={checked} onChange={onSelect} aria-label={label} className="peer sr-only" />
      <span
        className={cn(
          "grid size-9 place-items-center rounded-full text-white ring-offset-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand/60 hover:scale-105",
          checked && "ring-3 ring-ink/70",
        )}
        style={{ backgroundColor: hex }}
      >
        {checked ? <Check className="size-4" strokeWidth={3} aria-hidden /> : icon}
      </span>
    </label>
  );
}
