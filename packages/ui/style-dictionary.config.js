// DTCG tokens (src/tokens/**/*.json) -> CSS custom properties (dist/tokens.css).
export default {
  usesDtcg: true,
  source: ['src/tokens/**/*.json'],
  platforms: {
    css: {
      transformGroup: 'css',
      prefix: 'ws',
      buildPath: 'dist/',
      files: [
        {
          destination: 'tokens.css',
          format: 'css/variables',
          options: { outputReferences: true },
        },
      ],
    },
  },
}
