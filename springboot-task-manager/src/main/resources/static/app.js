"use strict";
const el = id => document.getElementById(id);
let currentPage = 0, editingId = null, lastPage = 0, loading = false;
async function api(path, options = {}) {
  const response = await fetch("/api/tasks" + path, {
    ...options, headers: { "Content-Type": "application/json", ...options.headers }
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.fields ? Object.values(body.fields).join("; ") :
      body.detail || "Request failed (" + response.status + ")");
  }
  return response.status === 204 ? null : response.json();
}
function resetForm() {
  editingId = null; el("task-form").reset(); el("form-title").textContent = "Create task";
  el("cancel").hidden = true;
}
async function load() {
  if (loading) return;
  loading = true; el("message").textContent = "";
  try {
    const query = new URLSearchParams({page: currentPage, size: 20});
    if (el("filter").value) query.set("status", el("filter").value);
    let data = await api("?" + query);
    lastPage = Math.max(0, data.totalPages - 1);
    if (currentPage > lastPage) {
      currentPage = lastPage; query.set("page", currentPage); data = await api("?" + query);
    }
    el("tasks").replaceChildren();
    for (const task of data.content) {
      const card = document.createElement("article");
      const title = document.createElement("h3"); title.textContent = task.title;
      const description = document.createElement("p"); description.textContent = task.description;
      const meta = document.createElement("p");
      meta.textContent = task.status + (task.dueDate ? " · Due " + task.dueDate : "");
      const edit = document.createElement("button"); edit.textContent = "Edit";
      edit.onclick = () => {
        editingId = task.id;
        for (const key of ["title","description","status","dueDate"]) el(key).value = task[key] || "";
        el("form-title").textContent = "Edit task #" + task.id;
        el("cancel").hidden = false; el("title").focus();
      };
      const remove = document.createElement("button"); remove.textContent = "Delete";
      remove.onclick = async () => {
        if (!confirm("Delete this task?")) return;
        remove.disabled = true;
        try { await api("/" + task.id, {method:"DELETE"}); if (editingId === task.id) resetForm(); await load(); }
        catch (error) { el("message").textContent = error.message; }
        finally { remove.disabled = false; }
      };
      card.append(title, description, meta, edit, remove); el("tasks").append(card);
    }
    if (!data.content.length) el("tasks").textContent = "No tasks yet.";
    el("page").textContent = `Page ${currentPage + 1} of ${Math.max(1,data.totalPages)} · ${data.totalElements} tasks`;
    el("previous").disabled = currentPage === 0; el("next").disabled = currentPage >= lastPage;
  } catch (error) { el("message").textContent = error.message; }
  finally { loading = false; }
}
el("task-form").onsubmit = async event => {
  event.preventDefault(); el("save").disabled = true;
  try {
    const body = {};
    for (const key of ["title","description","status"]) body[key] = el(key).value;
    body.dueDate = el("dueDate").value || null;
    await api(editingId === null ? "" : "/" + editingId, {
      method: editingId === null ? "POST" : "PUT", body: JSON.stringify(body)
    });
    resetForm(); await load();
  } catch (error) { el("message").textContent = error.message; }
  finally { el("save").disabled = false; }
};
el("cancel").onclick = resetForm;
el("filter").onchange = () => { currentPage = 0; load(); };
el("previous").onclick = () => { if (!loading && currentPage > 0) {currentPage--; load();} };
el("next").onclick = () => { if (!loading && currentPage < lastPage) {currentPage++; load();} };
load();
