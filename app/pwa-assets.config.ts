import { defineConfig, minimal2023Preset as base } from '@vite-pwa/assets-generator/config'

/** The brand orange fills the padding of the maskable and Apple icons, so no white frame shows around the mark. */
const brand = '#d9480f'

export default defineConfig({
  preset: {
    ...base,
    maskable: { ...base.maskable, resizeOptions: { ...base.maskable.resizeOptions, background: brand } },
    apple: { ...base.apple, resizeOptions: { ...base.apple.resizeOptions, background: brand } },
  },
  images: ['public/icon.svg'],
})
