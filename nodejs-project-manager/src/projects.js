import { fail, text, integer, fields } from './errors.js';
import { transaction, audit } from './db.js';
import { emailInput } from './auth.js';

export function requireProject(db, projectId, userId, owner = false) {
  const p = db.prepare(`SELECT p.* FROM projects p JOIN members m ON m.project_id=p.id
    WHERE p.id=? AND m.user_id=?`).get(projectId,userId);
  if (!p) fail(404, 'Project not found');
  if (owner && p.owner_id !== userId) fail(403, 'Only the project owner can do this');
  return p;
}
export function listProjects(db, userId) {
  return db.prepare(`SELECT p.*, (SELECT count(*) FROM tasks t WHERE t.project_id=p.id) task_count,
    (SELECT count(*) FROM tasks t WHERE t.project_id=p.id AND t.status='done') completed_count
    FROM projects p JOIN members m ON m.project_id=p.id WHERE m.user_id=? ORDER BY p.id DESC`).all(userId);
}
export function createProject(db, userId, body) {
  fields(body,['name','description']);
  const name = text(body.name,'name',120);
  const description = text(body.description ?? '', 'description',4000,false);
  return transaction(db, () => {
    const id = Number(db.prepare('INSERT INTO projects(name,description,owner_id) VALUES(?,?,?)').run(name,description,userId).lastInsertRowid);
    db.prepare('INSERT INTO members(project_id,user_id) VALUES(?,?)').run(id,userId);
    audit(db,id,userId,'project.created',id);
    return requireProject(db,id,userId);
  });
}
export function updateProject(db, id, userId, body) {
  const p = requireProject(db,id,userId,true);
  fields(body,['name','description']);
  if (!Object.keys(body).length) fail(400,'Provide at least one field');
  const name = body.name === undefined ? p.name : text(body.name,'name',120);
  const desc = body.description === undefined ? p.description : text(body.description,'description',4000,false);
  return transaction(db, () => {
    db.prepare('UPDATE projects SET name=?,description=? WHERE id=?').run(name,desc,id);
    audit(db,id,userId,'project.updated',id);
    return requireProject(db,id,userId);
  });
}
export function deleteProject(db,id,userId) {
  requireProject(db,id,userId,true);
  db.prepare('DELETE FROM projects WHERE id=?').run(id);
}
export function members(db,id,userId) {
  requireProject(db,id,userId);
  return db.prepare(`SELECT u.id,u.name,u.email, CASE WHEN p.owner_id=u.id THEN 'owner' ELSE 'member' END role
    FROM members m JOIN users u ON u.id=m.user_id JOIN projects p ON p.id=m.project_id
    WHERE m.project_id=? ORDER BY u.name`).all(id);
}
export function addMember(db,id,userId,body) {
  requireProject(db,id,userId,true);
  fields(body,['email']);
  const email=emailInput(body.email);
  const user=db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (!user) fail(404,'User not found; ask them to register first');
  if (db.prepare('SELECT 1 FROM members WHERE project_id=? AND user_id=?').get(id,user.id)) fail(409,'User is already a member');
  return transaction(db, () => {
    db.prepare('INSERT INTO members(project_id,user_id) VALUES(?,?)').run(id,user.id);
    audit(db,id,userId,'member.added',user.id);
    return members(db,id,userId);
  });
}
export function removeMember(db,id,userId,target) {
  const p=requireProject(db,id,userId,true);
  integer(target,'user id');
  if (p.owner_id === target) fail(400,'Project owner cannot be removed');
  if (!db.prepare('SELECT 1 FROM members WHERE project_id=? AND user_id=?').get(id,target)) fail(404,'Member not found');
  transaction(db, () => {
    db.prepare("UPDATE tasks SET assignee_id=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE project_id=? AND assignee_id=?").run(id,target);
    db.prepare('DELETE FROM members WHERE project_id=? AND user_id=?').run(id,target);
    audit(db,id,userId,'member.removed',target);
  });
}
export function projectActivity(db,id,userId) {
  requireProject(db,id,userId);
  return db.prepare(`SELECT a.*,u.name actor FROM activity a JOIN users u ON u.id=a.user_id
    WHERE a.project_id=? ORDER BY a.id DESC LIMIT 100`).all(id);
}
