import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
const npm=process.env.npm_execpath
const api=process.env.VITE_API_BASE_URL||'https://sanjeevani-api-x4wo.onrender.com'
if(new URL(api).protocol!=='https:')throw Error('Android requires HTTPS')
execFileSync(process.execPath,[npm,'run','build'],{cwd:'../frontend',stdio:'inherit',env:{...process.env,VITE_API_BASE_URL:api,VITE_API_URL:api}})
const cli=JSON.parse(readFileSync('node_modules/@capacitor/cli/package.json','utf8'))
execFileSync(process.execPath,['node_modules/@capacitor/cli/'+cli.bin.cap,'sync','android'],{stdio:'inherit'})
