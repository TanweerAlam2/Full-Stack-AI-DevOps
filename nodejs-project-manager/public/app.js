const $=id=>document.getElementById(id);
const state={user:null,projects:[],project:null,page:1,total:0,limit:20,register:false,editingTask:null};
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const label={todo:'To do',in_progress:'In progress',done:'Done'};
let noticeTimer;
function notice(message) {
  $('notice').textContent=message; $('notice').hidden=false;
  clearTimeout(noticeTimer); noticeTimer=setTimeout(()=>$('notice').hidden=true,7000);
}
function signedOut() {
  state.user=null;
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  $('workspace').hidden=true; $('auth-view').hidden=false;
}
async function api(path,options={}) {
  const response=await fetch('/api'+path,{...options,headers:{'Content-Type':'application/json',...options.headers},credentials:'same-origin'});
  const data=response.status===204?null:await response.json();
  if (!response.ok) {
    if (response.status===401) signedOut();
    throw new Error(data?.error||'Request failed');
  }
  return data;
}
function run(fn) {
  return async event=>{try{await fn(event);}catch(error){notice(error.message);}};
}
function formData(form) { return Object.fromEntries(new FormData(form)); }
function mode(register) {
  state.register=register;
  $('name-label').hidden=!register; $('auth-form').elements.name.required=register;
  $('login-tab').classList.toggle('active',!register); $('register-tab').classList.toggle('active',register);
  $('auth-heading').textContent=register?'Create your workspace account':'Welcome back';
  $('auth-submit').textContent=register?'Create account':'Sign in';
  $('auth-password').autocomplete=register?'new-password':'current-password';
}
$('login-tab').onclick=()=>mode(false);
$('register-tab').onclick=()=>mode(true);
$('auth-form').onsubmit=run(async event=>{
  event.preventDefault();
  const button=$('auth-submit'); button.disabled=true;
  try {
    const body=formData(event.target);
    if (!state.register) delete body.name;
    const data=await api('/auth/'+(state.register?'register':'login'),{method:'POST',body:JSON.stringify(body)});
    state.user=data.user; state.project=null; state.page=1;
    event.target.reset(); await enterWorkspace();
  } finally {button.disabled=false;}
});
async function enterWorkspace() {
  $('auth-view').hidden=true; $('workspace').hidden=false;
  $('user-name').textContent=state.user.name; $('user-email').textContent=state.user.email;
  await refresh();
}
$('logout').onclick=run(async()=>{await api('/auth/logout',{method:'POST'});signedOut();});
function selectedProject(){return state.projects.find(p=>p.id===state.project);}
async function refresh() {
  const [projects,stats]=await Promise.all([api('/projects'),api('/dashboard')]);
  state.projects=projects;
  if (state.project&&!selectedProject()) state.project=null;
  $('all-tasks').classList.toggle('selected',!state.project);
  $('project-list').innerHTML=projects.length?projects.map(p=>`<button class="nav-item ${p.id===state.project?'selected':''}" data-project="${p.id}">${escape(p.name)} <small>${p.completed_count}/${p.task_count} done</small></button>`).join(''):'<p class="hint">Create your first project using + above.</p>';
  const p=selectedProject();
  $('page-title').textContent=p?p.name:'All my projects';
  $('page-description').textContent=p?p.description:'A single view of the tasks across your projects.';
  $('project-settings').hidden=!p;
  $('new-task').disabled=!projects.length;
  $('stats').innerHTML=[['Total tasks',stats.total],['To do',stats.todo],['In progress',stats.in_progress],['Completed',stats.done],['Overdue',stats.overdue]].map(([name,count])=>`<article class="stat ${name==='Overdue'&&count?'alert':''}"><small>${name}</small><strong>${count}</strong></article>`).join('');
  await loadTasks();
}
async function loadTasks() {
  const params=new URLSearchParams({page:state.page,limit:state.limit});
  if (state.project) params.set('project_id',state.project);
  const q=$('search').value.trim(); if(q) params.set('q',q);
  if($('status-filter').value) params.set('status',$('status-filter').value);
  if($('priority-filter').value) params.set('priority',$('priority-filter').value);
  const data=await api('/tasks?'+params);
  state.total=data.total;
  if(state.page>1&&!data.items.length){state.page--;return loadTasks();}
  $('task-count').textContent=`${data.total} matching task${data.total===1?'':'s'}`;
  $('task-list').innerHTML=data.items.length?data.items.map(t=>`<article class="task-row"><div class="task-main"><button class="task-title" data-task="${t.id}">${escape(t.title)}</button><div class="task-meta"><span>${escape(t.project_name)}</span><span>${escape(t.assignee_name||'Unassigned')}</span>${t.due_date?`<span>Due ${escape(t.due_date)}</span>`:''}</div></div><span class="badge ${t.priority}">${escape(t.priority)} priority</span><span class="badge ${t.status}">${label[t.status]}</span><button class="secondary" data-task="${t.id}" aria-label="Edit ${escape(t.title)}">Open</button></article>`).join(''):'<div class="empty"><strong>No tasks to show</strong>Create a project and add a task, or adjust your filters.</div>';
  const pages=Math.max(1,Math.ceil(data.total/state.limit));
  $('page-info').textContent=`Page ${state.page} of ${pages}`;
  $('prev').disabled=state.page<=1; $('next').disabled=state.page>=pages;
}
$('all-tasks').onclick=run(async()=>{state.project=null;state.page=1;await refresh();});
$('project-list').onclick=run(async event=>{
  const button=event.target.closest('[data-project]');if(!button)return;
  state.project=Number(button.dataset.project);state.page=1;await refresh();
});
$('refresh').onclick=run(refresh);
$('filters').onsubmit=run(async event=>{event.preventDefault();state.page=1;await loadTasks();});
$('prev').onclick=run(async()=>{state.page--;await loadTasks();});
$('next').onclick=run(async()=>{state.page++;await loadTasks();});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
async function fillAssignees(projectId,selected='') {
  const items=await api(`/projects/${projectId}/members`);
  $('task-assignee').innerHTML='<option value="">Unassigned</option>'+items.map(u=>`<option value="${u.id}">${escape(u.name)}</option>`).join('');
  $('task-assignee').value=selected??'';
}
async function openTask(id=null) {
  const form=$('task-form');form.reset();
  state.editingTask=id;
  const task=id?await api('/tasks/'+id):null;
  $('task-heading').textContent=task?'Task details':'New task';
  $('delete-task').hidden=!task;$('discussion').hidden=!task;
  $('task-project').innerHTML=state.projects.map(p=>`<option value="${p.id}">${escape(p.name)}</option>`).join('');
  $('task-project').value=task?.project_id||state.project||state.projects[0]?.id||'';
  $('task-project').disabled=!!task;
  if (task) for (const name of ['id','title','description','status','priority','due_date']) form.elements[name].value=task[name]??'';
  await fillAssignees($('task-project').value,task?.assignee_id);
  if(task) await loadComments();
  $('task-dialog').showModal();
}
$('new-task').onclick=run(()=>openTask());
$('task-list').onclick=run(async event=>{const b=event.target.closest('[data-task]');if(b)await openTask(Number(b.dataset.task));});
$('task-project').onchange=run(()=>fillAssignees($('task-project').value));
$('task-form').onsubmit=run(async event=>{
  event.preventDefault();
  const b=formData(event.target);delete b.id;
  b.due_date=b.due_date||null;b.assignee_id=b.assignee_id?Number(b.assignee_id):null;
  if(state.editingTask)delete b.project_id;else b.project_id=Number(b.project_id);
  await api(state.editingTask?'/tasks/'+state.editingTask:'/tasks',{method:state.editingTask?'PATCH':'POST',body:JSON.stringify(b)});
  $('task-dialog').close();await refresh();
});
$('delete-task').onclick=run(async()=>{
  if(!confirm('Delete this task and its comments?'))return;
  await api('/tasks/'+state.editingTask,{method:'DELETE'});$('task-dialog').close();await refresh();
});
async function loadComments() {
  const items=await api(`/tasks/${state.editingTask}/comments`);
  $('comments').innerHTML=items.length?items.map(c=>`<article class="comment"><strong>${escape(c.author)}</strong> · <time>${escape(new Date(c.created_at).toLocaleString())}</time><p>${escape(c.body)}</p></article>`).join(''):'<p class="muted">No comments yet.</p>';
}
$('comment-form').onsubmit=run(async event=>{
  event.preventDefault();await api(`/tasks/${state.editingTask}/comments`,{method:'POST',body:JSON.stringify(formData(event.target))});event.target.reset();await loadComments();
});
async function openProject(edit=false) {
  const form=$('project-form');form.reset();
  const p=edit?selectedProject():null;
  const owner=!p||p.owner_id===state.user.id;
  $('project-heading').textContent=p?'Project settings':'Create project';
  form.elements.id.value=p?.id||'';form.elements.name.value=p?.name||'';form.elements.description.value=p?.description||'';
  form.elements.name.disabled=!owner;form.elements.description.disabled=!owner;
  $('save-project').hidden=!owner;$('delete-project').hidden=!p||!owner;$('project-team').hidden=!p;$('member-form').hidden=!owner;
  if(p)await loadTeam(p.id);
  $('project-dialog').showModal();
}
$('new-project').onclick=run(()=>openProject(false));
$('project-settings').onclick=run(()=>openProject(true));
$('project-form').onsubmit=run(async event=>{
  event.preventDefault();const b=formData(event.target);const id=b.id;delete b.id;
  const p=await api('/projects'+(id?'/'+id:''),{method:id?'PATCH':'POST',body:JSON.stringify(b)});
  state.project=p.id;state.page=1;$('project-dialog').close();await refresh();
});
$('delete-project').onclick=run(async()=>{
  if(!confirm('Delete this project, all its tasks, comments and activity? This cannot be undone.'))return;
  await api('/projects/'+$('project-form').elements.id.value,{method:'DELETE'});
  state.project=null;state.page=1;$('project-dialog').close();await refresh();
});
async function loadTeam(id) {
  const [members,activity]=await Promise.all([api(`/projects/${id}/members`),api(`/projects/${id}/activity`)]);
  const owner=selectedProject()?.owner_id===state.user.id;
  $('members').innerHTML=members.map(m=>`<div class="member-row"><div><strong>${escape(m.name)} · ${m.role}</strong><small>${escape(m.email)}</small></div>${owner&&m.role!=='owner'?`<button class="danger" data-remove="${m.id}">Remove</button>`:''}</div>`).join('');
  $('activity').innerHTML=activity.length?activity.map(a=>`<div class="activity-row"><strong>${escape(a.actor)}</strong> · ${escape(a.action)} ${a.entity_id?'#'+a.entity_id:''}<small>${escape(new Date(a.created_at).toLocaleString())}</small></div>`).join(''):'<p class="muted">No activity yet.</p>';
}
$('member-form').onsubmit=run(async event=>{
  event.preventDefault();const id=Number($('project-form').elements.id.value);
  await api(`/projects/${id}/members`,{method:'POST',body:JSON.stringify(formData(event.target))});
  event.target.reset();await loadTeam(id);
});
$('members').onclick=run(async event=>{
  const b=event.target.closest('[data-remove]');if(!b)return;
  if(!confirm('Remove this member and unassign their tasks in this project?'))return;
  const id=Number($('project-form').elements.id.value);
  await api(`/projects/${id}/members/${b.dataset.remove}`,{method:'DELETE'});await loadTeam(id);await refresh();
});
try {state.user=(await api('/auth/me')).user;await enterWorkspace();}
catch(error){if(error.message!=='Sign in required'&&!error.message.startsWith('Session expired'))notice(error.message);}
