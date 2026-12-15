import shiki from "./shiki-themes.json" with { type: "json" }
import originals from "./theme-defaults.json" with { type: "json" }

type Seed = (typeof shiki.themes)[number]
type Palette = Readonly<Record<string, string>>
const channel = (hex: string, i: number) => Number.parseInt(hex.slice(i, i + 2), 16)

const blend = (base: string, ink: string, amount: number) => "#" + [1, 3, 5].map((i) =>
  Math.round(channel(base, i) * (1 - amount) + channel(ink, i) * amount).toString(16).padStart(2, "0"),
).join("")

const luminance = (color: string) => [1, 3, 5].reduce((total, i, index) => {
  const c = channel(color, i) / 255
  const linear = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  return total + linear * ([0.2126, 0.7152, 0.0722][index] ?? 0)
}, 0)

const readable = (bg: string, ink: string, edge: string, minimum: number) => {
  const a = luminance(bg) + 0.05
  for (let step = 0; step < 20; step++) {
    const result = blend(ink, edge, step / 20)
    const b = luminance(result) + 0.05
    if (Math.max(a / b, b / a) >= minimum) return result
  }
  return edge
}

const surfaces = (bg: string, fg: string, accent: string) => {
  const tint = (amount: number) => blend(bg, fg, amount)
  return {
    background: bg, foreground: fg, "muted-foreground": tint(0.8), subtle: tint(0.7),
    popover: tint(0.045), "popover-foreground": fg, primary: fg, "primary-foreground": bg,
    secondary: tint(0.12), "secondary-foreground": fg, muted: tint(0.08),
    wash: tint(0.035), "row-hover": tint(0.07), border: tint(0.15), input: tint(0.24),
    accent, "accent-foreground": luminance(accent) > 0.18 ? "#000000" : "#ffffff",
    ring: accent, bubble: tint(0.06), "bubble-mine": blend(bg, accent, 0.1),
    composer: tint(0.07), claude: accent, shot: "#ffffff", overlay: "#000000a8",
    "stand-filed": tint(0.76), "stand-waiting": tint(0.9), "stand-answered": accent,
    "pr-draft": tint(0.76),
  }
}

const changes = (bg: string, dark: boolean, accent: string) => {
  const add = dark ? "#65d590" : "#147440"
  const del = dark ? "#ff818a" : "#b31d38"
  return {
    "sign-add": add, "sign-del": del, destructive: del, success: add,
    "line-add": add + "1c", "line-del": del + "1c", "line-selected": accent + "30",
    "row-add": blend(bg, add, 0.11), "row-del": blend(bg, del, 0.11),
    "row-selected": blend(bg, accent, 0.19), "scope-add": blend(bg, add, 0.11),
    "scope-add-hover": blend(bg, add, 0.21), "scope-shadow": dark ? "#000000bb" : "#00000033",
    "pr-open": add, "pr-closed": del, "pr-merged": dark ? "#ba9afa" : "#7645be",
    "stand-asked": dark ? "#ffbe54" : "#925400", "stand-settled": add,
  }
}

const palette = (theme: Seed) => {
  const { background: bg, colors, type } = theme
  const edge = type === "dark" ? "#ffffff" : "#000000"
  const fg = readable(bg, theme.foreground, edge, 5)
  const accent = readable(bg, theme.accent, colors["tk-function"], 3)
  return {
    ...surfaces(bg, fg, accent),
    ...changes(bg, type === "dark", accent),
    ...colors,
  } satisfies Record<keyof typeof originals.warm, string>
}

const builtins = Object.entries(originals).map(([id, colors]) => ({
  id, name: id.charAt(0).toUpperCase() + id.slice(1), type: id === "light" ? "light" : "dark",
  source: "adiff", colors: { ...colors, "tk-type": colors["tk-function"] }, italic: [] as string[],
}))

const entries = [...builtins, ...shiki.themes.map((theme) => ({
  id: theme.id, name: theme.name, type: theme.type, source: "Shiki", colors: palette(theme), italic: theme.italic,
}))]

export const catalog = entries.map(({ id, name, type, source }) => ({ id, name, type, source }))
export const presets: Readonly<Record<string, Palette>> = Object.fromEntries(entries.map(({ id, colors, italic }) => {
  const styles = Object.keys(colors).filter(key => key.startsWith("tk-"))
    .map(key => [key + "-italic", italic.includes(key) ? "on" : "off"])
  return [id, { ...colors, ...Object.fromEntries(styles) }]
}))
