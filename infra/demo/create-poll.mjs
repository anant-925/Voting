// One synthetic election. Use a private working directory outside the checkout.
import {generateKeyPairSync,randomBytes,sign,X509Certificate} from 'node:crypto'
import {writeFileSync,readFileSync} from 'node:fs'
const [name,opens,closes,client]=process.argv.slice(2)
if (!name || !(Date.parse(opens)<Date.parse(closes)) || ![opens,closes].every(v=>v.endsWith('Z'))) throw Error('Expected election name, UTC start and UTC end, optionally a kiosk PEM file')
const {publicKey,privateKey}=generateKeyPairSync('ed25519')
const raw=JSON.stringify({Election:name,Choices:["Amber","Blue","Green","Violet"],Opens:new Date(opens),Closes:new Date(closes),Kiosk:'00000000-0000-4000-8000-000000000001',ClientSHA256:client?new X509Certificate(readFileSync(client)).fingerprint256.replaceAll(':',''):''})
const options={flag:'wx',mode:0o600}
writeFileSync('poll.json',raw,options)
writeFileSync('poll.json.sig',sign(null,Buffer.from(raw),privateKey),options)
writeFileSync('demo.env',[
 'VOTING_MODE=local-demo',
 'POLL_FILE=poll.json',
 'POLL_PUBLIC_HEX='+Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('hex'),
 'DEMO_KEY_HEX='+randomBytes(32).toString('hex'),
 'ALLOWED_ORIGINS=http://127.0.0.1:3000'
].join('\n')+'\n',options)
