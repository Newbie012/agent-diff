import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import type { ReviewPrefs } from '@/lib/review-prefs-store'
import { holdsQuery } from '@/lib/settings-catalog'

import type { ReviewState } from './review-state'
import { SettingCard } from './settings-parts'

type KeyRow = readonly [readonly string[], string]

const KEY_GROUPS: readonly { title: string; rows: readonly KeyRow[] }[] = [
  {
    title: 'Move',
    rows: [
      [['j', 'k'], 'Move'],
      [[']', '['], 'Next and previous file'],
      [['}', '{'], 'Next and previous change'],
      [['g', 'G'], 'First and last line'],
      [['n', 'N'], 'Next and previous comment'],
      [['Tab'], 'Between the files and the diff'],
    ],
  },
  {
    title: 'Comment',
    rows: [
      [['v', 'V'], 'Select, select the change'],
      [['c'], 'Comment'],
      [['ctrl', 's'], 'Send'],
      [['C'], 'Send the notes you hold'],
      [['a'], 'Review panel'],
      [['T'], 'Every thread that needs you, or the diff'],
      [['D'], 'Settle what is read'],
    ],
  },
  {
    title: 'Files',
    rows: [
      [['m'], 'Reviewed'],
      [['M'], 'Reviewed, and the next file'],
      [['f'], 'Hide read files'],
      [['s'], 'Layers or file tree'],
      [['h', 'l'], 'Close and open a layer'],
      [['L'], 'Ask for a new order'],
    ],
  },
  {
    title: 'View',
    rows: [
      [['w'], 'Wrap long lines'],
      [['+', '-'], 'More or less context'],
      [['F'], 'Whole file'],
      [['r'], 'Since review or full diff'],
      [['l'], 'Open the fold'],
      [['h'], "Fold another layer's lines back"],
      [['S'], 'Pin the scope'],
      [['I'], 'Layer notes'],
      [['O'], "Other layers' lines in place"],
      [['Q'], 'Quiet read blocks'],
      [['e'], 'Open the line in your editor'],
    ],
  },
  {
    title: 'Branch',
    rows: [
      [['b'], 'Base to compare against'],
      [['p'], 'Pull request'],
      [['/'], 'Search this branch'],
      [[','], 'Settings'],
      [['?'], 'Keys'],
      [['Esc'], 'Back'],
    ],
  },
]

/** Whether the setting a key flips is on now, for the keys that flip one. */
const getKeyState = (key: string, prefs: ReviewPrefs, state: ReviewState) =>
  new Map<string, boolean>([
    ['w', state.isWrapped],
    ['f', state.isHidingReviewed],
    ['S', prefs.isScoped],
    ['I', prefs.isNoted],
    ['O', prefs.isOthersShown],
    ['Q', prefs.isReadDimmed],
  ]).get(key)

const KeyLine = ({ row, state }: { row: KeyRow; state: ReviewState }) => {
  const prefs = useReviewPrefs()
  const [keys, label] = row
  const isOn = keys.length === 1 ? getKeyState(keys[0] ?? '', prefs, state) : undefined

  return (
    <div className='flex h-9.5 items-center gap-4 border-b border-border px-3.5 last:border-b-0'>
      <span className='min-w-0 flex-1 text-ui text-foreground'>{label}</span>
      {isOn === undefined ? null : (
        <span className={isOn ? 'text-2xs text-sign-add' : 'text-2xs text-subtle'}>
          {isOn ? 'on' : 'off'}
        </span>
      )}
      <KbdGroup>
        {keys.map((key) => (
          <Kbd key={key}>{key}</Kbd>
        ))}
      </KbdGroup>
    </div>
  )
}

/** The keys whose action holds what the reader typed in the sheet's search. */
const getFoundKeys = (query: string) =>
  KEY_GROUPS.flatMap((group) => group.rows).filter(([, label]) => holdsQuery(label, query))

const KeyCard = ({
  title,
  rows,
  state,
}: {
  title: string
  rows: readonly KeyRow[]
  state: ReviewState
}) => (
  <SettingCard title={title}>
    {rows.map((row) => (
      <KeyLine key={row[0].join(' ')} row={row} state={state} />
    ))}
  </SettingCard>
)

const byTitle = (title: string) => KEY_GROUPS.find((group) => group.title === title)?.rows ?? []

/** Every key of the review, in the groups the terminal's key sheet uses, in two columns. */
const KeysSettings = ({ state }: { state: ReviewState }) => (
  <div className='grid items-start gap-6 md:grid-cols-2'>
    <div className='flex flex-col gap-6'>
      {['Move', 'Comment', 'Branch'].map((title) => (
        <KeyCard key={title} rows={byTitle(title)} state={state} title={title} />
      ))}
    </div>
    <div className='flex flex-col gap-6'>
      {['Files', 'View'].map((title) => (
        <KeyCard key={title} rows={byTitle(title)} state={state} title={title} />
      ))}
    </div>
  </div>
)

export { getFoundKeys, KeyCard, KeysSettings }
