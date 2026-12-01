(function () {
  'use strict';

  const config = window.APP_CONFIG || {};
  const apiBase = (config.apiBaseUrl || '/api').replace(/\/+$/, '');
  const DATA_REFRESH_MS = 60000;
  const CLOCK_REFRESH_MS = 15000;

  const $ = (id) => document.getElementById(id);
  const status = $('status');

  let version = null;
  let deployments = [];

  function setStatus(message, isError) {
    status.textContent = message || '';
    status.classList.toggle('error', Boolean(isError));
  }

  async function api(path) {
    const res = await fetch(apiBase + path, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Request failed (${res.status})`);
    }
    return data;
  }

  // Only ever link to absolute https URLs supplied by the API.
  function safeUrl(url) {
    return typeof url === 'string' && /^https:\/\/[^\s]+$/.test(url) ? url : null;
  }

  function commitUrl(sha) {
    const repo = version && safeUrl(version.repoUrl);
    return repo && /^[0-9a-f]{7,40}$/.test(sha || '') ? `${repo}/commit/${sha}` : null;
  }

  function link(text, url) {
    const safe = safeUrl(url);
    if (!safe) {
      const span = document.createElement('span');
      span.textContent = text;
      return span;
    }
    const a = document.createElement('a');
    a.href = safe;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = text;
    return a;
  }

  function parseDate(value) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function ago(value) {
    const d = parseDate(value);
    if (!d) return '';
    const minutes = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
    const days = Math.floor(hours / 24);
    return `${days} days ago`;
  }

  function formatTime(value) {
    const d = parseDate(value);
    return d
      ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
      : value || '\u2013';
  }

  function formatDuration(seconds) {
    const s = Number(seconds);
    if (!Number.isFinite(s) || s <= 0) return '\u2013';
    const m = Math.floor(s / 60);
    return m ? `${m}m ${s % 60}s` : `${s}s`;
  }

  function isLocal() {
    return !version || version.commitSha === 'local';
  }

  function renderCurrent() {
    if (!version) return;
    const shaEl = $('current-sha');
    shaEl.textContent = version.shortSha;
    const url = commitUrl(version.commitSha);
    if (url) shaEl.href = url;
    else shaEl.removeAttribute('href');

    $('current-message').textContent = isLocal()
      ? 'Local build \u2013 not deployed by the pipeline'
      : version.commitMessage;
    $('current-author').textContent = version.commitAuthor;
    $('current-time').textContent = formatTime(version.deployedAt);
    $('current-age').textContent = isLocal() ? '' : `Deployed ${ago(version.deployedAt)}`;
    $('current-run').replaceChildren(
      link(isLocal() ? 'local' : `GitHub Actions run #${version.runNumber}`, version.runUrl),
    );
    $('current-env').textContent = `${version.environment} \u00b7 ${version.region}`;
    $('current-version').textContent = `v${version.appVersion}`;
  }

  function cell(content, className) {
    const td = document.createElement('td');
    if (className) td.className = className;
    if (content instanceof Node) td.append(content);
    else td.textContent = content;
    return td;
  }

  function renderHistory() {
    const body = $('history');
    body.replaceChildren();
    for (const d of deployments) {
      const tr = document.createElement('tr');
      if (version && d.commitSha === version.commitSha && String(d.runId) === String(version.runId)) {
        tr.className = 'live';
      }
      const when = document.createElement('span');
      when.textContent = ago(d.deployedAt);
      when.title = formatTime(d.deployedAt);
      const badge = document.createElement('span');
      badge.className = `badge badge-${d.status === 'success' ? 'ok' : 'other'}`;
      badge.textContent = tr.className === 'live' ? 'live' : d.status || 'unknown';

      tr.append(
        cell(link(`#${d.runNumber}`, d.runUrl)),
        cell(link(d.shortSha || '', commitUrl(d.commitSha)), 'mono'),
        cell(d.commitMessage || '', 'msg'),
        cell(d.commitAuthor || ''),
        cell(when),
        cell(formatDuration(d.durationSeconds)),
        cell(badge),
      );
      body.append(tr);
    }
    $('history-count').textContent = deployments.length
      ? `${deployments.length} deployment${deployments.length === 1 ? '' : 's'}`
      : '';
    if (!deployments.length && !status.classList.contains('error')) {
      setStatus('No deployments recorded yet. The pipeline adds one after each successful deploy.');
    }
  }

  async function loadHealth() {
    const pill = $('health');
    try {
      await api('/health');
      pill.textContent = 'API healthy';
      pill.className = 'pill pill-ok';
    } catch {
      pill.textContent = 'API unreachable';
      pill.className = 'pill pill-bad';
    }
  }

  async function load() {
    try {
      [version, deployments] = await Promise.all([api('/version'), api('/deployments')]);
      setStatus('');
    } catch (err) {
      setStatus(`Could not load deployment data: ${err.message}`, true);
    }
    renderCurrent();
    renderHistory();
    loadHealth();
  }

  load();
  setInterval(load, DATA_REFRESH_MS);
  setInterval(() => {
    renderCurrent();
    renderHistory();
  }, CLOCK_REFRESH_MS);
})();
