import { preview } from 'vite'
import process from 'node:process'
import { spawn } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'

for (const file of await readdir('dist/assets')) {
  const limit = /^index-.*\.js$/.test(file) ? 220 : /^Journey-.*\.js$/.test(file) ? 60 : 0
  if (limit) {
    const kb = gzipSync(await readFile('dist/assets/'+file)).length/1024
    console.log(file, kb.toFixed(1),'KiB gzipped')
    assert.ok(kb <= limit, file+' exceeded budget')
  }
}
const server = await preview({preview:{host:'127.0.0.1',port:4187}})
try {
  const base = server.resolvedUrls.local[0].replace(/\/$/,'')
  for (const script of ['app-loading','urgent-delivery','care-mobile','journey','sanctuary','studio','staff','clinic','doctors','connected']) {
    await new Promise((resolve,reject) => {
      const args = script === 'studio' ? process.argv.slice(2,3) : process.argv.slice(2)
      const child = spawn(process.execPath,['tests/'+script+'.mjs',base,...args],{stdio:'inherit'})
      child.on('error',reject)
      child.on('exit',code => code === 0 ? resolve() : reject(new Error(script+' failed')))
    })
  }
} finally {await server.close()}
