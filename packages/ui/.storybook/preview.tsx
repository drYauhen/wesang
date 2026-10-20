import type { Preview } from '@storybook/react-vite'
import { themes } from 'storybook/theming'
import '../dist/tokens.css'
import './preview.css'

const preview: Preview = {
  // A Docs page (props table, all stories) for every component.
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    controls: { expanded: true },
    // Fail visibly on accessibility violations in the a11y panel.
    a11y: { test: 'error' },
    backgrounds: { disable: true },
    docs: { theme: themes.dark },
  },
}

export default preview
