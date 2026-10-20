import { addons } from 'storybook/manager-api'
import { create } from 'storybook/theming'
import base from '../src/tokens/base.json'

// Storybook's own UI needs literal colours: take them from the token sources.
const { ink, magenta, cyan } = base.color

addons.setConfig({
  theme: create({
    base: 'dark',
    brandTitle: 'We Sang UI',
    brandUrl: 'https://hi.wesang.workers.dev',
    colorPrimary: magenta['500'].$value.hex,
    colorSecondary: cyan['500'].$value.hex,
    appBg: ink['900'].$value.hex,
    appContentBg: ink['900'].$value.hex,
    appPreviewBg: ink['900'].$value.hex,
    barBg: ink['800'].$value.hex,
  }),
})
