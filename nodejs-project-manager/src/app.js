import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { openDatabase, transaction } from './db.js';
import { HttpError, fail, text, integer, fields } from './errors.js';
import { authenticate, publicUser, hashPassword, verifyPassword, passwordInput, emailInput, createSession, endSession, RateLimiter } from './auth.js';
import * as projects from './projects.js';
import * as tasks from './tasks.js';

const assetPaths=new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/app.js', ['app.js','text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css','text/css; charset=utf-8']]
]);
const assets=new Map([...assetPaths].map(([path,[file,type]])=>[path,{type,data:readFileSync(fileURLToPath(new URL('../public/'+file,import.meta.url)))}]));

function json(res,status,value) {
  if (status===204) { res.writeHead(204); res.end(); return; }
  const data=JSON.stringify(value);
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(data)});
  res.end(data);
}
async function readBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) fail(415,'Use Content-Type: application/json');
  const chunks=[]; let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>65536) fail(413,'Request body exceeds 64 KiB');
    chunks.push(chunk);
  }
  let value;
  try { value=JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { fail(400,'Invalid JSON body'); }
  if (!value || typeof value!=='object' || Array.isArray(value)) fail(400,'Body must be a JSON object');
  return value;
}
function checkOrigin(req, config) {
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return;
  if (req.headers['sec-fetch-site']==='cross-site') fail(403,'Cross-site requests are not allowed');
  const origin=req.headers.origin;
  if (!origin) return; // CLI clients may omit Origin; API writes still require application/json.
  const expected=config.origin || `${config.production?'https':'http'}://${req.headers.host}`;
  if (origin!==expected) fail(403,'Origin is not allowed');
}
export function createApplication(options={}) {
  const config={
    dbPath:process.env.DB_PATH||'./data/app.sqlite',
    production:process.env.NODE_ENV==='production',
    origin:process.env.APP_ORIGIN||'',
    sessionHours:Number(process.env.SESSION_TTL_HOURS||24),
    logging:true,
    ...options
  };
  if (!Number.isInteger(config.sessionHours)||config.sessionHours<1||config.sessionHours>720) throw new Error('SESSION_TTL_HOURS must be an integer from 1 to 720');
  if (config.origin && (new URL(config.origin)).origin!==config.origin) throw new Error('APP_ORIGIN must be an exact origin without a trailing slash');
  const db=openDatabase(config.dbPath);
  const limiter=new RateLimiter();
  const server=http.createServer(async(req,res)=>{
    const requestId=randomUUID(); const start=Date.now();
    res.setHeader('X-Request-Id',requestId);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if (config.production) res.setHeader('Strict-Transport-Security','max-age=31536000');
    res.on('finish',()=>{
      if (config.logging) console.log(JSON.stringify({requestId,method:req.method,path:(req.url||'').split('?')[0],status:res.statusCode,ms:Date.now()-start}));
    });
    try {
      const url=new URL(req.url,'http://localhost');
      const path=url.pathname;
      if (req.method==='GET' && path==='/health') {
        db.prepare('SELECT 1').get();
        return json(res,200,{status:'ok'});
      }
      if (req.method==='GET' && assets.has(path)) {
        const {type,data}=assets.get(path);
        res.writeHead(200,{'Content-Type':type,'Content-Length':data.length}); res.end(data); return;
      }
      checkOrigin(req,config);
      const ip=req.socket.remoteAddress||'unknown'; // Never trust arbitrary X-Forwarded-For.
      limiter.hit('api:'+ip);
      const isAuth=req.method==='POST' && ['/api/auth/register','/api/auth/login'].includes(path);
      if (isAuth) {
        limiter.hit('auth:'+ip,15,900000);
        const body=await readBody(req);
        fields(body,path.endsWith('/register')?['name','email','password']:['email','password']);
        const email=emailInput(body.email);
        const password=passwordInput(body.password);
        let user=db.prepare('SELECT * FROM users WHERE email=?').get(email);
        if (path.endsWith('/register')) {
          const name=text(body.name,'name',100);
          if (user) fail(409,'Email is already registered');
          const hash=await hashPassword(password);
          // No await inside the transaction; recheck after asynchronous hashing.
          user=transaction(db,()=>{
            if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) fail(409,'Email is already registered');
            const id=Number(db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name,email,hash).lastInsertRowid);
            return db.prepare('SELECT * FROM users WHERE id=?').get(id);
          });
        } else {
          // Unknown accounts also incur a real password derivation.
          const valid=user ? await verifyPassword(password,user.password_hash) : (await hashPassword(password),false);
          if (!valid) fail(401,'Invalid email or password');
        }
        res.setHeader('Set-Cookie',createSession(db,user.id,config));
        return json(res,path.endsWith('/register')?201:200,{user:publicUser(user)});
      }
      if (!path.startsWith('/api/')) fail(404,'Route not found');
      const user=authenticate(db,req);
      if (req.method==='GET' && path==='/api/auth/me') return json(res,200,{user:publicUser(user)});
      if (req.method==='POST' && path==='/api/auth/logout') {
        res.setHeader('Set-Cookie',endSession(db,req,config)); return json(res,204);
      }
      if (req.method==='GET' && path==='/api/dashboard') return json(res,200,tasks.dashboard(db,user.id));
      if (path==='/api/projects') {
        if (req.method==='GET') return json(res,200,projects.listProjects(db,user.id));
        if (req.method==='POST') return json(res,201,projects.createProject(db,user.id,await readBody(req)));
      }
      let match=path.match(/^\/api\/projects\/(\d+)(?:\/(members|activity)(?:\/(\d+))?)?$/);
      if (match) {
        const id=integer(match[1],'project id'); const sub=match[2]; const member=match[3];
        if (!sub) {
          if (req.method==='GET') return json(res,200,projects.requireProject(db,id,user.id));
          if (req.method==='PATCH') return json(res,200,projects.updateProject(db,id,user.id,await readBody(req)));
          if (req.method==='DELETE') { projects.deleteProject(db,id,user.id); return json(res,204); }
        }
        if (sub==='members') {
          if (!member && req.method==='GET') return json(res,200,projects.members(db,id,user.id));
          if (!member && req.method==='POST') return json(res,201,projects.addMember(db,id,user.id,await readBody(req)));
          if (member && req.method==='DELETE') { projects.removeMember(db,id,user.id,integer(member,'user id')); return json(res,204); }
        }
        if (sub==='activity' && !member && req.method==='GET') return json(res,200,projects.projectActivity(db,id,user.id));
      }
      if (path==='/api/tasks') {
        if (req.method==='GET') return json(res,200,tasks.listTasks(db,user.id,url.searchParams));
        if (req.method==='POST') return json(res,201,tasks.createTask(db,user.id,await readBody(req)));
      }
      match=path.match(/^\/api\/tasks\/(\d+)(\/comments)?$/);
      if (match) {
        const id=integer(match[1],'task id');
        if (match[2]) {
          if (req.method==='GET') return json(res,200,tasks.comments(db,id,user.id));
          if (req.method==='POST') return json(res,201,tasks.addComment(db,id,user.id,await readBody(req)));
        } else {
          if (req.method==='GET') return json(res,200,tasks.requireTask(db,id,user.id));
          if (req.method==='PATCH') return json(res,200,tasks.updateTask(db,id,user.id,await readBody(req)));
          if (req.method==='DELETE') { tasks.deleteTask(db,id,user.id); return json(res,204); }
        }
      }
      fail(404,'Route not found');
    } catch (error) {
      const status=error instanceof HttpError?error.status:500;
      if (status===500 && config.logging) console.error(JSON.stringify({requestId,error:String(error)}));
      if (!res.headersSent) {
        if (status===429) res.setHeader('Retry-After','60');
        json(res,status,{error:status===500?'Internal server error':error.message,requestId});
      } else res.end();
    }
  });
  server.requestTimeout=15000;
  server.headersTimeout=10000;
  server.maxHeadersCount=100;
  let closed=false;
  return {
    server,db,
    async close() {
      if (closed) return;
      if (server.listening) await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
      db.close(); closed=true;
    }
  };
}
