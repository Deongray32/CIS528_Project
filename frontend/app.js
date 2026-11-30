(function () {
  'use strict';

  const config = window.APP_CONFIG || {};
  const apiBase = (config.apiBaseUrl || '/api').replace(/\/+$/, '');

  const form = document.getElementById('new-todo-form');
  const input = document.getElementById('new-todo-title');
  const list = document.getElementById('todo-list');
  const status = document.getElementById('status');
  const count = document.getElementById('count');

  let todos = [];

  function setStatus(message, isError) {
    status.textContent = message || '';
    status.classList.toggle('error', Boolean(isError));
  }

  async function api(path, options) {
    const res = await fetch(apiBase + path, {
      ...options,
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Request failed (${res.status})`);
    }
    return data;
  }

  function render() {
    list.replaceChildren();
    for (const todo of todos) {
      const li = document.createElement('li');
      li.className = todo.completed ? 'done' : '';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = todo.completed;
      checkbox.setAttribute('aria-label', `Mark "${todo.title}" as done`);
      checkbox.addEventListener('change', () => toggleTodo(todo, checkbox.checked));

      const title = document.createElement('span');
      title.className = 'title';
      title.textContent = todo.title;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete';
      del.textContent = '\u00d7';
      del.setAttribute('aria-label', `Delete "${todo.title}"`);
      del.addEventListener('click', () => deleteTodo(todo));

      li.append(checkbox, title, del);
      list.append(li);
    }
    const remaining = todos.filter((t) => !t.completed).length;
    count.textContent = todos.length
      ? `${remaining} of ${todos.length} remaining`
      : 'Nothing to do yet.';
  }

  async function loadTodos() {
    setStatus('Loading\u2026');
    try {
      todos = await api('/todos');
      setStatus('');
    } catch (err) {
      setStatus(err.message, true);
    }
    render();
  }

  async function addTodo(title) {
    try {
      const todo = await api('/todos', { method: 'POST', body: JSON.stringify({ title }) });
      todos.push(todo);
      setStatus('');
      render();
    } catch (err) {
      setStatus(err.message, true);
    }
  }

  async function toggleTodo(todo, completed) {
    try {
      const updated = await api(`/todos/${encodeURIComponent(todo.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ completed }),
      });
      todos = todos.map((t) => (t.id === updated.id ? updated : t));
      setStatus('');
    } catch (err) {
      setStatus(err.message, true);
    }
    render();
  }

  async function deleteTodo(todo) {
    try {
      await api(`/todos/${encodeURIComponent(todo.id)}`, { method: 'DELETE' });
      todos = todos.filter((t) => t.id !== todo.id);
      setStatus('');
    } catch (err) {
      setStatus(err.message, true);
    }
    render();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) return;
    input.value = '';
    addTodo(title);
  });

  loadTodos();
})();
