import {parentPort,workerData} from 'node:worker_threads';
import {editorStore} from './editor-store.mjs';
try{parentPort.postMessage({result:editorStore(workerData.root,workerData.token).save(workerData.body)});}
catch(error){parentPort.postMessage({error:error.message,status:error.status||400});}
