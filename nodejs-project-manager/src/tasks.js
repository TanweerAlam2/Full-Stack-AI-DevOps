import { fail, text, integer, fields, choice } from './errors.js';
import { transaction, audit } from './db.js';
import { requireProject } from './projects.js';
const statuses=['todo','in_progress','done'];
const priorities=['low','medium','high'];
const select=`SELECT t.*,u.name assignee_name,p.name project_name
 FROM tasks t LEFT JOIN users u ON u.id=t.assignee_id JOIN projects p ON p.id=t.project_id`;
function present(row) { return {...row, completed: row.status === 'done'}; }
export function requireTask(db,id,userId) {
  const t=db.prepare(select+' WHERE t.id=?').get(id);
  if (!t) fail(404,'Task not found');
  requireProject(db,t.project_id,userId);
  return present(t);
}
function dueDate(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(400,'due_date must be YYYY-MM-DD or null');
  const date=new Date(value+'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) fail(400,'due_date is not a valid date');
  return value;
}
function values(db, projectId, b, old={}) {
  const result={
    title: b.title === undefined ? old.title : text(b.title,'title',200),
    description: b.description === undefined ? (old.description ?? '') : text(b.description,'description',10000,false),
    status: b.status === undefined ? (old.status ?? 'todo') : choice(b.status,'status',statuses),
    priority: b.priority === undefined ? (old.priority ?? 'medium') : choice(b.priority,'priority',priorities),
    due_date: b.due_date === undefined ? (old.due_date ?? null) : dueDate(b.due_date),
    assignee_id: b.assignee_id === undefined ? (old.assignee_id ?? null) : b.assignee_id
  };
  if (!result.title) fail(400,'title is required');
  if (b.completed !== undefined) {
    if (typeof b.completed !== 'boolean') fail(400,'completed must be a boolean');
    if (b.status !== undefined && b.completed !== (b.status === 'done')) fail(400,'status and completed conflict');
    result.status = b.completed ? 'done' : (result.status === 'done' ? 'todo' : result.status);
  }
  if (result.assignee_id !== null) {
    result.assignee_id=integer(result.assignee_id,'assignee_id');
    if (!db.prepare('SELECT 1 FROM members WHERE project_id=? AND user_id=?').get(projectId,result.assignee_id))
      fail(400,'Assignee must be a project member');
  }
  return result;
}
const allowed=['project_id','title','description','status','priority','due_date','assignee_id','completed'];
export function createTask(db,userId,b) {
  fields(b,allowed);
  const projectId=integer(b.project_id,'project_id');
  requireProject(db,projectId,userId);
  const v=values(db,projectId,b);
  return transaction(db, () => {
    const id=Number(db.prepare(`INSERT INTO tasks(project_id,title,description,status,priority,due_date,assignee_id,created_by)
      VALUES(?,?,?,?,?,?,?,?)`).run(projectId,v.title,v.description,v.status,v.priority,v.due_date,v.assignee_id,userId).lastInsertRowid);
    audit(db,projectId,userId,'task.created',id);
    return requireTask(db,id,userId);
  });
}
export function updateTask(db,id,userId,b) {
  const old=requireTask(db,id,userId);
  fields(b,allowed.filter(x=>x!=='project_id'));
  if (!Object.keys(b).length) fail(400,'Provide at least one field');
  const v=values(db,old.project_id,b,old);
  return transaction(db, () => {
    db.prepare(`UPDATE tasks SET title=?,description=?,status=?,priority=?,due_date=?,assignee_id=?,
      updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`)
      .run(v.title,v.description,v.status,v.priority,v.due_date,v.assignee_id,id);
    audit(db,old.project_id,userId,'task.updated',id);
    return requireTask(db,id,userId);
  });
}
export function deleteTask(db,id,userId) {
  const t=requireTask(db,id,userId);
  transaction(db, () => {
    db.prepare('DELETE FROM tasks WHERE id=?').run(id);
    audit(db,t.project_id,userId,'task.deleted',id);
  });
}
export function listTasks(db,userId,query) {
  const clauses=['EXISTS(SELECT 1 FROM members m WHERE m.project_id=t.project_id AND m.user_id=?)'];
  const args=[userId];
  const keys=['project_id','status','priority','assignee_id','q','page','limit'];
  for (const key of query.keys()) if (!keys.includes(key)) fail(400,`Unknown query parameter: ${key}`);
  for (const key of ['project_id','assignee_id']) if (query.has(key)) {
    const id=integer(query.get(key),key);
    if (key==='project_id') requireProject(db,id,userId);
    clauses.push(`t.${key}=?`); args.push(id);
  }
  for (const [key,choices] of [['status',statuses],['priority',priorities]]) if (query.has(key)) {
    clauses.push(`t.${key}=?`); args.push(choice(query.get(key),key,choices));
  }
  if (query.has('q')) {
    const term=text(query.get('q'),'q',200);
    clauses.push('(instr(lower(t.title),lower(?))>0 OR instr(lower(t.description),lower(?))>0)');
    args.push(term,term);
  }
  const page=integer(query.get('page') ?? '1','page');
  const limit=integer(query.get('limit') ?? '50','limit');
  if (limit>100 || page>1000000) fail(400,'limit must be <=100 and page <=1000000');
  const where=' WHERE '+clauses.join(' AND ');
  const total=db.prepare('SELECT count(*) total FROM tasks t'+where).get(...args).total;
  const items=db.prepare(select+where+' ORDER BY t.id DESC LIMIT ? OFFSET ?').all(...args,limit,(page-1)*limit).map(present);
  return {items,total,page,limit};
}
export function comments(db,id,userId) {
  requireTask(db,id,userId);
  return db.prepare(`SELECT c.*,u.name author FROM comments c JOIN users u ON u.id=c.user_id
    WHERE c.task_id=? ORDER BY c.id DESC LIMIT 100`).all(id).reverse();
}
export function addComment(db,id,userId,b) {
  const t=requireTask(db,id,userId);
  fields(b,['body']);
  const body=text(b.body,'body',4000);
  return transaction(db, () => {
    const cid=Number(db.prepare('INSERT INTO comments(task_id,user_id,body) VALUES(?,?,?)').run(id,userId,body).lastInsertRowid);
    audit(db,t.project_id,userId,'comment.created',cid);
    return db.prepare('SELECT c.*,u.name author FROM comments c JOIN users u ON u.id=c.user_id WHERE c.id=?').get(cid);
  });
}
export function dashboard(db,userId) {
  const counts=db.prepare(`SELECT count(*) total,
    coalesce(sum(t.status='todo'),0) todo,coalesce(sum(t.status='in_progress'),0) in_progress,
    coalesce(sum(t.status='done'),0) done,
    coalesce(sum(t.status!='done' AND t.due_date<date('now')),0) overdue
    FROM tasks t JOIN members m ON m.project_id=t.project_id WHERE m.user_id=?`).get(userId);
  const projects=db.prepare('SELECT count(*) n FROM members WHERE user_id=?').get(userId).n;
  return {...counts,projects};
}
