import type { ReactNode } from 'react'
import { Link, Tooltip, TooltipTrigger, VisuallyHidden } from '@wesang/ui'
import {
  formatBytes,
  formatSeconds,
  PLATFORM_REQUIREMENTS,
  reviewStatus,
  type PlatformRequirements,
  type RequirementList,
  type RequirementNumber,
  type RequirementRange,
} from '@wesang/shared'

// Settings → Platforms → Requirements: the compatibility registry, read-only.
// The data is updated by an audit in the repo (registry/platform-requirements.json).

type Show = (value: number) => string

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: 'UTC' })
const px: Show = (value) => `${value} px`
const ratio: Show = (value) => (value >= 1 ? `${Number(value.toFixed(2))}:1` : `1:${Number((1 / value).toFixed(2))}`)

/** One value with its note and a link to where it comes from. */
function Value({ children, entry, platform }: { children: ReactNode; entry: RequirementNumber | RequirementList; platform: PlatformRequirements }) {
  const source = platform.sources[entry.source]
  return (
    <span className="requirement">
      <span>
        {children}
        {source && (
          <TooltipTrigger delay={200}>
            <Link className="requirement-source" href={source.url} aria-label={`Source: ${source.title}`} />
            <Tooltip>{source.title}</Tooltip>
          </TooltipTrigger>
        )}
      </span>
      {entry.note && <span className="requirement-note">{entry.note}</span>}
    </span>
  )
}

function RangeValue({ range, show, platform }: { range?: RequirementRange; show: Show; platform: PlatformRequirements }) {
  if (!range?.min && !range?.max) return <span className="requirement-none">—</span>
  const text = range.min && range.max ? `${show(range.min.value)} – ${show(range.max.value)}` : range.max ? `≤ ${show(range.max.value)}` : `≥ ${show(range.min!.value)}`
  return (
    <Value entry={(range.max ?? range.min)!} platform={platform}>
      {text}
    </Value>
  )
}

const ListValue = ({ list, platform }: { list?: RequirementList; platform: PlatformRequirements }) =>
  list ? (
    <Value entry={list} platform={platform}>
      {list.value.join(', ')}
    </Value>
  ) : (
    <span className="requirement-none">—</span>
  )

const NumberValue = ({ entry, platform, show = String }: { entry?: RequirementNumber; platform: PlatformRequirements; show?: Show }) =>
  entry ? (
    <Value entry={entry} platform={platform}>
      {show(entry.value)}
    </Value>
  ) : (
    <span className="requirement-none">—</span>
  )

