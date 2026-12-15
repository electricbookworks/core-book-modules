const fs = require('fs')
const path = require('path')
const { decodeHTMLStrict, escapeText } = require('entities')
const { marked } = require('marked')
const yaml = require('js-yaml')
const explicitOption = require('../../run/helpers/lib/explicitOption')
const fileList = require('../../run/helpers/paths/fileList')
const languagePathSegment = require('../../run/helpers/paths/languagePathSegment')
const works = require('../../run/helpers/paths/works')

const separator = ' \\\\ '
const crossReference = /^([*_])(see|véase)(?=\s|\1)(.*?)\1(?:\s+\S|$)/iu
const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/
const listClass = /^\s*\{:\s*\.reference-index\s*\}\s*$/

function termKey (term) {
  return marked.parseInline(term).replace(/&[^\s&;]+;/g, entity => escapeText(decodeHTMLStrict(entity)))
}

function checkCharacters (term, report) {
  const invalidEntity = (term.match(/&#(?:x[0-9a-f]+|\d+);?|&#[^;\s&]*;|&[a-z][a-z0-9]*;?/gi) || [])
    .find(entity => {
      const decoded = decodeHTMLStrict(entity)
      if (!entity.endsWith(';')) {
        return entity.startsWith('&#') || decodeHTMLStrict(entity + ';') !== entity + ';'
      }
      return decoded === entity || decoded.includes('\uFFFD')
    })
  if (invalidEntity) report(`Invalid HTML entity "${invalidEntity}".`)
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x08\x0B-\x1F\x7F\uFFFD]/.test(term)) report('Invalid character in index term.')
}

function readIndex (lines, report) {
  const entries = new Map()
  let listStart = 0
  for (let end = 0; end < lines.length; end++) {
    if (!listClass.test(lines[end])) continue
    let start = end
    while (start > listStart &&
        (lines[start - 1].trim() || /^\s*[-+*] /.test(lines[start - 2] || ''))) start--
    listStart = end + 1
    const parents = []
    for (let i = start; i < end; i++) {
      // Ignore Liquid wrappers around entries, but validate their source text.
      const line = lines[i].replace(/\{%.*?%\}/g, '')
      if (!line.trim()) continue
      const item = /^([ \t]*)[-+*] (.*)$/.exec(line)
      if (!item || /[^\x20]/.test(item[1]) || item[1].length % 2 !== 0) {
        report(i + 1, 'Expected a list entry indented by two spaces per level.')
        continue
      }
      const depth = item[1].length / 2
      const term = item[2].trim()
      if (!term) {
        report(i + 1, 'Empty index list entry.')
        continue
      }
      if (term.startsWith('{:.index-subhead}')) {
        parents.length = 0
        continue
      }
      if (depth > parents.length) {
        report(i + 1, 'Index list entry has no parent at the preceding level.')
        continue
      }
      if (item[2] !== term) report(i + 1, `Extra whitespace in index list entry "${term}".`)
      checkCharacters(term, message => report(i + 1, message))
      const reference = crossReference.exec(term)
      if (reference) {
        if (depth > 0 && !/^\s+(also|también)\b/iu.test(reference[3])) parents[depth - 1].crossReferenceOnly = true
        parents.length = depth
        continue
      }
      if (depth > 0) parents[depth - 1].hasChildren = true
      parents.length = depth
      const tree = parents.map(parent => parent.term).concat(term)
      const entry = { term, line: i + 1, text: tree.join(separator) }
      const key = JSON.stringify(tree.map(termKey))
      if (entries.has(key)) report(i + 1, `Duplicate index list entry "${tree.join(separator)}".`)
      entries.set(key, entry)
      parents.push(entry)
    }
  }
  if (entries.size === 0) report(1, 'No entries found in a .reference-index list.')
  return entries
}

