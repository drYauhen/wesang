// npm run registry:check — the compatibility registry is complete and consistent:
// every implemented platform has an entry, every limit names an existing source,
// ranges are ordered, dates are real. (The JSON Schema checks the shape in the editor.)

import { DISTRIBUTION_PLATFORMS } from '../src/distribute.ts'
import { PLATFORM_REQUIREMENTS, reviewStatus, type RequirementNumber, type RequirementRange } from '../src/requirements.ts'

const problems: string[] = []
const isNumber = (value: unknown): value is RequirementNumber => typeof value === 'object' && value !== null && 'value' in value && 'source' in value

for (const spec of DISTRIBUTION_PLATFORMS.filter((platform) => platform.status === 'available')) {
  if (!PLATFORM_REQUIREMENTS[spec.id]) problems.push(`${spec.id}: implemented, but not in the registry`)
}

for (const [id, platform] of Object.entries(PLATFORM_REQUIREMENTS)) {
  if (Number.isNaN(Date.parse(platform.verifiedAt))) problems.push(`${id}: verifiedAt "${platform.verifiedAt}" is not a date`)
  const visit = (value: unknown, path: string) => {
    if (Array.isArray(value)) value.forEach((entry, index) => visit(entry, `${path}[${index}]`))
    else if (typeof value === 'object' && value !== null) {
      const source = (value as { source?: unknown }).source
      if (typeof source === 'string' && !platform.sources[source]) problems.push(`${id}.${path}: unknown source "${source}"`)
      const { min, max } = value as RequirementRange
      if (isNumber(min) && isNumber(max) && min.value > max.value) problems.push(`${id}.${path}: min ${min.value} > max ${max.value}`)
      for (const [key, child] of Object.entries(value)) if (key !== 'sources') visit(child, path ? `${path}.${key}` : key)
    }
  }
  visit(platform, '')
  const { dueAt, isDue } = reviewStatus(platform)
  console.log(`${id}: verified ${platform.verifiedAt}, next review ${dueAt}${isDue ? ' — DUE' : ''}`)
}

if (problems.length > 0) {
  console.error(problems.map((problem) => `✖ ${problem}`).join('\n'))
  process.exit(1)
}
console.log('Registry OK')
