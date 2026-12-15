// Unpack npm pack @shikijs/themes@4.6.1, then run node scripts/import-shiki.mjs <unpacked package>.
import { readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const source = resolve(process.argv[2])
const load = (name) => import(pathToFileURL(resolve(source, "dist", name + ".mjs")).href)
const { themeNames } = await load("index")
const scopes = {
  keyword: ["keyword", "keyword.control", "storage.type", "storage"],
  comment: ["comment", "comment.line", "punctuation.definition.comment"],
  string: ["string", "string.quoted", "string.quoted.double"],
  number: ["constant.numeric", "constant.language", "constant"],
  function: ["entity.name.function", "support.function", "variable.function", "entity.name"],
  type: ["entity.name.type", "entity.name.class", "support.type", "support.class", "storage.type"],
  attr: ["entity.other.attribute-name", "variable.other.property", "variable.parameter", "variable"],
  punct: ["punctuation", "punctuation.separator", "punctuation.definition", "delimiter"],
}

const hex = (color) => {
  if (!/^#[a-f0-9]{3,8}$/i.test(color)) throw new Error("Invalid theme colour " + color)
  const full = color.length < 6 ? color.slice(1, 4).split("").map((x) => x+x).join("") : color.slice(1,7)
  return "#" + full.toLowerCase()
}

const tokensOf = (theme) => {
  const map = new Map()
  for (const rule of theme.tokenColors) {
    for (const scope of String(rule.scope ?? "").split(",")) {
      const key = scope.trim()
      map.set(key, { ...map.get(key), ...rule.settings })
    }
  }
  return map
}

const readSyntax = (map, foreground) => {
  const colors = {}
  const italic = []
  for (const [name, choices] of Object.entries(scopes)) {
    const rules = choices.map(key => map.get(key)).filter(Boolean)
    colors["tk-" + name] = hex(rules.find(rule => rule.foreground)?.foreground ?? foreground)
    if (rules[0]?.fontStyle?.includes("italic")) italic.push("tk-" + name)
  }
  return { colors, italic }
}

const extract = (id, theme) => {
  const { colors, displayName: name, type } = theme
  const map = tokensOf(theme)
  const background = hex(colors["editor.background"])
  const foreground = hex(colors["editor.foreground"] ?? map.get("")?.foreground ?? colors.foreground ?? (type === "dark" ? "#dedede" : "#242426"))
  const syntax = readSyntax(map, foreground)
  const accent = hex(colors["textLink.foreground"] ?? colors.focusBorder ?? syntax.colors["tk-function"])
  return { id, name, type, background, foreground, accent, ...syntax }
}

const entries = await Promise.all(themeNames.map(async (id) => extract(id, (await load(id)).default)))
const license = await readFile(resolve(source, "LICENSE"), "utf8")
const { version } = JSON.parse(await readFile(resolve(source, "package.json"), "utf8"))
await writeFile("shiki-themes.json", '{"themes":[\n' + entries.map(entry => "  " + JSON.stringify(entry)).join(",\n") + "\n]}\n")
await writeFile("web/public/shiki-license.txt", "@shikijs/themes " + version + " — https://github.com/shikijs/shiki\n\n" + license)
