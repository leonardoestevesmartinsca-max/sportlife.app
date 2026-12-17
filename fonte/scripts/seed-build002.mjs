// Trusted provisioning. Run with ADC, or with FIRESTORE_EMULATOR_HOST during tests.
import {Firestore} from '@google-cloud/firestore'
import {readFile} from 'node:fs/promises'
import {foods,recipes,plans} from '../backend/premium-catalog.mjs'
const projectId=process.env.FIREBASE_PROJECT_ID
if(!projectId)throw Error('Informe FIREBASE_PROJECT_ID.')
const db=new Firestore({projectId}), batch=db.batch()
const cities=JSON.parse(await readFile(new URL('../public/municipios.json',import.meta.url),'utf8'))
const states={}
for(const [id,[name,uf]] of Object.entries(cities))(states[uf]??={})[id]=name+' / '+uf
for(const [uf,rows] of Object.entries(states))batch.set(db.collection('sportlife_cities').doc(uf),rows)
batch.set(db.doc('sportlife_catalog/nutrition'),{content:JSON.stringify({foods,recipes})})
batch.set(db.doc('sportlife_catalog/training'),{content:JSON.stringify({plans})})
await batch.commit()
await db.terminate()
