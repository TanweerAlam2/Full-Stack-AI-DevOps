import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createApplication } from '../src/app.js';
import { RateLimiter } from '../src/auth.js';
import { transaction } from '../src/db.js';

async function client(app) {
  if (!app.server.listening) await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  return async (path,{method='GET',body,cookie,headers={},raw}={})=>{
    const res=await fetch(base+path,{
      method,
      headers:{...(body!==undefined||raw!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...headers},
      body:raw??(body!==undefined?JSON.stringify(body):undefined)
    });
    const text=await res.text();
    return {status:res.status,headers:res.headers,data:res.headers.get('content-type')?.includes('application/json')&&text?JSON.parse(text):text};
  };
}
const unique=()=>randomBytes(8).toString('hex');
async function fixture(t,options={}) {
  const app=createApplication({dbPath:':memory:',logging:false,...options});
  t.after(()=>app.close());
  const request=await client(app);
  async function register(name) {
    const email=`${unique()}@test.invalid`,password=unique()+unique();
    const res=await request('/api/auth/register',{method:'POST',body:{name,email,password}});
    assert.equal(res.status,201);
    return {...res.data.user,password,cookie:res.headers.get('set-cookie').split(';')[0]};
  }
  const alice=await register('Alice'),bob=await register('Bob');
  const call=(path,options={})=>request(path,{cookie:alice.cookie,...options});
  const project=(await call('/api/projects',{method:'POST',body:{name:'Release planning',description:'Internal work'}})).data;
  const create=async(body={})=>(await call('/api/tasks',{method:'POST',body:{project_id:project.id,title:'Review release',...body}}));
  return {app,request,alice,bob,call,project,create,register};
}

test('health check and browser assets',async t=>{
  const {request}=await fixture(t);
  assert.deepEqual((await request('/health')).data,{status:'ok'});
  for (const path of ['/','/app.js','/styles.css']) {
    const res=await request(path); assert.equal(res.status,200); assert.ok(res.data.length>100);
    assert.equal(res.headers.get('x-content-type-options'),'nosniff');
  }
});
test('authentication is required and passwords are never returned',async t=>{
  const {request,call}=await fixture(t);
  assert.equal((await request('/api/tasks')).status,401);
  const me=await call('/api/auth/me'); assert.equal(me.status,200);
  assert.equal('password_hash' in me.data.user,false);
});
test('registration validates email and password; duplicate email conflicts',async t=>{
  const {request,alice}=await fixture(t);
  assert.equal((await request('/api/auth/register',{method:'POST',body:{name:'X',email:'bad',password:unique()+unique()}})).status,400);
  assert.equal((await request('/api/auth/register',{method:'POST',body:{name:'X',email:'x@test.invalid',password:'short'}})).status,400);
  assert.equal((await request('/api/auth/register',{method:'POST',body:{name:'X',email:alice.email,password:alice.password}})).status,409);
});
test('login uses password verification and sets HTTP-only cookie',async t=>{
  const {request,alice}=await fixture(t);
  assert.equal((await request('/api/auth/login',{method:'POST',body:{email:alice.email,password:unique()+unique()}})).status,401);
  const res=await request('/api/auth/login',{method:'POST',body:{email:alice.email.toUpperCase(),password:alice.password}});
  assert.equal(res.status,200);
  assert.match(res.headers.get('set-cookie'),/HttpOnly/);
  assert.match(res.headers.get('set-cookie'),/SameSite=Strict/);
});
test('logout revokes the server-side session',async t=>{
  const {call}=await fixture(t);
  assert.equal((await call('/api/auth/logout',{method:'POST'})).status,204);
  assert.equal((await call('/api/auth/me')).status,401);
});
test('expired sessions are rejected',async t=>{
  const {app,call}=await fixture(t);
  app.db.prepare('UPDATE sessions SET expires_at=0').run();
  assert.equal((await call('/api/auth/me')).status,401);
});
test('cross-origin writes and non-JSON bodies are rejected',async t=>{
  const {call}=await fixture(t);
  assert.equal((await call('/api/projects',{method:'POST',body:{name:'Blocked'},headers:{Origin:'https://untrusted.invalid'}})).status,403);
  assert.equal((await call('/api/projects',{method:'POST',raw:'name=x',headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await call('/api/projects',{method:'POST',raw:'{broken'})).status,400);
  assert.equal((await call('/api/projects',{method:'POST',body:[]})).status,400);
});
test('request size limit and security headers',async t=>{
  const {call}=await fixture(t);
  const large=await call('/api/projects',{method:'POST',body:{name:'x'.repeat(66000)}});
  assert.equal(large.status,413);
  const res=await call('/api/auth/me');
  assert.match(res.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.ok(res.headers.get('x-request-id'));
});
test('project creation, update and owner membership',async t=>{
  const {call,project,alice}=await fixture(t);
  assert.equal((await call('/api/projects')).data.length,1);
  const members=(await call(`/api/projects/${project.id}/members`)).data;
  assert.equal(members[0].id,alice.id);assert.equal(members[0].role,'owner');
  const updated=await call(`/api/projects/${project.id}`,{method:'PATCH',body:{name:'Renamed',description:'Updated'}});
  assert.equal(updated.data.name,'Renamed');
});
test('non-members cannot view project, tasks, members or activity',async t=>{
  const {call,bob,project,create}=await fixture(t);
  const task=(await create()).data;
  for (const path of [`/api/projects/${project.id}`,`/api/projects/${project.id}/members`,`/api/projects/${project.id}/activity`,`/api/tasks/${task.id}`,`/api/tasks/${task.id}/comments`,`/api/tasks?project_id=${project.id}`])
    assert.equal((await call(path,{cookie:bob.cookie})).status,404);
  assert.equal((await call('/api/tasks',{cookie:bob.cookie})).data.total,0);
});
test('owner can add registered users; members can collaborate but cannot change project settings',async t=>{
  const {call,bob,project}=await fixture(t);
  assert.equal((await call(`/api/projects/${project.id}/members`,{method:'POST',body:{email:bob.email}})).status,201);
  assert.equal((await call(`/api/projects/${project.id}`,{method:'PATCH',cookie:bob.cookie,body:{name:'Forbidden'}})).status,403);
  assert.equal((await call(`/api/projects/${project.id}`,{method:'DELETE',cookie:bob.cookie})).status,403);
  assert.equal((await call('/api/tasks',{method:'POST',cookie:bob.cookie,body:{project_id:project.id,title:'Member task'}})).status,201);
});
test('member additions reject unknown and duplicate users',async t=>{
  const {call,project,alice}=await fixture(t);
  const path=`/api/projects/${project.id}/members`;
  assert.equal((await call(path,{method:'POST',body:{email:alice.email}})).status,409);
  assert.equal((await call(path,{method:'POST',body:{email:'missing@test.invalid'}})).status,404);
});
test('owner cannot be removed; removed member loses access and tasks are unassigned',async t=>{
  const {call,project,alice,bob,create}=await fixture(t);
  const path=`/api/projects/${project.id}/members`;
  await call(path,{method:'POST',body:{email:bob.email}});
  const task=(await create({assignee_id:bob.id})).data;
  assert.equal((await call(`${path}/${alice.id}`,{method:'DELETE'})).status,400);
  assert.equal((await call(`${path}/${bob.id}`,{method:'DELETE'})).status,204);
  assert.equal((await call('/api/tasks/'+task.id)).data.assignee_id,null);
  assert.equal((await call('/api/tasks/'+task.id,{cookie:bob.cookie})).status,404);
});
test('task create/read/update/delete and completed compatibility',async t=>{
  const {call,create}=await fixture(t);
  const task=(await create({priority:'high',completed:true})).data;
  assert.equal(task.status,'done');assert.equal(task.completed,true);
  const updated=await call('/api/tasks/'+task.id,{method:'PATCH',body:{title:'New title',completed:false}});
  assert.equal(updated.data.status,'todo');assert.equal(updated.data.title,'New title');
  assert.equal((await call('/api/tasks/'+task.id,{method:'DELETE'})).status,204);
  assert.equal((await call('/api/tasks/'+task.id)).status,404);
});
test('task input rejects conflicting states, bad dates, blank titles and unknown fields',async t=>{
  const {create}=await fixture(t);
  for (const body of [{status:'todo',completed:true},{due_date:'2026-02-30'},{title:' '},{priority:'urgent'},{status:'missing'},{completed:'false'},{admin:true}])
    assert.equal((await create(body)).status,400,JSON.stringify(body));
});
test('assignee must belong to the project',async t=>{
  const {create,bob,alice}=await fixture(t);
  assert.equal((await create({assignee_id:bob.id})).status,400);
  assert.equal((await create({assignee_id:alice.id})).status,201);
});
test('pagination, text search, status and priority filters',async t=>{
  const {call,create,project}=await fixture(t);
  await create({title:'Database migration',status:'in_progress',priority:'high'});
  await create({title:'Browser checks',status:'done'});
  let res=await call(`/api/tasks?project_id=${project.id}&q=DATABASE&status=in_progress&priority=high`);
  assert.equal(res.data.total,1);assert.equal(res.data.items[0].title,'Database migration');
  res=await call('/api/tasks?limit=1&page=2');
  assert.equal(res.data.total,2);assert.equal(res.data.items.length,1);assert.equal(res.data.page,2);
  assert.equal((await call('/api/tasks?limit=101')).status,400);
  assert.equal((await call('/api/tasks?unknown=x')).status,400);
});
test('parameterized search treats SQL-like input as text',async t=>{
  const {call,create}=await fixture(t);
  await create({title:'Ordinary task'});
  assert.equal((await call('/api/tasks?q='+encodeURIComponent("' OR 1=1 --"))).data.total,0);
  assert.equal((await call('/api/tasks')).data.total,1);
});
test('comments and activity record actual writes',async t=>{
  const {call,create,project}=await fixture(t);
  const task=(await create()).data;
  const res=await call(`/api/tasks/${task.id}/comments`,{method:'POST',body:{body:'Reviewed the checklist.'}});
  assert.equal(res.status,201);assert.equal(res.data.author,'Alice');
  assert.equal((await call(`/api/tasks/${task.id}/comments`)).data.length,1);
  const actions=(await call(`/api/projects/${project.id}/activity`)).data.map(a=>a.action);
  assert.ok(actions.includes('task.created'));assert.ok(actions.includes('comment.created'));
});
test('dashboard totals use member-visible tasks and UTC overdue dates',async t=>{
  const {call,create,bob}=await fixture(t);
  await create({due_date:'2000-01-01'});
  await create({status:'done',due_date:'2000-01-01'});
  await create({status:'in_progress'});
  const totals=(await call('/api/dashboard')).data;
  assert.deepEqual(totals,{total:3,todo:1,in_progress:1,done:1,overdue:1,projects:1});
  assert.equal((await call('/api/dashboard',{cookie:bob.cookie})).data.total,0);
});
test('project deletion cascades tasks, comments and activity',async t=>{
  const {call,create,project,app}=await fixture(t);
  const task=(await create()).data;
  await call(`/api/tasks/${task.id}/comments`,{method:'POST',body:{body:'Remove with project'}});
  assert.equal((await call('/api/projects/'+project.id,{method:'DELETE'})).status,204);
  for(const table of ['tasks','members','comments','activity'])
    assert.equal(app.db.prepare(`SELECT count(*) n FROM ${table}`).get().n,0);
});
test('failed transactions roll back all writes',async t=>{
  const {app}=await fixture(t);
  const before=app.db.prepare('SELECT count(*) n FROM projects').get().n;
  assert.throws(()=>transaction(app.db,()=>{
    app.db.prepare("INSERT INTO projects(name,owner_id) VALUES('Rollback',1)").run();
    throw new Error('deliberate test failure');
  }));
  assert.equal(app.db.prepare('SELECT count(*) n FROM projects').get().n,before);
});
test('SQLite persists tasks and sessions across application restart',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'project-manager-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const dbPath=join(directory,'app.sqlite');
  let app=createApplication({dbPath,logging:false});
  t.after(()=>app.close());
  let request=await client(app);
  const res=await request('/api/auth/register',{method:'POST',body:{name:'Persistence check',email:unique()+'@test.invalid',password:unique()+unique()}});
  const cookie=res.headers.get('set-cookie').split(';')[0];
  const p=(await request('/api/projects',{method:'POST',cookie,body:{name:'Persistent project'}})).data;
  await request('/api/tasks',{method:'POST',cookie,body:{project_id:p.id,title:'Survive restart'}});
  await app.close();
  app=createApplication({dbPath,logging:false});request=await client(app);
  const tasks=await request('/api/tasks',{cookie});
  assert.equal(tasks.status,200);assert.equal(tasks.data.total,1);assert.equal(tasks.data.items[0].title,'Survive restart');
});
test('production sessions have Secure attribute',async t=>{
  const app=createApplication({dbPath:':memory:',logging:false,production:true});
  t.after(()=>app.close());
  const request=await client(app);
  const res=await request('/api/auth/register',{method:'POST',body:{name:'Secure',email:unique()+'@test.invalid',password:unique()+unique()}});
  assert.match(res.headers.get('set-cookie'),/; Secure/);
  assert.match(res.headers.get('strict-transport-security'),/max-age/);
});
test('rate limiter rejects repeated attempts',()=>{
  const limiter=new RateLimiter();
  limiter.hit('unit',2,60000);limiter.hit('unit',2,60000);
  assert.throws(()=>limiter.hit('unit',2,60000),e=>e.status===429);
});
test('missing routes and empty updates return useful errors',async t=>{
  const {call,create,project}=await fixture(t);
  const task=(await create()).data;
  assert.equal((await call('/missing')).status,404);
  assert.equal((await call('/api/tasks/'+task.id,{method:'PATCH',body:{}})).status,400);
  assert.equal((await call('/api/projects/'+project.id,{method:'PATCH',body:{}})).status,400);
});
