// Convert the exact browser samples used by verify into the optional workbench data script.
import {readFileSync, writeFileSync, renameSync, rmSync, existsSync} from 'node:fs'
import {dirname, relative, resolve, sep, isAbsolute} from 'node:path'
import {randomUUID} from 'node:crypto'

const usage = 'node export-board.mjs report.json study/measurements.js [--devices mobile=390x844,tablet=768x1024,desktop=1440x900]'
const defaults = 'mobile=390x844,tablet=768x1024,desktop=1440x900'

function devices(text) {
  const result = new Map(), names = new Set()
  for (const input of text.split(',')) {
    const match = /^(mobile|tablet|desktop)=([1-9]\d*x[1-9]\d*)$/.exec(input)
    if (!match || names.has(match[1]) || result.has(match[2])) throw new Error('Give each device and viewport exactly once. ' + usage)
    result.set(match[2], match[1])
    names.add(match[1])
  }
  return result
}

const dimensions = (values, length) => Array.isArray(values) && values.length === length && values.every(Number.isFinite)
function detail(side, selector, kind, name) {
  if (!side || side.error || !side.css || !dimensions(side.size, 2)) throw new Error(name + ' lacks a measured ' + selector)
  const values = {}
  if (kind === 'text') {
    for (const key of ['font-family','font-size','font-weight','font-style','line-height','letter-spacing'])
      if (side.css[key]) values[key] = side.css[key]
    if (side.actualFonts?.length) values['rendered-fonts'] = side.actualFonts.map(font => font.face).filter(Boolean).join(' / ')
  }
  values.width = side.size[0] + 'px'
  values.height = side.size[1] + 'px'
  for (const key of ['margin','padding']) {
    const edges = ['top','right','bottom','left'].map(edge => side.css[key + '-' + edge])
    if (edges.every(Boolean)) values[key] = edges.every(x => x === edges[0]) ? edges[0] : edges.join(' ')
  }
  for (const key of ['display','row-gap','column-gap','grid-template-columns'])
    if (side.css[key]) values[key] = side.css[key]
  return {label: side.sample || name, selector, values}
}

function build(report, lookup, explicit, reportPath, outPath) {
  if (!Array.isArray(report.viewports)) throw new Error('Expected a measure.mjs verify report with viewports.')
  const output = Object.create(null), seen = new Set(), regions = new Map()
  let count = 0
  for (const view of report.viewports) {
    const size = view.width + 'x' + view.height, device = lookup.get(size)
    if (!device) { console.error('Skipping unmapped viewport ' + size); continue }
    if (seen.has(size)) throw new Error('Duplicate measured viewport ' + size)
    seen.add(size)
    for (const row of view.rows) {
      if (!row.scene && !row.id) continue
      const source = row.source
      const name = [row.scene, row.id, device].join('/')
      if (!row.id || !row.scene || !row.sourceSelector || !row.targetSelector ||
          source?.geometryError || !dimensions(source?.regionSize, 2) || !dimensions(source?.rect, 4))
        throw new Error(name + ' has incomplete geometry: ' + (source?.geometryError || 'recheck role and sourceRegion'))
      const group = output[row.scene] ||= Object.create(null)
      const bucket = group[device] ||= {imageSize:source.regionSize, markers:[]}
      if (source.captureError) throw new Error(name + ': ' + source.captureError)
      if (source.capture) {
        const file = resolve(dirname(reportPath), source.capture.src)
        if (!existsSync(file)) throw new Error('Recorded screenshot missing: ' + file)
        const path = relative(dirname(outPath), file)
        if (isAbsolute(path)) throw new Error('Keep the marked image and board on the same drive.')
        const image = path.split(sep).map(encodeURIComponent).join('/')
        if (bucket.image && image !== bucket.image) throw new Error(name + ': markers point to different screenshots')
        bucket.image = image
      }
      bucket.viewport = [view.width,view.height]
      const imageKey = JSON.stringify([row.scene, device])
      if (regions.has(imageKey) && regions.get(imageKey) !== row.sourceRegion) throw new Error(name + ': select one sourceRegion per image')
      regions.set(imageKey, row.sourceRegion)
      if (!bucket.imageSize.every((n,i) => Math.abs(n-source.regionSize[i]) < 0.01))
        throw new Error(name + ': all markers on one image must use the same sourceRegion and state')
      if (bucket.markers.some(marker => marker.id === row.id)) throw new Error('Duplicate marker ' + name)
      const label = row.name || row.id
      bucket.markers.push({id:row.id, label, rect:source.rect,
        source:detail(source,row.sourceSelector,row.kind,label), target:detail(row.target,row.targetSelector,row.kind,label)})
      count++
    }
  }
  if (explicit) for (const size of lookup.keys()) if (!seen.has(size)) throw new Error('Requested viewport missing from report: ' + size)
  if (!count) throw new Error('No measured markers. Check scene, id and sourceRegion on the roles and use --devices for your capture sizes.')
  return {output,count}
}

try {
  const [reportPath,outPath,...args] = process.argv.slice(2)
  if (!reportPath || !outPath || (args.length && (args.length!==2 || args[0]!=='--devices'))) throw new Error(usage)
  if (resolve(reportPath)===resolve(outPath) || !outPath.endsWith('.js')) throw new Error('Choose a separate .js output file.')
  const report = JSON.parse(readFileSync(reportPath,'utf8'))
  const {output,count} = build(report,devices(args[1] || defaults),Boolean(args.length),reportPath,outPath)
  // Write only after all records validate. Keep the previous board usable on error.
  const temp = resolve(dirname(outPath),'.measurements-' + randomUUID() + '.tmp')
  try {
    const json = JSON.stringify(output)
    writeFileSync(temp, '// Generated by extract-taste from verified role measurements.\nwindow.pageStudyMeasurements = JSON.parse(' + JSON.stringify(json) + ');\n', {flag:'wx'})
    renameSync(temp,resolve(outPath))
  } finally { rmSync(temp,{force:true}) }
  console.log(count + ' measured markers → ' + resolve(outPath))
  if (report.failures) console.log(report.failures + ' verification checks still need review; exported values retain the measured differences.')
} catch (error) { console.error(error.message); process.exitCode=1 }
