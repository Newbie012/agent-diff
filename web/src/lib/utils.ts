import { createCn } from 'cn/config'

/**
 * Class merging that knows the page's own font sizes (`text-ui`, `text-2xs` in index.css), so it
 * never mistakes one for a text colour and drops it next to `text-foreground`.
 */
const cn = createCn({
  extend: { classGroups: { 'font-size': [{ text: ['ui', '2xs'] }] } },
})

export { cn }
