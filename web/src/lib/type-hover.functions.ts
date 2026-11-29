import { createServerFn } from '@tanstack/react-start'

import { typeHoverSchema } from '@/lib/type-hover'
import { getTypeHover } from '@/lib/type-hover.server'

export const loadTypeHover = createServerFn({ method: 'GET' })
  .validator(typeHoverSchema)
  .handler(({ data }) => getTypeHover(data))
