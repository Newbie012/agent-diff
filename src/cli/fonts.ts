import { execFile } from "node:child_process"
import { Effect } from "effect"

const TIMEOUT_MS = 5000

const command = (): readonly [string, ReadonlyArray<string>] => {
  if (process.platform === "darwin") {
    const families = "ObjC.import('AppKit'); ObjC.deepUnwrap($.NSFontManager.sharedFontManager.availableFontFamilies).join('\\n')"
    return ["/usr/bin/osascript", ["-l", "JavaScript", "-e", families]]
  }
  if (process.platform === "win32")
    return ["powershell.exe", ["-NoProfile", "-Command", "Add-Type -AssemblyName System.Drawing; [Drawing.FontFamily]::Families.Name"]]
  return ["fc-list", ["--format=%{family[0]}\\n"]]
}

const installed = () => {
  const [bin, args] = command()
  return Effect.callback<string>((resume) => {
    const child = execFile(bin, args, { timeout: TIMEOUT_MS }, (error, stdout) => {
      resume(Effect.succeed(error ? "" : stdout))
    })
    return Effect.sync(() => void child.kill())
  })
}

export const fontFamilies = Effect.fn("Cli.fontFamilies")(function* () {
  const output = yield* installed()
  const families = output.split(/\r?\n/).map((name) => name.trim()).filter(Boolean)
  return [...new Set(["Geist", "Geist Mono", ...families])].toSorted((left, right) => left.localeCompare(right))
})
