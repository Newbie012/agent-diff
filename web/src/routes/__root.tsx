import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { NewBuildNotice } from '@/components/new-build-notice'
import { ToastProvider } from '@/components/ui/toast'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CodeSizeVar } from '@/hooks/use-code-size'
import { KeyReveal } from '@/hooks/use-key-reveal'
import { RESTORE_SCRIPT } from '@/lib/restore-cover'
import { THEME_SCRIPT } from '@/lib/theme'

import appCss from '@/index.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      // oxlint-disable-next-line unicorn/text-encoding-identifier-case -- HTML's canonical spelling
      { charSet: 'utf-8' },
      /* The page reaches under the status bar and the home indicator and keeps clear of them
         itself (`safe-page`, `phone-bar`), so a phone's insets are real numbers, not 0. */
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
      { title: 'adiff' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
    ],
    /* The stored theme goes on <html> before the body paints, so a reload never flashes warm; a
       review that kept its place stays hidden until it is back. */
    scripts: [{ children: THEME_SCRIPT }, { children: RESTORE_SCRIPT }],
  }),
  shellComponent: RootDocument,
  component: Outlet,
})

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // The head scripts set data-theme and data-restoring before React hydrates.
    <html lang='en' suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>

      <body>
        <TooltipProvider>
          <ToastProvider>
            {children}
            <NewBuildNotice />
            <KeyReveal />
            <CodeSizeVar />
          </ToastProvider>
        </TooltipProvider>
        <Scripts />
      </body>
    </html>
  )
}
