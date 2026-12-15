// For more on yargs command modules like this one, see
// https://github.com/yargs/yargs/blob/main/docs/advanced.md#providing-a-command-module

const test = require('../../test')

exports.command = 'test'
exports.desc = 'Run PDF visual regression or validate book indexes'

exports.builder = function (yargs) {
  return yargs
    .option('indexes', {
      description: 'Validate book index markers and reference lists instead of running PDF tests',
      type: 'boolean'
    })
    .option('update', {
      description: 'Update the canonical reference instead of comparing against it',
      type: 'boolean',
      default: false
    })
    .option('threshold', {
      description: 'Pixel-diff sensitivity as a % of pixels per page (0–100)',
      alias: 'g',
      defaultDescription: 'Value from _data/tests.yml',
      type: 'number'
    })
}

exports.handler = function (argv) {
  test.run(argv)
    .then(function (result) {
      process.exitCode = result && result.passed ? 0 : 1
    })
    .catch(function (error) {
      console.error(error)
      process.exitCode = 1
    })
}