function readMarkers (lines, report, record) {
  let comment
  let fence
  const seen = new Set()
  for (const [i, line] of lines.entries()) {
    const number = i + 1
    const delimiter = /^\s*(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (delimiter && delimiter[1][0] === fence[0] &&
          delimiter[1].length >= fence.length && !delimiter[2].trim()) fence = undefined
      continue
    }
    if (!comment && delimiter) {
      fence = delimiter[1]
      continue
    }
    if (!comment && /^\s*index(?:\s*:|\s.*-->)/i.test(line)) {
      report(number, 'Index marker is missing the <!--index: opener.')
      continue
    }

    let start = 0
    for (const token of line.matchAll(/(`+)(?!`)(.*?)\1(?!`)|<!-*[\t ]*index(?![\w-]):?|<!--|-->/gi)) {
      const value = token[0]
      if (value.startsWith('`')) continue
      if (value === '-->') {
        if (comment && comment.marker) {
          comment.parts.push(line.slice(start, token.index))
          if (comment.line !== number && comment.parts.at(-1).trim()) {
            report(number, 'Put the closing --> on its own line in a multiline index marker.')
          }
          const block = !comment.inline && !line.slice(token.index + value.length).trim()
          comment.parts.forEach((part, offset) => {
            const entry = part.trim()
            const entryLine = comment.line + offset
            if (!entry) {
              if (offset > 0 && offset < comment.parts.length - 1) report(entryLine, 'Blank index entry.')
              return
            }
            if ((offset > 0 && /^\s/.test(part)) ||
                (offset < comment.parts.length - 1 && /\s$/.test(part)) ||
                (offset === 0 && /^ {2,}|\t/.test(part)) ||
                (offset === comment.parts.length - 1 && / {2,}$/.test(part))) {
              report(entryLine, 'Extra whitespace around index entry.')
            }
            const range = entry.startsWith('~') ? 'end' : entry.endsWith('~') ? 'start' : ''
            const text = range === 'end' ? entry.slice(1) : range === 'start' ? entry.slice(0, -1) : entry
            if (!text || text.includes('~') || text !== text.trim()) {
              report(entryLine, `Invalid range marker "${entry}": use one tilde adjacent to the term.`)
              return
            }
            const tree = text.split(/\\+/).map(term => term.trim())
            if (tree.join(separator) !== text || tree.some(term => !term)) {
              report(entryLine, `Invalid index hierarchy "${text}": separate terms with two backslashes and a space on each side.`)
              if (tree.some(term => !term)) return
            }
            checkCharacters(text, message => report(entryLine, message))
            const key = JSON.stringify(tree.map(termKey))
            // A block marker and an inline marker can refer to the same paragraph.
            let target = comment.line - 1
            if (block) {
              target = number
              while (target < lines.length && !lines[target].trim()) target++
            } else {
              while (target > 0 && lines[target - 1].trim() && !/-->\s*$/.test(lines[target - 1])) target--
            }
            const occurrence = JSON.stringify([target, key, range])
            if (seen.has(occurrence)) report(entryLine, `Duplicate index marker "${entry}" in the same block.`)
            seen.add(occurrence)
            record({ key, text, range, line: entryLine })
          })
          if (comment.parts.every(part => !part.trim())) report(comment.line, 'Empty index marker.')
        }
        comment = undefined
      } else {
        if (comment && !comment.marker) continue
        if (comment) report(comment.line, 'Index marker is missing its closing -->.')
        const marker = value !== '<!--'
        if (marker && !/^<!--[ \t]*index:$/.test(value)) {
          report(number, 'Malformed index marker opener; use <!--index:.')
        }
        comment = { marker, line: number, inline: Boolean(line.slice(0, token.index).trim()), parts: [] }
      }
      start = token.index + value.length
    }
    if (comment && comment.marker) comment.parts.push(line.slice(start))
  }
  if (comment && comment.marker) report(comment.line, 'Index marker is missing its closing -->.')
}

function validate (sources) {
  const issues = []
  const entries = new Map()
  const markers = []
  let hasIndex = false

  for (const { file, source } of sources) {
    const report = (line, message) => issues.push({ file, line, message })
    const header = frontmatter.exec(source)
    const body = header ? source.replace(frontmatter, match => match.replace(/[^\r\n]/g, ' ')) : source
    const lines = body.split(/\r?\n/)
    if (header && yaml.load(header[1], { filename: file })?.type === 'book-index') {
      hasIndex = true
      for (const [key, entry] of readIndex(lines, report)) entries.set(key, { ...entry, file })
    } else {
      readMarkers(lines, report, marker => markers.push({ ...marker, file }))
    }
  }

  const linked = new Set()
  const open = new Map()
  const report = ({ file, line }, message) => issues.push({ file, line, message })
  for (const marker of markers) {
    const { key, text, range, file } = marker
    if (hasIndex && !entries.has(key)) {
      report(marker, `Index marker "${text}" has no matching list entry (check case, formatting and hierarchy).`)
    }
    if (range !== 'end') linked.add(key)
    const start = open.get(key)
    if (range === 'start') {
      if (start) report(marker, `Index range "${text}" opens again before closing (${start.file}:${start.line}).`)
      else open.set(key, marker)
    } else if (range === 'end') {
      if (!start) report(marker, `Index range "${text}" closes without an opening marker.`)
      else if (start.file !== file) report(marker, `Index range "${text}" crosses files from ${start.file}:${start.line}; ranges must close on the same page.`)
      open.delete(key)
    }
  }
  for (const start of open.values()) report(start, `Index range "${start.text}" is missing a closing marker.`)
  for (const [key, entry] of entries) {
    if (!entry.hasChildren && !entry.crossReferenceOnly && !linked.has(key)) {
      report(entry, `Index list entry "${entry.text}" has no marker that can generate a link.`)
    }
  }
  if (!hasIndex && markers.length) report(markers[0], 'Found index markers but no page with type: book-index in this output.')
  return issues
}

async function run (argv) {
  const availableBooks = await works()
  const books = explicitOption('book') || argv.book !== 'book' ? [argv.book] : availableBooks
  if (!books.length) throw new Error('No books found for index validation.')
  const results = []
  for (const book of books) {
    if (!availableBooks.includes(book)) throw new Error(`Not a book in this project: ${book}.`)
    const options = { ...argv, book }
    const directory = book + languagePathSegment(options)
    const files = fileList(options)
    if (!files || !files.length) throw new Error(`No files listed for ${directory} (${argv.format}).`)
    const sources = []
    const names = new Set(files.map(item => typeof item === 'string' ? item : Object.keys(item)[0]))
    for (const name of names) {
      const markdown = path.join(directory, name + '.md')
      const file = fs.existsSync(markdown) ? markdown : path.join(directory, name + '.html')
      if (!fs.existsSync(file)) {
        results.push({ file: markdown, line: 1, message: 'Listed book source not found (.md or .html).' })
        continue
      }
      sources.push({ file, source: fs.readFileSync(file, 'utf8') })
    }
    results.push(...validate(sources))
  }
  for (const { file, line, message } of results) console.error(`${file}:${line}: ${message}`)
  console.log(`Index validation: ${results.length} issue(s) in ${books.length} book(s).`)
  return { passed: results.length === 0, results }
}

module.exports = { run, validate }
