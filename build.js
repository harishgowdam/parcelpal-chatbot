'use strict';

// Rebuild the uploadable stack and the offline page after editing src/.
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, 'src', name), 'utf8').replace(/\r\n/g, '\n');
const code = read('index.js').trimEnd();
const { promptForNumber } = require('./src/index');
function template() {
  return read('stack.yaml.in')
    .replace('@@PROMPT@@', () => JSON.stringify(promptForNumber))
    .replace('@@HANDLER@@', () => code.split('\n').map(line => line ? '          ' + line : '').join('\n'));
}
function page() {
  return read('chat.html.in').replace('/*@@HANDLER@@*/', () => code.replace(/<\/script/gi, '<\\/script'))
    .replace('/*@@SIMULATOR@@*/', () => read('simulator.js').trimEnd());
}
if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'ParcelPal.yaml'), template());
  fs.writeFileSync(path.join(__dirname, 'ParcelPal.html'), page());
  console.log('Built ParcelPal.yaml and ParcelPal.html');
}
module.exports = { template, page };