const ROWS: Array<{ group: string; label: string; cell: (platform: PlatformRequirements) => ReactNode }> = [
  { group: 'File', label: 'Size', cell: (p) => <RangeValue range={p.video.sizeBytes} show={formatBytes} platform={p} /> },
  { group: 'File', label: 'Containers', cell: (p) => <ListValue list={p.video.containers} platform={p} /> },
  { group: 'File', label: 'Video codecs', cell: (p) => <ListValue list={p.video.videoCodecs} platform={p} /> },
  { group: 'File', label: 'Audio', cell: (p) => <ListValue list={p.video.audio} platform={p} /> },
  { group: 'Length', label: 'Duration', cell: (p) => <RangeValue range={p.video.durationSeconds} show={formatSeconds} platform={p} /> },
  { group: 'Picture', label: 'Width', cell: (p) => <RangeValue range={p.video.width} show={px} platform={p} /> },
  { group: 'Picture', label: 'Height', cell: (p) => <RangeValue range={p.video.height} show={px} platform={p} /> },
  { group: 'Picture', label: 'Aspect ratio', cell: (p) => <RangeValue range={p.video.aspectRatio} show={ratio} platform={p} /> },
  { group: 'Picture', label: 'Frame rate', cell: (p) => <RangeValue range={p.video.frameRate} show={(n) => `${n} fps`} platform={p} /> },
  { group: 'Picture', label: 'Bitrate', cell: (p) => <RangeValue range={p.video.bitrateMbps} show={(n) => `${n} Mbps`} platform={p} /> },
  { group: 'Text', label: 'Title', cell: (p) => <NumberValue entry={p.text.titleChars} platform={p} show={(n) => `${n} characters`} /> },
  {
    group: 'Text',
    label: 'Description / caption',
    cell: (p) =>
      p.text.descriptionBytes ? (
        <NumberValue entry={p.text.descriptionBytes} platform={p} show={(n) => `${n} bytes`} />
      ) : (
        <NumberValue entry={p.text.descriptionChars} platform={p} show={(n) => `${n} characters`} />
      ),
  },
  { group: 'Text', label: 'Tags', cell: (p) => <NumberValue entry={p.text.tagsTotalChars} platform={p} show={(n) => `${n} characters in all`} /> },
  { group: 'Text', label: 'Hashtags', cell: (p) => <NumberValue entry={p.text.hashtags} platform={p} /> },
  { group: 'Text', label: 'Mentions', cell: (p) => <NumberValue entry={p.text.mentions} platform={p} /> },
  { group: 'Publishing', label: 'Posts per day', cell: (p) => <NumberValue entry={p.publishing?.postsPerDay} platform={p} /> },
  { group: 'Publishing', label: 'Uploads per minute', cell: (p) => <NumberValue entry={p.publishing?.uploadsPerMinute} platform={p} /> },
  { group: 'Publishing', label: 'Pending drafts per day', cell: (p) => <NumberValue entry={p.publishing?.pendingDraftsPerDay} platform={p} /> },
  {
    group: 'Rules',
    label: 'Conditions',
    cell: (p) =>
      p.conditions?.length ? (
        <ul className="requirement-items">
          {p.conditions.map((condition) => (
            <li key={condition.when} className="requirement-item">
              <Value entry={{ value: [], source: condition.source }} platform={p}>
                When {condition.when}: {condition.rule}
              </Value>
            </li>
          ))}
        </ul>
      ) : (
        <span className="requirement-none">—</span>
      ),
  },
  {
    group: 'Rules',
    label: 'Notes',
    cell: (p) =>
      p.notes?.length ? (
        <ul className="requirement-items">
          {p.notes.map((note) => (
            <li key={note} className="requirement-item">
              {note}
            </li>
          ))}
        </ul>
      ) : (
        <span className="requirement-none">—</span>
      ),
  },
]

/** The registry as a table: platforms in columns, requirements in rows. */
export function RequirementsTable() {
  const platforms = Object.entries(PLATFORM_REQUIREMENTS)
  return (
    <div className="requirements">
      <p className="editor-hint">
        What each platform accepts, from its official documentation (↗ opens the source). Updated by an audit in the repo
        every {platforms[0]?.[1].reviewEveryMonths ?? 6} months, not here.
      </p>
      <div className="requirements-scroll">
        <table className="requirements-table">
          <thead>
            <tr>
              <th className="requirements-corner" scope="col">
                <VisuallyHidden>Requirement</VisuallyHidden>
              </th>
              {platforms.map(([id, platform]) => {
                const { dueAt, isDue } = reviewStatus(platform)
                return (
                  <th key={id} className="requirements-platform" scope="col">
                    <span className="requirements-platform-name">{platform.label}</span>
                    <span className="requirement-note">verified {day(platform.verifiedAt)}</span>
                    <span className="requirement-note" data-due={isDue ? '' : undefined}>
                      {isDue ? `review due since ${day(dueAt)}` : `next review ${day(dueAt)}`}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row, index) => (
              <tr key={row.label} className="requirements-row" data-group-start={index === 0 || ROWS[index - 1].group !== row.group ? '' : undefined}>
                <th className="requirements-label" scope="row">
                  {(index === 0 || ROWS[index - 1].group !== row.group) && <span className="requirements-group">{row.group}</span>}
                  {row.label}
                </th>
                {platforms.map(([id, platform]) => (
                  <td key={id} className="requirements-cell">
                    {row.cell(platform)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
