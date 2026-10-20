import type { Meta, StoryObj } from '@storybook/react-vite'
import type { CSSProperties, ReactNode } from 'react'
import base from '../tokens/base.json'
import effects from '../tokens/effects.json'
import semantic from '../tokens/semantic.json'

// Built straight from the DTCG sources, so this page follows the tokens.

interface Token {
  path: string[]
  type: string
  cssVar: string
  value: unknown
}

type Node = { [key: string]: unknown }

function flatten(node: Node, path: string[] = [], inheritedType = ''): Token[] {
  const type = typeof node.$type === 'string' ? node.$type : inheritedType
  if ('$value' in node) return [{ path, type, cssVar: `--ws-${path.join('-')}`, value: node.$value }]
  return Object.entries(node)
    .filter(([key]) => !key.startsWith('$'))
    .flatMap(([key, child]) => flatten(child as Node, [...path, key], type))
}

const groups: Array<{ title: string; tokens: Token[] }> = [
  { title: 'Semantic colours', tokens: flatten(semantic as Node) },
  { title: 'Base colours', tokens: flatten((base as Node).color as Node, ['color'], 'color') },
  { title: 'Space', tokens: flatten((base as Node).space as Node, ['space'], 'dimension') },
  { title: 'Radius', tokens: flatten((base as Node).radius as Node, ['radius'], 'dimension') },
  { title: 'Typography', tokens: flatten((base as Node).font as Node, ['font']) },
  { title: 'Motion', tokens: flatten((base as Node).duration as Node, ['duration'], 'duration') },
  { title: 'Effects', tokens: flatten(effects as Node) },
]

function describe(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.join(', ')
  const v = value as Record<string, unknown>
  if ('hex' in v) return String(v.hex)
  if ('value' in v && 'unit' in v) return `${v.value}${v.unit}`
  return 'composite'
}

function Preview({ token }: { token: Token }): ReactNode {
  const v = `var(${token.cssVar})`
  const box: CSSProperties = {
    display: 'inline-block',
    width: 48,
    height: 32,
    borderRadius: 6,
    border: '1px solid var(--ws-border-subtle)',
  }
  switch (token.type) {
    case 'color':
      return <span style={{ ...box, background: v }} />
    case 'dimension':
      return token.path[0] === 'radius' ? (
        <span style={{ ...box, borderRadius: v, background: 'var(--ws-bg-raised)' }} />
      ) : token.path[1] === 'size' ? (
        <span style={{ fontSize: v }}>Aa</span>
      ) : (
        <span style={{ display: 'inline-block', width: v, height: 12, background: 'var(--ws-accent-secondary)', borderRadius: 2 }} />
      )
    case 'fontFamily':
      return <span style={{ fontFamily: v }}>We Sang 0123</span>
    case 'duration':
      return <span style={{ color: 'var(--ws-text-muted)' }}>⏱</span>
    case 'fontWeight':
      return <span style={{ fontWeight: v }}>We Sang</span>
    case 'shadow':
      return <span style={{ ...box, background: 'var(--ws-bg-raised)', boxShadow: v }} />
    default:
      return null
  }
}

function TokensPage() {
  return (
    <div style={{ display: 'grid', gap: 32, width: 'min(820px, 92vw)' }}>
      {groups.map((group) => (
        <section key={group.title}>
          <h2 style={{ margin: '0 0 12px', fontSize: 'var(--ws-font-size-lg)' }}>{group.title}</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--ws-font-size-sm)' }}>
            <tbody>
              {group.tokens.map((token) => (
                <tr key={token.cssVar} style={{ borderTop: '1px solid var(--ws-border-subtle)' }}>
                  <td style={{ padding: '8px 12px 8px 0', width: 120 }}>
                    <Preview token={token} />
                  </td>
                  <td style={{ padding: 8 }}>
                    <code>{token.cssVar}</code>
                  </td>
                  <td style={{ padding: 8, color: 'var(--ws-text-muted)' }}>{describe(token.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}

const meta = {
  title: 'Foundations/Tokens',
  parameters: { layout: 'padded' },
} satisfies Meta

export default meta

export const AllTokens: StoryObj = { render: () => <TokensPage /> }
