import { Toast } from '@base-ui/react/toast'
import type { ReactNode } from 'react'

const ToastList = () => {
  const { toasts } = Toast.useToastManager()

  return toasts.map((toast) => (
    <Toast.Root
      className='flex pop-toast items-center gap-3 rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md'
      key={toast.id}
      toast={toast}
    >
      <div className='grid'>
        <Toast.Title />
        <Toast.Description className='text-xs text-muted-foreground' />
      </div>
      {toast.actionProps === undefined ? null : (
        <Toast.Action className='-me-1 h-7 press rounded-md bg-secondary px-2.5 text-sm font-medium text-foreground' />
      )}
    </Toast.Root>
  ))
}

const ToastProvider = ({ children }: { children: ReactNode }) => (
  <Toast.Provider>
    {children}
    <Toast.Portal>
      <Toast.Viewport className='fixed inset-s-1/2 toast-spot z-50 grid w-max -translate-x-1/2 gap-2'>
        <ToastList />
      </Toast.Viewport>
    </Toast.Portal>
  </Toast.Provider>
)

const useToast = () => Toast.useToastManager()

export { ToastProvider, useToast }
