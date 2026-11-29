import { Check } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from '@/components/ui/dialog'
import { useLoaded } from '@/hooks/use-loaded'
import { loadReviewBases, setReviewBase } from '@/lib/review.functions'

import { EditorChoice, KeyGroups, ThemeChoice } from './review-key-sheet'
import { LayersSheet } from './review-layers-sheet'
import { MoreActions } from './review-more'
import type { PhoneProps } from './review-phone'
import { PICK_ROW, Quiet, Search } from './review-search'
import type { ReviewPaneProps } from './use-review-model'

type Bases = Awaited<ReturnType<typeof loadReviewBases>>

interface DialogsProps {
  props: ReviewPaneProps
  phone: PhoneProps
  onOpen: (file: string) => void
}

const SHA_LENGTH = 40
const SHORT_SHA = 8

const shortRef = (ref: string) => (ref.length === SHA_LENGTH ? ref.slice(0, SHORT_SHA) : ref)

const BaseRow = ({
  title,
  said,
  isCurrent,
  isFirst = false,
  onPick,
}: {
  title: string
  said: string
  isCurrent: boolean
  isFirst?: boolean
  onPick: () => void
}) => (
  <li>
    <button
      aria-current={isCurrent ? 'true' : undefined}
      className={PICK_ROW}
      data-autofocus={isFirst ? true : undefined}
      onClick={onPick}
      type='button'
    >
      <span className='grid size-5 shrink-0 place-items-center text-success'>
        {isCurrent ? <Check aria-hidden className='size-3.5' /> : null}
      </span>
      <span className='grid min-w-0 gap-0.5'>
        <span className='truncate font-mono text-xs/5 text-foreground'>{title}</span>
        {said === '' ? null : <span className='text-xs text-subtle'>{said}</span>}
      </span>
    </button>
  </li>
)

const isCommit = (ref: string) => /^[\da-f]{7,40}$/u.test(ref)

const BaseHeading = ({ text }: { text: string }) => (
  <li aria-hidden className='px-2 pt-2.5 pb-1 text-2xs font-medium text-subtle'>
    {text}
  </li>
)

const BasePicker = ({ props, onDone }: { props: ReviewPaneProps; onDone: () => void }) => {
  const target = { deck: props.deck, point: props.view.id, branch: props.block.branch }
  const current = props.block.base.label

  const bases: Bases | null = useLoaded(
    () => loadReviewBases({ data: target }),
    `${target.deck}|${target.point}|${target.branch}`,
  )

  const choose = async (ref: string | null) => {
    onDone()
    await setReviewBase({ data: { ...target, ref } })
    await props.refresh(true)
  }

  return (
    <ul className='m-0 grid list-none gap-0.5 p-2'>
      <BaseRow
        isCurrent={false}
        isFirst
        onPick={() => void choose(null)}
        said='The branch it is stacked on'
        title='automatic'
      />
      {bases === null ? <Quiet text='Reading the refs…' /> : null}
      {[
        { title: 'Commits', refs: (bases ?? []).filter((base) => isCommit(base.ref)) },
        { title: 'Branches', refs: (bases ?? []).filter((base) => !isCommit(base.ref)) },
      ].map((group) =>
        group.refs.length === 0 ? null : (
          <Fragment key={group.title}>
            <BaseHeading text={group.title} />
            {group.refs.map((base) => (
              <BaseRow
                isCurrent={base.ref === current}
                key={base.ref}
                onPick={() => void choose(base.ref)}
                said={base.said}
                title={shortRef(base.ref)}
              />
            ))}
          </Fragment>
        ),
      )}
    </ul>
  )
}

const TITLES = {
  base: 'Compare against',
  search: 'Search this branch',
  keys: 'Keys',
  more: 'Actions',
  layers: 'Layers',
} as const

const ReviewDialogs = ({ props, phone, onOpen }: DialogsProps) => {
  const { state, setState } = props
  const [shown, setShown] = useState(state.dialog)
  const popup = useRef<HTMLDivElement | null>(null)

  if (state.dialog !== null && state.dialog !== shown) {
    setShown(state.dialog)
  }

  const close = () => {
    setState({ ...state, dialog: null })
  }

  return (
    <Dialog
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          close()
        }
      }}
      open={state.dialog !== null}
    >
      <DialogContent
        data-review-dialog={shown ?? ''}
        initialFocus={() =>
          popup.current?.querySelector<HTMLElement>('[data-autofocus]') ?? popup.current
        }
        // Closing gives focus back to the review, so its keys go on working where they were.
        finalFocus={() => document.querySelector<HTMLElement>('[data-owns-keys]')}
        ref={popup}
        variant='sheet'
      >
        <DialogHeader title={shown === null ? '' : TITLES[shown]} />
        {shown === 'keys' ? (
          <>
            <DialogBody>
              <KeyGroups />
            </DialogBody>
            <DialogFooter>
              <EditorChoice />
              <span aria-hidden className='mx-2 h-4 w-px bg-border' />
              <ThemeChoice />
            </DialogFooter>
          </>
        ) : null}
        {shown === 'more' ? (
          <DialogBody>
            <MoreActions onPress={phone.handlePress} props={phone} />
          </DialogBody>
        ) : null}
        {shown === 'layers' ? (
          <DialogBody>
            <LayersSheet props={phone} />
          </DialogBody>
        ) : null}
        {shown === 'base' ? (
          <DialogBody>
            <BasePicker onDone={close} props={props} />
          </DialogBody>
        ) : null}
        {shown === 'search' ? (
          <Search
            onOpen={(file) => {
              close()
              onOpen(file)
            }}
            props={props}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export { ReviewDialogs }
