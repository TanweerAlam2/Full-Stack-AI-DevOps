import { createApplication } from './app.js';
const port=Number(process.env.PORT||3000);
if (!Number.isInteger(port)||port<1||port>65535) throw new Error('PORT must be an integer from 1 to 65535');
const app=createApplication();
app.server.listen(port,process.env.HOST||'0.0.0.0',()=>{
  console.log(`Project manager running on port ${port}`);
});
app.server.on('error',error=>{console.error(error.message);process.exitCode=1;});
let stopping=false;
async function stop() {
  if (stopping) return;
  stopping=true;
  const deadline=setTimeout(()=>process.exit(1),10000).unref();
  await app.close(); clearTimeout(deadline);
}
process.on('SIGINT',stop);
process.on('SIGTERM',stop);
