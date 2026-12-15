// Top-level test orchestrator.

const explicitOption = require('../run/helpers/lib/explicitOption.js')

// Run tests. Returns a Promise resolving to { passed }.
async function run (argv) {
  if (argv.indexes) {
    if (argv.update) throw new Error('--update is only supported for PDF regression tests.')
    return require('./indexes/validate').run(argv)
  }

  if (argv.update) {
    return require('./pdf').update(argv)
  }

  // --format defaults to 'web', so only treat it as a filter when the
  // user passed it explicitly. With no explicit format, run all suites
  // (currently just PDF regression across all configured formats).
  const format = explicitOption('format') ? argv.format : null

  if (!format || format === 'print-pdf' || format === 'screen-pdf') {
    return require('./pdf').run(argv)
  }

  console.log('No tests implemented for format "' + format + '" yet.')
  return { passed: true, results: [] }
}

module.exports = { run }
