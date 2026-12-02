## 0.1.0-alpha.239

### Patch Changes

- fix(page): on a phone every control a finger taps is at least 44px each way, from the base chip and the file rows to the fold buttons, a reply's Cancel and Send, Reorder and Reload.

  fix(page): a file's counts leave out a side with no lines, so a deleted file reads −40, and a layer's intro counts both sides and says "1 file".

  fix(page): a long file name is cut in the middle, so `…alpha.227.md` and `…alpha.232.md` stay apart, and the phone's title always shows "48 of 88".

  fix(page): on an iPhone SE, or with larger text, the phone's diff bar shows Reviewed and Comment as icons, side by side.

  fix(page): the new-version notice sits above the phone's bar, under any open sheet, and has a button that dismisses it.

  fix(page): a branch with no changes says so and offers another base, a link with an empty path opens the start page, and a path that is missing or outside git says so in plain words with Try again.

  fix(page): the folder pinned over the file list names the folder of the first row under it, in the list's own colour and width.

  fix(page): on a phone the open file's row keeps its guide lines and reads like its neighbours, and the diff shows no key cursor.

  fix(page): the phone's header fades in with its screen as the screen slides.

  fix(page): in landscape the phone's sheet and bar keep clear of the notch on each side.
