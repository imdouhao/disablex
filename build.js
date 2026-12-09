#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const root = __dirname
const dist = path.join(root, 'dist')
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const targets = ['chrome', 'firefox']

for (const file of ['src/content.js', 'src/content.css', 'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png']) {
  if (!fs.existsSync(path.join(root, file))) {
    console.error(`build: missing required file ${file}`)
    process.exit(1)
  }
}

fs.rmSync(dist, { recursive: true, force: true })

for (const target of targets) {
  const out = path.join(dist, target)
  fs.mkdirSync(out, { recursive: true })

  const manifest = JSON.parse(fs.readFileSync(path.join(root, `manifest.${target}.json`), 'utf8'))
  manifest.version = version
  fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

  fs.cpSync(path.join(root, 'src'), path.join(out, 'src'), { recursive: true })
  fs.cpSync(path.join(root, 'icons'), path.join(out, 'icons'), { recursive: true })

  const zip = path.join(dist, `${target}.zip`)
  execFileSync('zip', ['-qrX', zip, '.'], { cwd: out })
  console.log(`built dist/${target}/ and dist/${target}.zip`)
}
