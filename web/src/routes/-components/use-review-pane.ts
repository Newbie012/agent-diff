import type { RefObject } from 'react'

import { useToast } from '@/components/ui/toast'

import { turnPage } from './threads-state'
import { useReviewActs } from './use-review-acts'
import { useReviewComments } from './use-review-comments'
import { useReviewKeys } from './use-review-keys'
import { useReviewModel } from './use-review-model'
import type { ReviewPaneProps } from './use-review-model'
import { useShownFile } from './use-shown-file'
import { useReadOnShown, useThreadJump } from './use-shown-threads'
import { useTypeJump } from './use-type-jump'

type Comments = ReturnType<typeof useReviewComments>
type Root = Parameters<Comments['actions']['handleResolve']>[0]

/**
 * Settling or answering a thread, from its card in the diff, the panel or a phone sheet, shows in
 * the panel's lists at once, not only on the card, until adiff's answer replaces the guess. A
 * settle says so in a toast that can take it back, wherever it was pressed.
 */
const useThreadEchoes = (comments: Comments, acts: ReturnType<typeof useReviewActs>) => {
  const toast = useToast()

  const resolve = (root: Root, resolved: boolean) =>
    acts.echoResolve(root.id, resolved, () => comments.actions.handleResolve(root, resolved))

  return {
    ...comments,
    actions: {
      ...comments.actions,
      handleResolve: async (root: Root, resolved: boolean) => {
        if (resolved) {
          toast.add({
            title: 'Settled',
            actionProps: {
              children: 'Undo',
              onClick: () => {
                void resolve(root, false)
              },
            },
          })
        }

        await resolve(root, resolved)
      },
      // The reply reads as sent in the panel's lists until the review read after it shows it.
      handleReply: async (root: Root, body: string) => {
        const sending = comments.sendReply(root, body)

        void acts.echoReply(root.id, body, async () => {
          const { read } = await sending

          await read
        })

        const { isSent } = await sending

        return isSent
      },
    },
  }
}

/** The threads as the reviewer sees them: a settle or a reply shows at once, before adiff answers. */
type Acts = ReturnType<typeof useReviewActs>

const echoOf = (acts: Acts, threads: Parameters<Acts['shown']>[0]['threads']) =>
  acts.shown({ threads, remarks: [], drafts: [] }).threads

const useReviewPane = (props: ReviewPaneProps, paneRef: RefObject<HTMLElement | null>) => {
  const { place, block, state, setState } = props

  const comments = useReviewComments({
    place,
    block,
    state,
    isTheirs: props.extras.pull?.theirs === true,
    refresh: props.refresh,
  })

  const model = useReviewModel({ ...props, live: comments.live })
  const acts = useReviewActs({ place, branch: block.branch }, props.refresh)

  const shown = useShownFile({ props, model, comments })
  const { file, selection, threadRows, settledRows, shownThreads } = shown

  const jump = useTypeJump({
    props,
    shown: file,
    whole: model.files.get(state.selected),
    paneRef,
    onOpen: model.handleOpen,
  })

  useReadOnShown({ threads: block.threads, shown: shownThreads, acts })

  const press = useReviewKeys({
    paneRef,
    rows: model.rows,
    order: model.order,
    hasLayers: model.hasLayers,
    rowsFor: model.rowsFor,
    layerOf: model.layerOf,
    state,
    setState,
    onToggleReviewed: (layer) => {
      void model.toggleReviewed(state.selected, layer)
    },
    onOpenPull: () => {
      const url = props.extras.pull?.url

      if (url !== undefined) {
        window.open(url, '_blank', 'noopener')
      }
    },
    onAskLayers: () => {
      void acts.askLayers(block.layers)
    },
    onSettleRead: () => {
      void acts.settleRead()
    },
    onSendDrafts: () => {
      void acts.sendDrafts()
    },
    onTurn: () => turnPage(state, { threads: echoOf(acts, block.threads), rows: model.rows }),
    onToggleSince: () => {
      const mode = props.sinceView.modeOf(state.selected)

      if (mode !== null) {
        props.sinceView.setMode(mode === 'since' ? 'full' : 'since')
      }
    },
    shown: { worktree: block.worktree, file },
    diff: { rows: file?.rows ?? [], threadRows, settledRows, selection },
  })

  return {
    comments: useThreadEchoes(comments, acts),
    model,
    acts,
    shown: acts.shown({
      threads: block.threads,
      remarks: props.extras.remarks,
      drafts: props.extras.drafts,
    }),
    handleOpen: model.handleOpen,
    threadJump: useThreadJump({ props, rowOf: shown.rowOf, paneRef }),
    press,
    jump,
    file,
    selection,
  }
}

export { useReviewPane }
