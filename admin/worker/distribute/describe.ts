import { extractBody, renderDescription, settingsFromRows } from '@wesang/shared'
import { loadItem } from '../items.ts'

/**
 * A song's text rendered with the description template for one platform: the
 * song's links minus the platform's own place. Used before every upload and update.
 */
export async function describe(db: D1Database, input: { itemId: string | null; title: string; body: string; platform: string }): Promise<string> {
  const [settingRows, platformRows] = await db.batch<{ key: string; value: string } | { id: string; label: string }>([
    db.prepare('SELECT key, value FROM settings'),
    db.prepare('SELECT id, label FROM platforms'),
  ])
  const settings = settingsFromRows(settingRows.results as Array<{ key: string; value: string }>)
  const item = input.itemId ? await loadItem(db, input.itemId) : null
  return renderDescription({
    template: settings.descriptionTemplate,
    linkLine: settings.descriptionLinkLine,
    title: input.title,
    body: input.body,
    links: item?.links ?? [],
    labels: Object.fromEntries((platformRows.results as Array<{ id: string; label: string }>).map((row) => [row.id, row.label])),
    target: input.platform,
  })
}

/** The reverse: the song's own text inside a description read back from a platform (template lines and the song's link lines removed). */
export async function bodyFrom(db: D1Database, input: { itemId: string; title: string; description: string }): Promise<string> {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  const settings = settingsFromRows(results)
  const item = await loadItem(db, input.itemId)
  return extractBody(input.description, {
    template: settings.descriptionTemplate,
    linkLine: settings.descriptionLinkLine,
    title: input.title,
    links: item?.links ?? [],
  })
}
