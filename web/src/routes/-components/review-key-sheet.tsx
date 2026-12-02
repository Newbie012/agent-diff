import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { EDITOR_NAMES } from '@/lib/editor-link'
import { EDITORS, setReviewPrefs } from '@/lib/review-prefs-store'
import { setTheme, THEME_NAMES, THEMES, useTheme } from '@/lib/theme'

type KeyRow = readonly [readonly string[], string]

const GROUPS: readonly { title: string; rows: readonly KeyRow[] }[] = [
  {
    title: 'Move',
    rows: [
      [['j', 'k'], 'move'],
      [[']', '['], 'next and previous file'],
      [['}', '{'], 'next and previous change'],
      [['g', 'G'], 'first and last line'],
      [['n', 'N'], 'next and previous comment'],
      [['Tab'], 'between the files and the diff'],
    ],
  },
  {
    title: 'Comment',
    rows: [
      [['v', 'V'], 'select, select the change'],
      [['c'], 'comment'],
      [['ctrl', 's'], 'send'],
      [['C'], 'send the notes you hold'],
      [['a'], 'review panel'],
      [['T'], 'every thread that needs you, or the diff'],
      [['D'], 'settle what is read'],
    ],
  },
  {
    title: 'Files',
    rows: [
      [['m'], 'reviewed'],
      [['M'], 'reviewed, and the next file'],
      [['f'], 'hide read files'],
      [['s'], 'layers or file tree'],
      [['h', 'l'], 'close and open a layer'],
      [['L'], 'ask for a new order'],
    ],
  },
  {
    title: 'View',
    rows: [
      [['w'], 'wrap'],
      [['+', '-'], 'more or less context'],
      [['F'], 'whole file'],
      [['r'], 'since review or full diff'],
      [['l'], 'open the fold'],
      [['h'], "fold another layer's lines back"],
      [['S'], 'scope above the diff'],
      [['I'], 'layer notes over the code'],
      [['O'], "other layers' lines in place"],
      [['Q'], 'read blocks drawn quieter'],
      [['e'], 'open the line in your editor'],
    ],
  },
  {
    title: 'Branch',
    rows: [
      [['b'], 'base to compare against'],
      [['p'], 'pull request'],
      [['/'], 'search this branch'],
      [['?'], 'keys'],
      [['Esc'], 'back'],
    ],
  },
]

const KeyLine = ({
  keys,
  label,
  isScoped,
}: {
  keys: readonly string[]
  label: string
  isScoped: boolean
}) => (
  <div className='flex items-center gap-3 py-1'>
    <dt className='flex w-16 shrink-0 justify-end'>
      <KbdGroup>
        {keys.map((key) => (
          <Kbd key={key}>{key}</Kbd>
        ))}
      </KbdGroup>
    </dt>
    <dd className='m-0 min-w-0 text-muted-foreground'>
      {label}
      {keys[0] === 'S' ? (
        <span className='ms-1.5 text-xs text-subtle'>{isScoped ? 'on' : 'off'}</span>
      ) : null}
    </dd>
  </div>
)

const KeyGroups = () => {
  const { isScoped } = useReviewPrefs()

  return (
    <div className='grid gap-x-8 gap-y-4 px-4 py-3 sm:grid-cols-2'>
      {GROUPS.map((group) => (
        <section key={group.title}>
          <h3 className='m-0 mb-1 ps-19 text-xs font-medium text-subtle'>{group.title}</h3>
          <dl className='m-0'>
            {group.rows.map(([keys, label]) => (
              <KeyLine isScoped={isScoped} key={keys.join(' ')} keys={keys} label={label} />
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

const EditorChoice = () => {
  const { editor } = useReviewPrefs()

  return (
    <>
      <span className='me-1'>Open lines in</span>
      {EDITORS.map((name) => (
        <Button
          aria-pressed={editor === name}
          data-editor-choice={name}
          key={name}
          onClick={() => {
            setReviewPrefs({ editor: name })
          }}
          size='xs'
          variant='ghost'
        >
          {EDITOR_NAMES[name]}
        </Button>
      ))}
    </>
  )
}

/** The page's theme, per viewer; see lib/theme.ts. */
const ThemeChoice = () => {
  const theme = useTheme()

  return (
    <span className='inline-flex items-center'>
      <span className='me-2'>Theme</span>
      <fieldset className='relative m-0 grid grid-cols-3 rounded-md border-0 bg-muted p-0.5'>
        <span
          aria-hidden
          className='absolute inset-y-0.5 inset-s-0.5 segment-pill rounded-sm bg-secondary'
          ref={(node) => {
            node?.style.setProperty('--at', String(THEMES.indexOf(theme)))
          }}
        />
        {THEMES.map((name) => (
          <button
            aria-pressed={theme === name}
            className='relative h-5 press px-2 text-xs text-muted-foreground hover:text-foreground aria-pressed:text-foreground'
            data-theme-choice={name}
            key={name}
            onClick={() => {
              setTheme(name)
            }}
            type='button'
          >
            {THEME_NAMES[name]}
          </button>
        ))}
      </fieldset>
    </span>
  )
}

export { EditorChoice, KeyGroups, ThemeChoice }
