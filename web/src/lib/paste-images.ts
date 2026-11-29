import { uploadImage } from './decks.functions.ts'

const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const

type ImageType = (typeof TYPES)[number]

const isImageType = (type: string): type is ImageType => (TYPES as readonly string[]).includes(type)

const toBase64 = async (file: Blob) => {
  const bytes = new Uint8Array(await file.arrayBuffer())

  return btoa(Array.from(bytes, (byte) => String.fromCodePoint(byte)).join(''))
}

const getPastedImages = (data: DataTransfer | null) =>
  [...(data?.items ?? [])]
    .filter((item) => item.kind === 'file' && isImageType(item.type))
    .flatMap((item) => item.getAsFile() ?? [])

const uploadPasted = async (deck: string, file: File) => {
  const type = isImageType(file.type) ? file.type : 'image/png'
  const { path } = await uploadImage({ data: { deck, type, data: await toBase64(file) } })

  return path
}

const toImageToken = (path: string) => `![screenshot](${path})`

export { getPastedImages, toImageToken, uploadPasted }
