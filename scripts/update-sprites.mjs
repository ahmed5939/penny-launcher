// Refresh the bundled display data. Ownership and summon costs still come
// directly from Epic at runtime; this public game-file API supplies names/art.
// Usage: node scripts/update-sprites.mjs [path-to-saved-api-response.json]
import { readFile, writeFile, access } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const sourceUrl = 'https://prod.fn-api.cc/v1/sprites'
const response = process.argv[2]
  ? JSON.parse(await readFile(process.argv[2], 'utf8'))
  : await fetch(sourceUrl).then((r) => {
      if (!r.ok) throw new Error(`Sprite API: ${r.status}`)
      return r.json()
    })

if (response.status !== 200 || !response.data?.length) {
  throw new Error('Expected a non-empty sprite API response')
}

// Ownership is read per seasonal module. Advancing the current season before
// its module is configured would show every new sprite as missing.
const toSeason = (value) => value.toLowerCase().replace(/^ch/, 'c')
const currentSeason = response.data.find((s) => s.currentSeason)?.season
if (!currentSeason) throw new Error('The sprite API marked no season as current')
const modulesSource = await readFile(path.resolve('src/config/fortnite/sprite-modules.ts'), 'utf8')
const configuredSeasons = [...modulesSource.matchAll(/season: '([a-z0-9]+)'/g)].map((m) => m[1])
if (!configuredSeasons.includes(toSeason(currentSeason))) {
  throw new Error(`Season ${toSeason(currentSeason)} has no module in src/config/fortnite/sprite-modules.ts; add its Magpie module id first`)
}

const dataPath = path.resolve('src/data/sprites.json')
const previous = JSON.parse(await readFile(dataPath, 'utf8'))
const families = {}
const downloads = []
const normalize = (value) => ({
  a: 'base', base: 'base', galactic: 'galaxy',
  liquidgold: 'gold', jeweled: 'fortune',
  loothacker: 'hacker',
}[value.toLowerCase()] ?? value.toLowerCase())

for (const sprite of response.data) {
  // Disabled past seasons remain collectible history. A disabled current
  // variant may be unreleased and must not inflate the completion total.
  const variants = sprite.variants.filter((v) => !sprite.currentSeason || v.enabled)
  if (!variants.length) continue
  const oldKey = Object.keys(previous.families).find(
    (key) => key.replace(/Sprite$/, '') === sprite.mappingId.replace(/Sprite$/, '')
  )
  const old = previous.families[oldKey]
  // Keep Penny's existing family keys stable for saved history snapshots.
  const family = oldKey ?? sprite.mappingId
  if (!/^[A-Za-z0-9]+$/.test(family)) throw new Error(`Invalid family: ${family}`)
  const aliases = [...new Set([
    ...(old?.aliases ?? []), sprite.mappingId,
    ...variants.map((v) => v.mappingId.replace(/_(?:Variant|Variation)_.+$/, '')),
  ])].filter((alias) => alias !== family)
  const known = {
    name: sprite.name.replace(/ Sprite$/, ''),
    rarity: sprite.rarity.value,
    season: sprite.season.toLowerCase().replace(/^ch/, 'c'),
    ability: sprite.description?.trim() || null,
    ...(aliases.length ? { aliases } : {}),
    icons: {},
    relicIds: {},
  }
  for (const entry of variants) {
    const variant = normalize(entry.variant)
    if (!/^[a-z0-9]+$/.test(variant)) throw new Error(`Invalid variant: ${family} ${entry.variant}`)
    const filename = old?.icons[variant] ?? `${family.toLowerCase()}_${variant}.webp`
    known.icons[variant] = filename
    known.relicIds[variant] = entry.mappingId
    const target = path.resolve('assets/images/sprites', filename)
    try {
      await access(target)
    } catch {
      const url = new URL(entry.images.icon)
      if (url.origin !== 'https://cdn.fn-api.cc') throw new Error(`Unexpected art host: ${url.origin}`)
      downloads.push({ url, target })
    }
  }
  families[family] = known
}

// A small pool avoids flooding the art CDN. Only explicit sprite image URLs
// are fetched; no third-party pages or page asset bundles are loaded.
let completed = 0
await Promise.all(Array.from({ length: 4 }, async () => {
  while (downloads.length) {
    const { url, target } = downloads.shift()
    const result = await fetch(url)
    if (!result.ok) throw new Error(`Sprite art ${url}: ${result.status}`)
    await sharp(Buffer.from(await result.arrayBuffer())).webp({ quality: 85 }).toFile(target)
    completed++
    if (completed % 25 === 0) console.log(`Downloaded ${completed} sprite icons`)
  }
}))

const output = {
  _comment: 'Display metadata extracted from Fortnite game files via FN API. Epic game-service catalogue and magpie inventory remain authoritative for live costs and account state. Refresh with node scripts/update-sprites.mjs. Disabled historical seasons are retained; disabled current forms are excluded.',
  _source: sourceUrl,
  _updatedAt: response.hotfixAppliedAt,
  currentSeason: toSeason(currentSeason),
  families: Object.fromEntries(Object.entries(families).sort(([a], [b]) => a.localeCompare(b))),
}
await writeFile(dataPath, `${JSON.stringify(output, null, 2)}\n`)
console.log(`Updated ${Object.keys(families).length} families; downloaded ${completed} icons`)
