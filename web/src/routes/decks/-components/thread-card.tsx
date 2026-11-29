import { useIsPhone } from '@/hooks/use-is-phone'

import { OpenThread, SettledThread } from './line-thread'
import type { LineThreadProps } from './line-thread'
import { PhoneThread } from './phone-thread'
import { RoomEnter } from './room'

const getThreadLook = (props: LineThreadProps, isPhone: boolean) => {
  if (props.thread.root.resolved === true) {
    return <SettledThread {...props} />
  }

  return isPhone ? <PhoneThread {...props} /> : <OpenThread {...props} />
}

/** A thread under its lines: the full card on a desktop, one tap target that opens a sheet on a phone. */
const LineThread = (props: LineThreadProps) => {
  const isPhone = useIsPhone()

  return (
    <RoomEnter
      isNew={props.actions.isNew(props.thread.root)}
      onEntered={() => {
        props.actions.markKnown([props.thread.root, ...props.thread.replies])
      }}
    >
      {getThreadLook(props, isPhone)}
    </RoomEnter>
  )
}

export { LineThread }
export type { ThreadActions } from './line-thread'
export type { SettledHere } from './thread-head'
