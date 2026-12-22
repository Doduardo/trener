import { defineConfig, minimal2023Preset as base } from '@vite-pwa/assets-generator/config'

/** The deep brand colour fills the padding of the maskable and Apple icons, so no white frame shows around the mark. */
const brand = '#1d1b18'

export default defineConfig({
  preset: {
    ...base,
    // The source already has its own breathing room, so the mark is not shrunk again for the phone's home screen.
    // iOS rounds the corners itself; Android's maskable icon keeps a little padding for its circle and squircle masks.
    maskable: { ...base.maskable, padding: 0.12, resizeOptions: { ...base.maskable.resizeOptions, background: brand } },
    apple: { ...base.apple, padding: 0, resizeOptions: { ...base.apple.resizeOptions, background: brand } },
  },
  images: ['public/icon.svg'],
})
