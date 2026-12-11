import { defineConfig, minimal2023Preset as base } from '@vite-pwa/assets-generator/config'

/** The deep brand colour fills the padding of the maskable and Apple icons, so no white frame shows around the mark. */
const brand = '#0b0b0c'

export default defineConfig({
  preset: {
    ...base,
    maskable: { ...base.maskable, resizeOptions: { ...base.maskable.resizeOptions, background: brand } },
    apple: { ...base.apple, resizeOptions: { ...base.apple.resizeOptions, background: brand } },
  },
  images: ['public/icon.svg'],
})
