/* ═══════════════════════════════════════════════════════════════
   AI MANAGER — Frontend Application
   ═══════════════════════════════════════════════════════════════ */

// ─── STATE ──────────────────────────────────────────────────────

let currentPage = 'dashboard';
let state = {
    clients: [],
    team: [],
    projects: [],
    tasks: [],
    dashboard: null,
    chatMessages: [],
    currentProjectId: null
};

// ─── INIT ───────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    setupNavigation();
    setupModal();
    checkAIStatus();
    loadPage('dashboard');
    loadUserInfo();

    // Check AI status every 30s
    setInterval(checkAIStatus, 30000);
});

async function loadUserInfo() {
    const res = await api('/api/auth/me');
    if (res && res.success) {
        const u = res.user;
        const roleLabel = u.role === 'admin' ? '🛡 Admin' : '👤 Team Leader';
        document.getElementById('user-role-label').textContent = roleLabel;
        document.getElementById('user-name-label').textContent = u.username;
        document.getElementById('user-team-label').textContent = u.team_name || u.department_name || 'All Departments';
    }
}

async function logoutUser() {
    await api('/api/auth/logout', 'POST');
    window.location.href = '/login';
}


// ─── NAVIGATION ─────────────────────────────────────────────────

function setupNavigation() {
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = link.dataset.page;
            loadPage(page);
        });
    });
}

function loadPage(page) {
    currentPage = page;

    // Update nav
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    const activeLink = document.querySelector(`[data-page="${page}"]`);
    if (activeLink) activeLink.classList.add('active');

    // Update title
    const titles = {
        dashboard: 'Dashboard',
        clients: 'Clients',
        team: 'Team Members',
        projects: 'Projects',
        chat: 'AI Chat',
        reports: 'Reports'
    };
    document.getElementById('page-title').textContent = titles[page] || page;

    // Render page
    const content = document.getElementById('page-content');
    content.style.animation = 'none';
    content.innerHTML = '<div class="loading-overlay" style="min-height: 60vh; display: flex; align-items: center; justify-content: center;"><div class="loading-spinner"></div></div>';
    content.offsetHeight; // trigger reflow
    content.style.animation = 'fadeIn 0.3s ease';

    switch (page) {
        case 'dashboard': renderDashboard(); break;
        case 'clients': renderClients(); break;
        case 'team': renderTeam(); break;
        case 'projects': renderProjects(); break;
        case 'chat': renderChat(); break;
        case 'profile': renderProfile(); break;
        case 'reports': renderReports(); break;
    }
}


// ─── API HELPERS ────────────────────────────────────────────────

async function api(url, method = 'GET', body = null) {
    const opts = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (body) opts.body = JSON.stringify(body);

    try {
        const res = await fetch(url, opts);
        return await res.json();
    } catch (err) {
        console.error('API Error:', err);
        return null;
    }
}

async function checkAIStatus() {
    const data = await api('/api/ai/status');
    const statusEl = document.getElementById('ai-status');
    if (data && data.online) {
        statusEl.innerHTML = '<div class="status-dot online"></div><span>AI Online</span>';
    } else {
        statusEl.innerHTML = '<div class="status-dot offline"></div><span>AI Offline</span>';
    }
}


// ─── MODAL ──────────────────────────────────────────────────────

function setupModal() {
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
        if (e.target === e.currentTarget) closeModal();
    });
}

function openModal(title, bodyHTML) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHTML;
    document.getElementById('modal-overlay').classList.add('show');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('show');
}


// ─── DASHBOARD ──────────────────────────────────────────────────

async function renderDashboard() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div></div>';

    const data = await api('/api/dashboard');
    if (!data) return;

    state.dashboard = data;
    const s = data.stats;
    const progress = s.total_tasks > 0 ? Math.round((s.completed_tasks / s.total_tasks) * 100) : 0;
    const now = new Date();
    const greeting = now.getHours() < 12 ? 'Good Morning' : now.getHours() < 17 ? 'Good Afternoon' : 'Good Evening';
    const dateStr = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    const projectRows = data.recent_projects.length === 0
        ? `<div class="empty-state" style="padding:40px 20px">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <p style="margin-top:10px">No projects yet</p>
           </div>`
        : data.recent_projects.slice(0, 5).map(p => {
            const pct = p.total_tasks > 0 ? Math.round((p.completed_tasks / p.total_tasks) * 100) : 0;
            const colors = { planning: '#94a3b8', in_progress: '#fbbf24', review: '#a78bfa', completed: '#4ade80' };
            const col = colors[p.status] || '#555';
            return `
            <div onclick="viewProject(${p.id})" style="padding:13px 18px; border-bottom:1px solid var(--border-dim); cursor:pointer; transition:background 0.15s;" onmouseover="this.style.background='var(--bg-hover)'" onmouseout="this.style.background=''">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:7px;">
                    <div style="font-size:13.5px; font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:60%;">${p.title}</div>
                    <span style="font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; color:${col}; background:${col}18; padding:2px 8px; border-radius:20px;">${p.status.replace('_', ' ')}</span>
                </div>
                <div style="display:flex; align-items:center; gap:10px;">
                    <div style="flex:1; background:var(--bg-overlay); border-radius:100px; height:4px;">
                        <div style="width:${pct}%; height:100%; border-radius:100px; background:${col}; transition:width 0.5s;"></div>
                    </div>
                    <span style="font-size:11px; color:var(--text-muted); white-space:nowrap;">${pct}%</span>
                </div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:5px;">${p.client_name || 'No client'} · ${p.completed_tasks || 0}/${p.total_tasks || 0} tasks</div>
            </div>`;
        }).join('');

    const taskColor = { todo: '#555', in_progress: '#fbbf24', review: '#a78bfa', done: '#4ade80' };
    const taskRows = data.recent_tasks.length === 0
        ? `<div class="empty-state" style="padding:40px 20px"><p>No tasks yet</p></div>`
        : data.recent_tasks.slice(0, 7).map(t => {
            const col = taskColor[t.status] || '#555';
            return `<div style="display:flex; align-items:center; gap:12px; padding:11px 18px; border-bottom:1px solid var(--border-dim);">
                <div style="width:8px; height:8px; border-radius:50%; background:${col}; flex-shrink:0; box-shadow:0 0 6px ${col}60;"></div>
                <div style="flex:1; min-width:0;">
                    <div style="font-size:13px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${t.title}</div>
                    <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${t.project_title || '—'} ${t.assigned_name ? '· ' + t.assigned_name : ''}</div>
                </div>
                <span style="font-size:10px; font-weight:600; text-transform:uppercase; color:${col};">${t.status.replace('_', ' ')}</span>
            </div>`;
        }).join('');

    content.innerHTML = `
        <!-- Header Greeting -->
        <div style="margin-bottom:24px; display:flex; align-items:flex-end; justify-content:space-between; flex-wrap:wrap; gap:12px;">
            <div>
                <div style="font-size:22px; font-weight:800; letter-spacing:-0.5px;">${greeting} 👋</div>
                <div style="font-size:13px; color:var(--text-muted); margin-top:3px;">${dateStr} — Here's what's happening today.</div>
            </div>
            <button class="btn btn-secondary" onclick="showEmailSimulationModal()" style="display:flex; align-items:center; gap:8px;">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                Live Inbox
            </button>
        </div>

        <!-- KPI Strip -->
        <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:14px; margin-bottom:24px;">
            ${[
            { label: 'Active Projects', val: s.total_projects, icon: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>', col: '#94a3b8' },
            { label: 'Team Members', val: s.total_team, icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>', col: '#94a3b8' },
            { label: 'Tasks Done', val: s.completed_tasks, icon: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', col: '#4ade80' },
            { label: 'Clients', val: s.total_clients, icon: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', col: '#94a3b8' }
        ].map(k => `
                <div style="background:var(--bg-elevated); border:1px solid var(--border-soft); border-radius:12px; padding:20px 18px; position:relative; overflow:hidden; transition:border-color 0.2s;" onmouseover="this.style.borderColor='var(--border-bright)'" onmouseout="this.style.borderColor='var(--border-soft)'">
                    <div style="position:absolute; top:16px; right:16px; width:32px; height:32px; border-radius:8px; background:${k.col}18; display:flex; align-items:center; justify-content:center; color:${k.col};">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${k.icon}</svg>
                    </div>
                    <div style="font-size:30px; font-weight:800; letter-spacing:-1px; line-height:1; margin-bottom:6px; color:var(--text-primary);">${k.val}</div>
                    <div style="font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:0.6px; color:var(--text-muted);">${k.label}</div>
                </div>`
        ).join('')}
        </div>

        <!-- Progress Bar Full Width -->
        <div style="background:var(--bg-elevated); border:1px solid var(--border-soft); border-radius:12px; padding:18px 22px; margin-bottom:24px; display:flex; align-items:center; gap:20px;">
            <div style="flex:1;">
                <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
                    <span style="font-size:13px; font-weight:600; color:var(--text-primary);">Overall Project Completion</span>
                    <span style="font-size:13px; font-weight:700; color:var(--text-primary);">${progress}%</span>
                </div>
                <div style="height:7px; background:var(--bg-overlay); border-radius:100px; overflow:hidden;">
                    <div style="width:${progress}%; height:100%; background:linear-gradient(90deg, #4ade80, #22d3ee); border-radius:100px; transition:width 0.8s cubic-bezier(0.4,0,0.2,1);"></div>
                </div>
            </div>
            <div style="text-align:right; flex-shrink:0;">
                <div style="font-size:12px; color:var(--text-muted);">${s.completed_tasks} of ${s.total_tasks} tasks</div>
                <div style="font-size:11px; color:${progress >= 75 ? '#4ade80' : progress >= 40 ? '#fbbf24' : '#f87171'}; font-weight:600; margin-top:2px;">${progress >= 75 ? '🟢 On Track' : progress >= 40 ? '🟡 In Progress' : '🔴 Needs Attention'}</div>
            </div>
        </div>

        <!-- 2-Column: Projects + Tasks -->
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:20px;">
            <!-- Recent Projects -->
            <div style="background:var(--bg-elevated); border:1px solid var(--border-soft); border-radius:12px; overflow:hidden;">
                <div style="padding:16px 18px; border-bottom:1px solid var(--border-dim); display:flex; align-items:center; justify-content:space-between;">
                    <span style="font-size:13.5px; font-weight:700;">Recent Projects</span>
                    <button class="btn btn-sm btn-secondary" onclick="loadPage('projects')">View All</button>
                </div>
                ${projectRows}
            </div>

            <!-- Active Tasks -->
            <div style="background:var(--bg-elevated); border:1px solid var(--border-soft); border-radius:12px; overflow:hidden;">
                <div style="padding:16px 18px; border-bottom:1px solid var(--border-dim); display:flex; align-items:center; justify-content:space-between;">
                    <span style="font-size:13.5px; font-weight:700;">Active Tasks</span>
                    <div style="display:flex; gap:6px;">
                        ${['in_progress', 'review', 'todo'].map(s => `<span style="font-size:10px; color:${taskColor[s]}; background:${taskColor[s]}18; padding:2px 7px; border-radius:20px; font-weight:700;">${s.replace('_', ' ')}</span>`).join('')}
                    </div>
                </div>
                ${taskRows}
            </div>
        </div>
    `;
}


// ─── CLIENTS ────────────────────────────────────────────────────

async function renderClients() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div>Loading clients...</div>';

    state.clients = await api('/api/clients') || [];

    content.innerHTML = `
    <div class="section-header" >
            <span class="section-title">${state.clients.length} Client${state.clients.length !== 1 ? 's' : ''}</span>
            <button class="btn btn-primary" onclick="showAddClientModal()">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Add Client
            </button>
        </div>

    ${state.clients.length === 0 ?
            `<div class="empty-state">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                <h3>No clients yet</h3>
                <p>Add your first client to get started</p>
                <button class="btn btn-primary" onclick="showAddClientModal()">Add Client</button>
            </div>`
            :
            `<table class="data-table">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Company</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${state.clients.map(c => `
                        <tr>
                            <td><strong>${c.name}</strong></td>
                            <td>${c.company || '-'}</td>
                            <td>${c.email || '-'}</td>
                            <td>${c.phone || '-'}</td>
                            <td>
                                <div class="btn-group">
                                    <button class="btn btn-sm btn-secondary" onclick="viewClient(${c.id})">View</button>
                                    <button class="btn btn-sm btn-danger" onclick="deleteClient(${c.id})">Delete</button>
                                </div>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`
        }
`;
}

function showAddClientModal() {
    openModal('Add New Client', `
    <form onsubmit="submitClient(event)">
            <div class="form-row">
                <div class="form-group">
                    <label>Name *</label>
                    <input type="text" class="form-control" id="client-name" required>
                </div>
                <div class="form-group">
                    <label>Company</label>
                    <input type="text" class="form-control" id="client-company">
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" class="form-control" id="client-email">
                </div>
                <div class="form-group">
                    <label>Phone</label>
                    <input type="text" class="form-control" id="client-phone">
                </div>
            </div>
            <div class="form-group">
                <label>Requirements</label>
                <textarea class="form-control" id="client-requirements" placeholder="What does the client need?"></textarea>
            </div>
            <div class="form-group">
                <label>Notes</label>
                <textarea class="form-control" id="client-notes" placeholder="Additional notes..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%;">Add Client</button>
        </form>
    `);
}

async function submitClient(e) {
    e.preventDefault();
    await api('/api/clients', 'POST', {
        name: document.getElementById('client-name').value,
        company: document.getElementById('client-company').value,
        email: document.getElementById('client-email').value,
        phone: document.getElementById('client-phone').value,
        requirements: document.getElementById('client-requirements').value,
        notes: document.getElementById('client-notes').value
    });
    closeModal();
    renderClients();
}

async function viewClient(id) {
    const client = await api(`/api/clients/${id}`);
    if (!client) return;
    openModal(client.name, `
    <div style = "display: flex; flex-direction: column; gap: 16px;" >
            <div><strong>Company:</strong> ${client.company || 'N/A'}</div>
            <div><strong>Email:</strong> ${client.email || 'N/A'}</div>
            <div><strong>Phone:</strong> ${client.phone || 'N/A'}</div>
            <div><strong>Requirements:</strong><br><div class="card" style="margin-top: 8px; white-space: pre-wrap;">${client.requirements || 'No requirements specified'}</div></div>
            <div><strong>Notes:</strong><br><div class="card" style="margin-top: 8px; white-space: pre-wrap;">${client.notes || 'No notes'}</div></div>
            <div style="color: var(--text-muted); font-size: 12px;">Added: ${new Date(client.created_at).toLocaleDateString()}</div>
        </div>
    `);
}

async function deleteClient(id) {
    if (confirm('Are you sure you want to delete this client?')) {
        await api(`/api/clients/${id}`, 'DELETE');
        renderClients();
    }
}


// ─── TEAM ───────────────────────────────────────────────────────

async function renderTeam() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div>Loading team...</div>';

    state.team = await api('/api/team') || [];

    content.innerHTML = `
    <div class="section-header" >
            <span class="section-title">${state.team.length} Team Member${state.team.length !== 1 ? 's' : ''}</span>
            <button class="btn btn-primary" onclick="showAddMemberModal()">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Add Member
            </button>
        </div>

    ${state.team.length === 0 ?
            `<div class="empty-state">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                <h3>No team members yet</h3>
                <p>Add your team members to start assigning tasks</p>
                <button class="btn btn-primary" onclick="showAddMemberModal()">Add Member</button>
            </div>`
            :
            `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px;">
                ${state.team.map(m => {
                const wl = m.workload || 0;
                const wlClass = wl <= 2 ? 'workload-low' : wl <= 4 ? 'workload-medium' : 'workload-high';
                const wlPct = Math.min(wl * 20, 100);
                const colors = ['#6366f1', '#a855f7', '#06b6d4', '#22c55e', '#f59e0b', '#ef4444'];
                const color = colors[m.id % colors.length];
                return `
                    <div class="card" style="cursor: pointer; background: var(--bg-elevated); border: 1px solid var(--border-soft); border-radius: 12px; padding: 20px 18px; position: relative; transition: all 0.2s ease;" onmouseover="this.style.borderColor='var(--border-bright)'; this.style.transform='translateY(-2px)';" onmouseout="this.style.borderColor='var(--border-soft)'; this.style.transform='none';" onclick="viewMember(${m.id})">
                        <div style="display: flex; gap: 16px; align-items: center; margin-bottom: 20px;">
                            <div class="avatar" style="background: ${color}22; color: ${color}; width: 52px; height: 52px; font-size: 20px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-weight: 700; box-shadow: 0 4px 12px ${color}15;">${m.name.charAt(0).toUpperCase()}</div>
                            <div style="flex: 1; min-width: 0;">
                                <div style="font-weight: 700; font-size: 16px; color: var(--text-primary); margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${m.name}</div>
                                <div style="font-size: 13px; color: var(--text-muted);">${m.role || 'Team Member'}</div>
                            </div>
                            <span class="badge badge-${m.availability}" style="margin-left: auto;">${m.availability === 'on_leave' ? 'On Leave' : m.availability.charAt(0).toUpperCase() + m.availability.slice(1)}</span>
                        </div>

                        <div style="background: var(--bg-overlay); border-radius: 8px; padding: 12px; margin-bottom: 16px; min-height: 40px; display: flex; flex-direction: column; justify-content: center;">
                            <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.5px; margin-bottom: 8px;">Top Skills</div>
                            <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                                ${m.skills ? m.skills.split(',').map(s => '<span class="chip">' + s.trim() + '</span>').join('') : '<span style="color:var(--text-muted); font-size: 12px;">No skills listed</span>'}
                            </div>
                        </div>

                        <div class="workload-bar ${wlClass}" style="margin-bottom: 16px;">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                                <span style="font-size: 12px; color: var(--text-muted); font-weight: 500;">Current Workload</span>
                                <span style="font-size: 12px; font-weight: 700; color: var(--text-primary);">${wl} ${wl === 1 ? 'task' : 'tasks'}</span>
                            </div>
                            <div class="bar" style="height: 6px; background: var(--bg-overlay); border-radius: 100px; overflow: hidden;"><div class="bar-fill" style="width: ${wlPct}%; height: 100%; border-radius: 100px; transition: width 0.5s;"></div></div>
                        </div>

                        <div style="display: flex; justify-content: flex-end; padding-top: 12px; border-top: 1px solid var(--border-dim);">
                            <button class="btn btn-sm" style="background: rgba(239, 68, 68, 0.05); color: #f87171; border-color: rgba(239, 68, 68, 0.15); transition: all 0.2s ease;" onmouseover="this.style.background='#ef4444'; this.style.color='#fff';" onmouseout="this.style.background='rgba(239, 68, 68, 0.05)'; this.style.color='#f87171';" onclick="event.stopPropagation(); deleteMember(${m.id})">
                                Remove Member
                            </button>
                        </div>
                    </div>
                    `;
            }).join('')}
            </div>`
        }
`;
}

function showAddMemberModal() {
    openModal('Add Team Member', `
    <form onsubmit="submitMember(event)">
            <div class="form-row">
                <div class="form-group">
                    <label>Name *</label>
                    <input type="text" class="form-control" id="member-name" required>
                </div>
                <div class="form-group">
                    <label>Role</label>
                    <input type="text" class="form-control" id="member-role" placeholder="e.g. Frontend Dev">
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" class="form-control" id="member-email">
                </div>
                <div class="form-group">
                    <label>Availability</label>
                    <select class="form-control" id="member-availability">
                        <option value="available">Available</option>
                        <option value="busy">Busy</option>
                        <option value="on_leave">On Leave</option>
                    </select>
                </div>
            </div>
            <div class="form-group">
                <label>Skills</label>
                <input type="text" class="form-control" id="member-skills" placeholder="e.g. Python, React, SQL">
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%;">Add Member</button>
        </form>
    `);
}

async function submitMember(e) {
    e.preventDefault();
    await api('/api/team', 'POST', {
        name: document.getElementById('member-name').value,
        email: document.getElementById('member-email').value,
        role: document.getElementById('member-role').value,
        skills: document.getElementById('member-skills').value,
        availability: document.getElementById('member-availability').value
    });
    closeModal();
    renderTeam();
}

async function viewMember(id) {
    const member = await api(`/api/team/${id}`);
    if (!member) return;
    openModal(member.name, `
    <div style = "display: flex; flex-direction: column; gap: 16px;" >
            <div><strong>Role:</strong> ${member.role || 'N/A'}</div>
            <div><strong>Email:</strong> ${member.email || 'N/A'}</div>
            <div><strong>Skills:</strong> ${member.skills || 'N/A'}</div>
            <div><strong>Availability:</strong> <span class="badge badge-${member.availability}">${member.availability}</span></div>
            <div><strong>Current Workload:</strong> ${member.workload || 0} tasks</div>
        </div>
    `);
}

async function deleteMember(id) {
    if (confirm('Are you sure you want to remove this team member?')) {
        await api(`/api/team/${id}`, 'DELETE');
        renderTeam();
    }
}


// ─── PROJECTS ───────────────────────────────────────────────────

async function renderProjects() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div>Loading projects...</div>';

    state.projects = await api('/api/projects') || [];
    state.clients = await api('/api/clients') || [];

    content.innerHTML = `
    <div class="section-header" >
            <span class="section-title">${state.projects.length} Project${state.projects.length !== 1 ? 's' : ''}</span>
            <button class="btn btn-primary" onclick="showAddProjectModal()">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                New Project
            </button>
        </div>

    ${state.projects.length === 0 ?
            `<div class="empty-state">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                <h3>No projects yet</h3>
                <p>Create your first project and let AI break it down into tasks</p>
                <button class="btn btn-primary" onclick="showAddProjectModal()">Create Project</button>
            </div>`
            :
            `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px;">
                ${state.projects.map(p => {
                const progress = p.total_tasks > 0 ? Math.round((p.completed_tasks / p.total_tasks) * 100) : 0;
                return `
                    <div class="card" style="cursor: pointer;" onclick="viewProject(${p.id})">
                        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 12px;">
                            <div style="padding-right: 12px; min-width: 0;">
                                <div class="text-truncate" style="font-weight: 700; font-size: 16px; margin-bottom: 4px; color: var(--text-primary); line-height: 1.3;">${p.title}</div>
                                <div class="text-truncate" style="font-size: 13px; color: var(--text-muted);">${p.client_name ? p.client_name + (p.client_company ? ' - ' + p.client_company : '') : 'No client'}</div>
                            </div>
                            <span class="badge badge-${p.status ? p.status.toLowerCase() : 'todo'}">${p.status}</span>
                        </div>
                        ${p.description ? `<p class="text-line-clamp-2" style="font-size: 13px; color: var(--text-muted); margin-bottom: 20px; line-height: 1.5;">${p.description}</p>` : ''}
                        
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <span style="font-size: 12px; font-weight: 500; color: var(--text-muted);">Progress</span>
                            <span style="font-size: 12px; font-weight: 700; color: var(--text-primary);">${progress}%</span>
                        </div>
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${progress}%"></div>
                        </div>

                        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 16px; padding-top: 12px; border-top: 1px dashed var(--border-soft); font-size: 12px; color: var(--text-muted);">
                            <span style="font-weight: 500;">${p.total_tasks || 0} tasks</span>
                            <div style="display: flex; gap: 8px; align-items: center;">
                                ${p.deadline ? `<span>Due: ${p.deadline}</span>` : ''}
                                <span class="badge badge-${p.priority ? p.priority.toLowerCase() : 'low'}">${p.priority}</span>
                            </div>
                        </div>
                    </div>
                    `;
            }).join('')}
            </div>`
        }
`;
}

function showAddProjectModal() {
    const clientOptions = state.clients.map(c => `<option value="${c.id}"> ${c.name}${c.company ? ' (' + c.company + ')' : ''}</option> `).join('');

    openModal('Create New Project', `
    <form onsubmit="submitProject(event)">
            <div class="form-group">
                <label>Project Title *</label>
                <input type="text" class="form-control" id="project-title" required>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Client</label>
                    <select class="form-control" id="project-client">
                        <option value="">-- No Client --</option>
                        ${clientOptions}
                    </select>
                </div>
                <div class="form-group">
                    <label>Priority</label>
                    <select class="form-control" id="project-priority">
                        <option value="low">Low</option>
                        <option value="medium" selected>Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                    </select>
                </div>
            </div>
            <div class="form-group">
                <label>Deadline</label>
                <input type="date" class="form-control" id="project-deadline">
            </div>
            <div class="form-group">
                <label>Description / Requirements</label>
                <textarea class="form-control" id="project-description" placeholder="Describe the project requirements in detail. The AI will use this to create tasks..." style="min-height: 150px;"></textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%;">Create Project</button>
        </form>
    `);
}

async function submitProject(e) {
    e.preventDefault();
    const clientVal = document.getElementById('project-client').value;
    await api('/api/projects', 'POST', {
        title: document.getElementById('project-title').value,
        client_id: clientVal ? parseInt(clientVal) : null,
        description: document.getElementById('project-description').value,
        priority: document.getElementById('project-priority').value,
        deadline: document.getElementById('project-deadline').value
    });
    closeModal();
    renderProjects();
}

async function viewProject(id) {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div>Loading project...</div>';

    const project = await api(`/api/projects/${id}`);
    if (!project) return;

    state.currentProjectId = id;
    const tasks = project.tasks || [];
    const todoTasks = tasks.filter(t => t.status === 'todo');
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress');
    const reviewTasks = tasks.filter(t => t.status === 'review');
    const doneTasks = tasks.filter(t => t.status === 'done');

    document.getElementById('page-title').textContent = project.title;

    content.innerHTML = `
    <div class="project-header" >
            <div class="project-info">
                <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 12px;">
                    <button class="btn btn-sm btn-secondary" onclick="renderProjects(); document.getElementById('page-title').textContent = 'Projects';">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                        Back
                    </button>
                    <span class="badge badge-${project.status}">${project.status}</span>
                    <span class="badge badge-${project.priority}">${project.priority}</span>
                </div>
                <div class="meta-row">
                    <span>Client: ${project.client_name || 'N/A'}</span>
                    ${project.deadline ? '<span>Deadline: ' + project.deadline + '</span>' : ''}
                </div>
                ${project.description ? `<p style="margin-top: 12px; font-size: 14px; color: var(--text-secondary); line-height: 1.6;">${project.description}</p>` : ''}
            </div>
            <div class="btn-group">
                <button class="btn btn-primary" onclick="aiBreakdown(${id})">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                    AI Breakdown
                </button>
                <button class="btn btn-secondary" onclick="aiAutoAssign(${id})">AI Assign</button>
                <button class="btn btn-secondary" onclick="showAddTaskModal(${id})">+ Task</button>
                <button class="btn btn-danger btn-sm" onclick="deleteProject(${id})">Delete</button>
            </div>
        </div>

        < !--Task Board-- >
    <div class="task-board">
        <div class="task-column">
            <div class="task-column-header">
                <span class="col-title">To Do</span>
                <span class="col-count">${todoTasks.length}</span>
            </div>
            ${todoTasks.map(t => renderTaskCard(t)).join('')}
        </div>
        <div class="task-column">
            <div class="task-column-header">
                <span class="col-title">In Progress</span>
                <span class="col-count">${inProgressTasks.length}</span>
            </div>
            ${inProgressTasks.map(t => renderTaskCard(t)).join('')}
        </div>
        <div class="task-column">
            <div class="task-column-header">
                <span class="col-title">Review</span>
                <span class="col-count">${reviewTasks.length}</span>
            </div>
            ${reviewTasks.map(t => renderTaskCard(t)).join('')}
        </div>
        <div class="task-column">
            <div class="task-column-header">
                <span class="col-title">Done</span>
                <span class="col-count">${doneTasks.length}</span>
            </div>
            ${doneTasks.map(t => renderTaskCard(t)).join('')}
        </div>
    </div>
`;
}

function renderTaskCard(task) {
    const nextStatus = {
        'todo': 'in_progress',
        'in_progress': 'review',
        'review': 'done',
        'done': 'todo'
    };
    return `
    <div class="task-card" onclick = "changeTaskStatus(${task.id}, '${nextStatus[task.status]}')" >
            <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 4px;">
                <span class="badge badge-${task.priority}" style="font-size: 10px;">${task.priority}</span>
                <button class="btn btn-sm" style="padding: 2px 6px; font-size: 10px; background: var(--danger-subtle); color: var(--danger);" onclick="event.stopPropagation(); deleteTask(${task.id})">x</button>
            </div>
            <div class="task-title">${task.title}</div>
            ${task.description ? `<div style="font-size: 11px; color: var(--text-muted); margin-bottom: 8px; line-height: 1.4;">${task.description.substring(0, 80)}${task.description.length > 80 ? '...' : ''}</div>` : ''}
<div class="task-meta">
    ${task.assigned_name ?
            `<div class="task-assignee"><div class="mini-avatar">${task.assigned_name.charAt(0)}</div>${task.assigned_name}</div>`
            : '<span style="color: var(--warning);">Unassigned</span>'
        }
</div>
        </div>
    `;
}

function showAddTaskModal(projectId) {
    openModal('Add Task', `
    <form onsubmit="submitTask(event, ${projectId})">
            <div class="form-group">
                <label>Task Title *</label>
                <input type="text" class="form-control" id="task-title" required>
            </div>
            <div class="form-group">
                <label>Description</label>
                <textarea class="form-control" id="task-description"></textarea>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Priority</label>
                    <select class="form-control" id="task-priority">
                        <option value="low">Low</option>
                        <option value="medium" selected>Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Assign To</label>
                    <select class="form-control" id="task-assign">
                        <option value="">-- Unassigned --</option>
                        ${state.team.map(m => `<option value="${m.id}">${m.name} (${m.role || 'N/A'})</option>`).join('')}
                    </select>
                </div>
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%;">Add Task</button>
        </form>
    `);
}

async function submitTask(e, projectId) {
    e.preventDefault();
    const assignVal = document.getElementById('task-assign').value;
    await api('/api/tasks', 'POST', {
        project_id: projectId,
        title: document.getElementById('task-title').value,
        description: document.getElementById('task-description').value,
        priority: document.getElementById('task-priority').value,
        assigned_to: assignVal ? parseInt(assignVal) : null
    });
    closeModal();
    viewProject(projectId);
}

async function changeTaskStatus(taskId, newStatus) {
    await api(`/api/tasks/${taskId}`, 'PUT', { status: newStatus });
    if (state.currentProjectId) viewProject(state.currentProjectId);
}

async function deleteTask(taskId) {
    if (confirm('Delete this task?')) {
        await api(`/api/tasks/${taskId}`, 'DELETE');
        if (state.currentProjectId) viewProject(state.currentProjectId);
    }
}

async function deleteProject(id) {
    if (confirm('Are you sure you want to delete this project and all its tasks?')) {
        await api(`/api/projects/${id}`, 'DELETE');
        renderProjects();
        document.getElementById('page-title').textContent = 'Projects';
    }
}


// ─── AI FEATURES ────────────────────────────────────────────────

async function aiBreakdown(projectId) {
    const content = document.getElementById('page-content');
    const existing = content.innerHTML;

    // Show loading
    openModal('AI Task Breakdown', `
    <div class="loading-overlay" >
            <div class="loading-spinner"></div>
            <p>AI is analyzing requirements and creating tasks...</p>
            <p style="font-size: 12px; color: var(--text-muted);">This may take a minute</p>
        </div>
    `);

    const result = await api('/api/ai/breakdown', 'POST', { project_id: projectId });

    if (result && result.success) {
        closeModal();
        openModal('Tasks Created', `
    <div style = "color: var(--success); font-weight: 600; margin-bottom: 16px;" >
        Successfully created ${result.tasks.length} tasks!
            </div>
    ${result.tasks.map(t => `
                <div class="list-item">
                    <div class="info">
                        <div class="name">${t.title}</div>
                        <div class="meta">${t.description || ''}</div>
                    </div>
                    <span class="badge badge-${t.priority}">${t.priority}</span>
                </div>
            `).join('')
            }
<button class="btn btn-primary" style="width: 100%; margin-top: 16px;" onclick="closeModal(); viewProject(${projectId});">View Task Board</button>
`);
    } else {
        closeModal();
        openModal('AI Breakdown Failed', `
    <div style = "color: var(--danger); margin-bottom: 16px;" >
        ${result ? result.error || 'Unknown error' : 'Failed to connect to AI server'}
            </div>
    ${result && result.raw ? `<div class="card" style="white-space: pre-wrap; font-size: 12px;">${result.raw}</div>` : ''}
<button class="btn btn-secondary" style="width: 100%; margin-top: 16px;" onclick="closeModal();">Close</button>
`);
    }
}

async function aiAutoAssign(projectId) {
    openModal('AI Auto-Assignment', `
    <div class="loading-overlay" >
            <div class="loading-spinner"></div>
            <p>AI is analyzing team skills and assigning tasks...</p>
        </div>
    `);

    // Make sure we have team data
    state.team = await api('/api/team') || [];

    const result = await api('/api/ai/assign', 'POST', { project_id: projectId });

    if (result && result.success) {
        closeModal();
        openModal('Tasks Assigned', `
    <div style = "color: var(--success); font-weight: 600; margin-bottom: 16px;" >
        Successfully assigned tasks!
            </div>
    ${result.assignments.map(a => `
                <div class="list-item">
                    <div class="info">
                        <div class="name">Task #${a.task_id}</div>
                        <div class="meta">${a.reason || ''}</div>
                    </div>
                </div>
            `).join('')
            }
<button class="btn btn-primary" style="width: 100%; margin-top: 16px;" onclick="closeModal(); viewProject(${projectId});">View Task Board</button>
`);
    } else {
        closeModal();
        openModal('Assignment Failed', `
    <div style = "color: var(--danger);" > ${result ? result.error || 'Unknown error' : 'Failed to connect'}</div>
        <button class="btn btn-secondary" style="width: 100%; margin-top: 16px;" onclick="closeModal();">Close</button>
`);
    }
}


// ─── CHAT ───────────────────────────────────────────────────────

async function renderChat() {
    const content = document.getElementById('page-content');

    // Build restored message HTML from state
    const historyHTML = state.chatMessages.length === 0
        ? `<div class="chat-msg assistant">
            <div class="msg-avatar">AI</div>
            <div class="msg-bubble">
                Hello! I'm your AI Manager. I can help you with:<br><br>
                · Breaking down project requirements into tasks<br>
                · Assigning work to team members<br>
                · Generating status reports<br>
                · Answering questions about your projects<br><br>
                How can I help you today?
            </div>
           </div>`
        : state.chatMessages.map(m => `
            <div class="chat-msg ${m.role}">
                <div class="msg-avatar">${m.role === 'user' ? 'You' : 'AI'}</div>
                <div class="msg-bubble">${escapeHTML(m.content).replace(/\n/g, '<br>')}</div>
            </div>`).join('');

    content.innerHTML = `
    <div style="display:flex; flex-direction:column; height:calc(100vh - var(--topbar-h) - 56px);">
        <div id="chat-messages" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:16px; padding:8px 0 16px;">
            ${historyHTML}
        </div>
        <div style="display:flex; gap:10px; padding-top:14px; border-top:1px solid var(--border-dim); flex-shrink:0;">
            <input type="text" id="chat-input"
                style="flex:1; padding:13px 18px; background:var(--bg-elevated); border:1px solid var(--border-soft); border-radius:var(--radius); color:var(--text-primary); font-size:14px; font-family:inherit; outline:none; transition:border-color 0.18s;"
                placeholder="Ask your AI Manager anything..."
                onkeydown="if(event.key==='Enter')sendChat()"
                onfocus="this.style.borderColor='var(--brand)'"
                onblur="this.style.borderColor='var(--border-soft)'">
            <button class="btn btn-primary" onclick="sendChat()" style="padding:13px 22px; flex-shrink:0;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                Send
            </button>
        </div>
    </div>
    `;

    // Scroll to bottom after restoring history
    setTimeout(() => {
        const msgs = document.getElementById('chat-messages');
        if (msgs) msgs.scrollTop = msgs.scrollHeight;
    }, 50);
}


async function sendChat() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    if (!message) return;

    const chatMessages = document.getElementById('chat-messages');
    input.value = '';
    input.disabled = true;

    // Save & render user message
    state.chatMessages.push({ role: 'user', content: message });
    chatMessages.insertAdjacentHTML('beforeend', `
        <div class="chat-msg user">
            <div class="msg-avatar">You</div>
            <div class="msg-bubble">${escapeHTML(message)}</div>
        </div>`);

    // Add streaming AI bubble
    const aiId = 'ai-bubble-' + Date.now();
    chatMessages.insertAdjacentHTML('beforeend', `
        <div class="chat-msg assistant" id="${aiId}">
            <div class="msg-avatar">AI</div>
            <div class="msg-bubble" id="${aiId}-text">
                <span style="opacity:0.5; font-style:italic;">Thinking…</span>
            </div>
        </div>`);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    const params = new URLSearchParams({ message });
    if (state.currentProjectId) params.set('project_id', state.currentProjectId);

    const es = new EventSource(`/api/chat/stream?${params}`);
    const textEl = document.getElementById(`${aiId}-text`);
    let started = false;
    let fullText = '';

    es.onmessage = (e) => {
        if (e.data === '[DONE]') {
            es.close();
            // Save AI reply to state so it persists on nav
            state.chatMessages.push({ role: 'assistant', content: fullText });
            input.disabled = false;
            input.focus();
            return;
        }
        try {
            const { token } = JSON.parse(e.data);
            if (!started) {
                textEl.innerHTML = '';
                started = true;
            }
            fullText += token;
            textEl.innerHTML = escapeHTML(fullText).replace(/\n/g, '<br>');
            chatMessages.scrollTop = chatMessages.scrollHeight;
        } catch { }
    };

    es.onerror = () => {
        es.close();
        if (!started) {
            textEl.innerHTML = 'Sorry, could not connect to the AI server.';
            state.chatMessages.push({ role: 'assistant', content: 'Sorry, could not connect to the AI server.' });
        }
        input.disabled = false;
        input.focus();
    };
}


function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}


// ─── REPORTS ────────────────────────────────────────────────────

async function renderReports() {
    const content = document.getElementById('page-content');

    state.projects = await api('/api/projects') || [];

    content.innerHTML = `
                            <div class="section-header">
                                <span class="section-title">AI-Generated Reports</span>
                            </div>

                            <div class="card" style="margin-bottom: 24px;">
                                <div class="form-row">
                                    <div class="form-group">
                                        <label>Select Project</label>
                                        <select class="form-control" id="report-project">
                                            ${state.projects.map(p => `<option value="${p.id}">${p.title}</option>`).join('')}
                                        </select>
                                    </div>
                                    <div class="form-group" style="display: flex; align-items: flex-end;">
                                        <button class="btn btn-primary" onclick="generateReport()">
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                            Generate Report
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div id="report-output">
                                ${state.projects.length === 0 ?
            '<div class="empty-state"><h3>No projects available</h3><p>Create a project first to generate reports</p></div>'
            :
            '<div class="empty-state"><h3>Select a project</h3><p>Choose a project and click "Generate Report" to get an AI-powered status report</p></div>'
        }
                            </div>
                            `;
}

async function generateReport() {
    const projectId = document.getElementById('report-project').value;
    if (!projectId) return;

    const output = document.getElementById('report-output');
    output.innerHTML = `
                            <div class="loading-overlay">
                                <div class="loading-spinner"></div>
                                <p>AI is generating the report...</p>
                            </div>
                            `;

    const result = await api('/api/ai/report', 'POST', { project_id: parseInt(projectId) });

    if (result && result.report) {
        output.innerHTML = `<div class="report-content">${escapeHTML(result.report).replace(/\n/g, '<br>')}</div>`;
    } else {
        output.innerHTML = '<div class="empty-state"><h3>Failed to generate report</h3><p>Make sure the AI server is running</p></div>';
    }
}


// ─── EMAIL INTEGRATION (DEMO) ───────────────────────────────────

async function showEmailSimulationModal() {
    openModal('Live Email Inbox', `
        <div class="loading-overlay" style="min-height: 200px;">
            <div class="loading-spinner"></div>
            <p>Fetching email history from local database...</p>
        </div>
    `);

    const result = await api('/api/email/inbox');

    if (result && result.emails) {
        if (result.emails.length === 0) {
            openModal('Live Email Inbox', `
                <div class="empty-state">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                    <h3>No emails found</h3>
                    <p>Your inbox history is empty. Send a test email to your configured address.</p>
                </div>
            `);
            return;
        }

        const emailListHTML = result.emails.map(e => `
            <div class="card email-row" style="margin-bottom: 12px; display: flex; gap: 12px; align-items: flex-start; background: ${e.status === 'processed' ? 'var(--bg-overlay)' : 'var(--bg-color)'}; border: 1px solid var(--border-color); border-radius: 8px; padding: 14px;">
                <div style="padding-top: 4px;">
                    <input type="checkbox" class="email-checkbox" data-id="${e.id}" ${e.status === 'processed' ? 'disabled' : ''} style="width: 16px; height: 16px; accent-color: var(--primary); cursor: ${e.status === 'processed' ? 'not-allowed' : 'pointer'};">
                </div>
                <div style="flex: 1; min-width: 0;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                        <div style="min-width: 0; padding-right: 12px;">
                            <div class="text-truncate" style="font-weight: 700; font-size: 15px; margin-bottom: 4px; color: ${e.status === 'processed' ? 'var(--text-muted)' : 'var(--text-primary)'};">${e.subject || '(No Subject)'}</div>
                            <div class="text-truncate" style="font-size: 12px; color: var(--text-muted); display: flex; align-items: center; gap: 6px;">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink: 0;"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                                ${e.sender}
                            </div>
                        </div>
                        ${e.status === 'processed' ? '<span class="badge" style="background: rgba(16, 185, 129, 0.1); color: #10b981;">Processed</span>' : '<span class="badge" style="background: rgba(139, 92, 246, 0.1); color: var(--primary);">Unread</span>'}
                    </div>
                    <div class="text-line-clamp-2" style="font-size: 13px; color: var(--text-secondary); line-height: 1.5; margin-top: 8px;">
                        ${e.body.substring(0, 150)}${e.body.length > 150 ? '...' : ''}
                    </div>
                </div>
            </div>
        `).join('');

        openModal('Live Email Inbox', `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                <p style="font-size: 13px; color: var(--text-secondary); margin: 0;">
                    Select unread emails to automatically turn them into AI-managed projects.
                </p>
                <button class="btn btn-primary btn-sm" id="btn-process-selected" onclick="processSelectedEmails()" disabled>
                    Process Selected
                </button>
            </div>
            <div style="max-height: 480px; overflow-y: auto; padding-right: 8px;" id="email-list-container">
                ${emailListHTML}
            </div>
        `);

        // Add event listener to enable/disable button based on checkboxes
        document.querySelectorAll('.email-checkbox').forEach(cb => {
            cb.addEventListener('change', () => {
                const anyChecked = document.querySelectorAll('.email-checkbox:checked').length > 0;
                document.getElementById('btn-process-selected').disabled = !anyChecked;
            });
        });

    } else {
        openModal('Inbox Error', `
            <div class="empty-state">
                <div style="color: var(--danger); margin-bottom: 16px;">
                    ${result ? result.error || 'Unknown error' : 'Failed to connect to backend'}
                </div>
                <p>Ensure your database is initialized correctly.</p>
            </div>
        `);
    }
}

async function processSelectedEmails() {
    const checkboxes = document.querySelectorAll('.email-checkbox:checked');
    const checkedIds = Array.from(checkboxes).map(cb => parseInt(cb.getAttribute('data-id')));

    if (checkedIds.length === 0) return;

    openModal('Processing Emails', `
        <div class="loading-overlay" style="min-height: 200px;">
            <div class="loading-spinner"></div>
            <p>AI Manager is processing ${checkedIds.length} email(s)...</p>
            <p style="font-size: 12px; color: var(--text-muted); margin-top: 8px;">Generating projects, breaking down tasks, and routing to teams</p>
        </div>
    `);

    const result = await api('/api/email/process_bulk', 'POST', { email_ids: checkedIds });

    if (result && result.success) {
        const processedCount = result.results.filter(r => r.success && r.project_id).length;
        openModal('Batch Processing Complete', `
            <div style="color: var(--success); font-weight: 600; margin-bottom: 16px; display: flex; align-items: center; gap: 8px;">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
                Successfully created ${processedCount} project(s) from emails!
            </div>
            
            <button class="btn btn-primary" style="width: 100%; margin-bottom: 8px;" onclick="closeModal(); loadPage('projects');">
                View Projects Board
            </button>
            <button class="btn btn-secondary" style="width: 100%;" onclick="showEmailSimulationModal()">
                Return to Inbox
            </button>
        `);
    } else {
        openModal('Processing Failed', `
            <div style="color: var(--danger); margin-bottom: 16px;">
                ${result ? result.error || 'Unknown error' : 'Failed to reach bulk processing endpoint'}
            </div>
            <button class="btn btn-secondary" style="width: 100%; margin-top: 16px;" onclick="closeModal();">Close</button>
        `);
    }
}

async function processLiveEmail(emailData) {
    const { sender, subject, body } = emailData;

    openModal('Processing Email', `
                        <div class="loading-overlay" style="min-height: 200px;">
                            <div class="loading-spinner"></div>
                            <p>AI Manager is reading the email...</p>
                            <p style="font-size: 12px; color: var(--text-muted); margin-top: 8px;">Extracting client details and project scope</p>
                        </div>
                        `);

    const result = await api('/api/email/process', 'POST', { sender_email: sender, subject, body });

    if (result && result.success) {
        if (result.ignored) {
            openModal('Email Ignored', `
                <div style="color: var(--text-muted); font-weight: 600; margin-bottom: 16px;">
                    AI determined this is not a project request.
                </div>
                <p>${result.message}</p>
                <button class="btn btn-secondary" style="width: 100%; margin-top: 16px;" onclick="closeModal();">Close</button>
            `);
            return;
        }

        const p = result.parsed_data;
        openModal('Email Processed Successfully!', `
                        <div style="color: var(--success); font-weight: 600; margin-bottom: 16px; display: flex; align-items: center; gap: 8px;">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
                            AI successfully converted email to project!
                        </div>

                        <div class="card" style="margin-bottom: 16px; background: var(--bg-color); border-color: var(--border-color);">
                            <div style="font-weight: 600; font-size: 12px; color: var(--text-muted); margin-bottom: 8px;">EXTRACTED CLIENT</div>
                            <div><strong>Name:</strong> ${p.client_name || 'N/A'}</div>
                            <div><strong>Company:</strong> ${p.client_company || 'N/A'}</div>
                            <div><strong>Email:</strong> ${p.client_email || sender}</div>
                        </div>

                        <div class="card" style="margin-bottom: 16px; background: var(--bg-color); border-color: var(--border-color);">
                            <div style="font-weight: 600; font-size: 12px; color: var(--text-muted); margin-bottom: 8px;">CREATED PROJECT</div>
                            <div><strong>Title:</strong> ${p.project_title || 'N/A'}</div>
                            <div><strong>Priority:</strong> <span class="badge badge-${p.priority}">${p.priority}</span></div>
                            <div style="margin-top: 8px; font-size: 12px; color: var(--text-muted);">
                                <strong>+ ${result.tasks_created} tasks automatically broken down and assigned</strong>
                            </div>
                        </div>

                        <button class="btn btn-primary" style="width: 100%;" onclick="closeModal(); loadPage('projects'); setTimeout(() => viewProject(${result.project_id}), 100);">
                            View New Project
                        </button>
                        `);
    } else {
        closeModal();
        openModal('Processing Failed', `
                        <div style="color: var(--danger); margin-bottom: 16px;">
                            ${result ? result.error || 'Unknown error' : 'Failed to connect to AI server'}
                        </div>
                        ${result && result.raw ? `<div class="card" style="white-space: pre-wrap; font-size: 12px;">${result.raw}</div>` : ''}
                        <button class="btn btn-secondary" style="width: 100%; margin-top: 16px;" onclick="closeModal();">Close</button>
                        `);
    }
}

// ─── PROFILE (TEAM MEMBER VIEW) ─────────────────────────────────

async function renderProfile() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div>Loading profile...</div>';

    // Get team members to let user select who they are
    state.team = await api('/api/team') || [];

    if (state.team.length === 0) {
        content.innerHTML = `
            <div class="empty-state">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                <h3>No team members found</h3>
                <p>Please add team members in the Team section first.</p>
            </div>
        `;
        return;
    }

    content.innerHTML = `
        <div style="max-width: 1000px; margin: 0 auto;">
            <div style="margin-bottom: 24px; display: flex; align-items: flex-end; justify-content: space-between;">
                <div>
                    <div style="font-size: 22px; font-weight: 800; letter-spacing: -0.5px; color: var(--text-primary);">Member Portal</div>
                    <div style="font-size: 13px; color: var(--text-muted); margin-top: 3px;">Select a profile to view your active workspace and tasks.</div>
                </div>
            </div>
            
            <div class="card" style="margin-bottom: 24px; padding: 24px; background: var(--bg-elevated); border: 1px solid var(--border-soft); border-radius: 12px; display: flex; align-items: center; gap: 16px;">
                <div style="width: 40px; height: 40px; border-radius: 10px; background: var(--bg-overlay); display: flex; align-items: center; justify-content: center; color: var(--text-muted); flex-shrink: 0;">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                </div>
                <div style="flex: 1;">
                    <label style="display: block; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-muted); margin-bottom: 8px;">Active Profile</label>
                    <select class="form-control" id="profile-select" onchange="loadMemberProfile(this.value)" style="width: 100%; max-width: 400px; font-size: 14px; font-weight: 500;">
                        <option value="">-- Switch Member --</option>
                        ${state.team.map(m => `<option value="${m.id}">${m.name} (${m.role || 'Member'})</option>`).join('')}
                    </select>
                </div>
            </div>
            
            <div id="profile-content">
                <div class="empty-state" style="padding: 60px 20px;">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    <h3>Authentication Required</h3>
                    <p>Select your profile above to access your secure workspace.</p>
                </div>
            </div>
        </div>
    `;
}

async function loadMemberProfile(memberId) {
    if (!memberId) return;
    const profileContent = document.getElementById('profile-content');
    profileContent.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div>Loading your tasks...</div>';

    const data = await api(`/api/team/${memberId}/profile`);
    if (!data) return;

    const { member, tasks, tasks_by_status, stats } = data;

    // Filter tasks that are NOT done
    const activeTasks = tasks.filter(t => t.status !== 'done');
    const doneTasks = tasks_by_status['done'];

    profileContent.innerHTML = `
        <div class="grid-2" style="gap: 24px; align-items: start;">
            <!-- Left: Stats & Info -->
            <div style="display: flex; flex-direction: column; gap: 24px;">
                <div class="card" style="background: var(--bg-elevated); border: 1px solid var(--border-soft); border-radius: 12px; padding: 24px;">
                    <div style="display: flex; gap: 20px; align-items: center; margin-bottom: 30px;">
                        <div class="avatar" style="background: var(--bg-overlay); color: var(--text-primary); width: 72px; height: 72px; font-size: 28px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-weight: 800; border: 1px solid var(--border-dim); box-shadow: 0 4px 12px rgba(0,0,0,0.2);">${member.name.charAt(0)}</div>
                        <div>
                            <div style="font-weight: 800; font-size: 22px; color: var(--text-primary); letter-spacing: -0.5px;">${member.name}</div>
                            <div style="color: var(--text-muted); font-size: 14px; font-weight: 500; margin-top: 2px;">${member.role || 'Team Member'}</div>
                        </div>
                    </div>

                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                        <span style="font-size: 13px; font-weight: 600; color: var(--text-primary);">Task Completion</span>
                        <span style="font-size: 14px; font-weight: 700; color: var(--text-primary);">${stats.progress}%</span>
                    </div>
                    <div class="progress-bar" style="height: 8px; background: var(--bg-overlay); margin-bottom: 30px; border-radius: 100px; overflow: hidden;">
                        <div class="progress-fill" style="width: ${stats.progress}%; background: linear-gradient(90deg, var(--text-muted), var(--text-primary)); height: 100%; border-radius: 100px; transition: width 0.8s cubic-bezier(0.4,0,0.2,1);"></div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
                        <div style="background: var(--bg-overlay); border: 1px solid var(--border-dim); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; justify-content: center;">
                            <div style="font-size: 28px; font-weight: 800; letter-spacing: -1px; line-height: 1; margin-bottom: 6px; color: var(--text-primary);">${stats.total - stats.done}</div>
                            <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.6px; color: var(--text-muted);">Active Tasks</div>
                        </div>
                        <div style="background: var(--bg-overlay); border: 1px solid var(--border-dim); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; justify-content: center;">
                            <div style="font-size: 28px; font-weight: 800; letter-spacing: -1px; line-height: 1; margin-bottom: 6px; color: var(--text-primary);">${stats.done}</div>
                            <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.6px; color: var(--text-muted);">Completed</div>
                        </div>
                    </div>
                </div>

                <!-- AI Task Report Generator -->
                <div class="card" id="submit-report-card" style="${activeTasks.length > 0 ? '' : 'display: none;'} background: linear-gradient(145deg, var(--bg-elevated) 0%, rgba(255, 255, 255, 0.02) 100%); border: 1px solid var(--border-bright); border-radius: 12px; padding: 24px;">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
                        <div style="width: 32px; height: 32px; border-radius: 8px; background: rgba(255, 255, 255, 0.1); display: flex; align-items: center; justify-content: center; color: var(--text-primary);">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>
                        </div>
                        <span style="font-size: 16px; font-weight: 700; color: var(--text-primary); letter-spacing: -0.3px;">AI Status Report</span>
                    </div>
                    <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 20px; line-height: 1.5;">
                        Check off completed tasks in your queue to generate an automated AI progress report for your project manager.
                    </p>
                    <button id="generate-report-btn" class="btn btn-primary" style="width: 100%; font-weight: 600;" disabled onclick="submitCompletionReport(${memberId})">
                        Generate Report (<span id="selected-tasks-count">0</span> chosen)
                    </button>
                </div>
            </div>

            <!-- Right: Active Tasks list with checkboxes -->
            <div style="display: flex; flex-direction: column; gap: 24px;">
                <div class="card" style="background: var(--bg-elevated); border: 1px solid var(--border-soft); border-radius: 12px; padding: 24px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                        <span style="font-size: 18px; font-weight: 800; color: var(--text-primary); letter-spacing: -0.5px;">Your Queue</span>
                        <span style="font-size: 12px; font-weight: 600; color: var(--text-primary); background: rgba(255, 255, 255, 0.1); padding: 4px 10px; border-radius: 20px;">${activeTasks.length} Active</span>
                    </div>

                    ${activeTasks.length === 0 ?
            '<div class="empty-state" style="padding: 40px 20px; border: 1px dashed var(--border-dim); border-radius: 8px;"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg><h3>Clear Queue</h3><p style="margin:0;">You have no pending tasks! Great job.</p></div>'
            :
            `<div class="profile-task-list" style="display: flex; flex-direction: column; gap: 12px;">
                            ${activeTasks.map(t => {
                const colors = { todo: '#555', in_progress: '#fff', review: '#aaa', done: '#4ade80' };
                const col = colors[t.status] || '#555';
                return `
                                <div class="list-item" style="display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 16px; padding: 16px; background: var(--bg-overlay); border: 1px solid var(--border-dim); border-radius: 8px; transition: border-color 0.2s;" onmouseover="this.style.borderColor='var(--border-soft)'" onmouseout="this.style.borderColor='var(--border-dim)'">
                                    <input type="checkbox" class="task-checkbox" value="${t.id}" onchange="updateSelectedTasksCount()" style="width: 20px; height: 20px; cursor: pointer; accent-color: var(--text-primary);">
                                    <div style="min-width: 0;">
                                        <div style="font-weight: 600; font-size: 14px; margin-bottom: 6px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${t.title}</div>
                                        <div style="display: flex; gap: 8px; align-items: center;">
                                            <span style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: ${col}; background: ${col}18; padding: 2px 8px; border-radius: 20px;">${t.status.replace('_', ' ')}</span>
                                            <span class="badge badge-${t.priority}" style="font-size: 10px;">${t.priority}</span>
                                        </div>
                                    </div>
                                    <button class="btn btn-sm btn-secondary" onclick="showTaskDetails(${t.id}, ${memberId})" style="height: 32px; padding: 0 12px; display: flex; align-items: center; gap: 6px;">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                                        Info
                                    </button>
                                </div>
                                `}).join('')}
                        </div>`
        }
                </div>

                <!-- Recently Completed -->
                ${doneTasks.length > 0 ? `
                <div class="card" style="background: var(--bg-elevated); border: 1px solid var(--border-soft); border-radius: 12px; padding: 24px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                        <span style="font-size: 16px; font-weight: 700; color: var(--text-primary); letter-spacing: -0.3px;">Completed</span>
                        <span style="font-size: 12px; font-weight: 600; color: var(--text-muted);">${doneTasks.length} tasks</span>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 8px;">
                        ${doneTasks.slice(0, 5).map(t => `
                            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; background: var(--bg-overlay); border-radius: 6px; border-left: 2px solid var(--border-dim);">
                                <div style="font-size: 13px; color: var(--text-muted); text-decoration: line-through; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 80%;">${t.title}</div>
                                <span style="font-size: 10px; font-weight: 700; color: var(--text-primary); opacity: 0.5;">DONE</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
                ` : ''}
            </div>
        </div>
    `;
}

function updateSelectedTasksCount() {
    const checked = document.querySelectorAll('.task-checkbox:checked').length;
    document.getElementById('selected-tasks-count').textContent = checked;
    const btn = document.getElementById('generate-report-btn');
    if (checked > 0) {
        btn.removeAttribute('disabled');
    } else {
        btn.setAttribute('disabled', 'true');
    }
}

async function showTaskDetails(taskId, memberId) {
    openModal('Task Details', `
        <div class="loading-overlay" style="min-height: 200px;">
            <div class="loading-spinner"></div>
            <p>AI Manager is analyzing the task details for you...</p>
        </div>
    `);

    const result = await api('/api/ai/task-details', 'POST', { task_id: taskId, member_id: memberId });

    if (result && result.details) {
        const t = result.task;
        closeModal();
        openModal(`AI Guidance: ${t.title}`, `
            <div style="display: flex; gap: 8px; margin-bottom: 16px;">
                <span class="badge badge-${t.priority}">Priority: ${t.priority}</span>
            </div>
            ${t.description ? `<div class="card" style="background: var(--bg-color); border: none; margin-bottom: 20px;"><strong style="color: var(--text-muted); font-size: 12px; display: block; margin-bottom: 4px;">ORIGINAL DESCRIPTION</strong>${t.description}</div>` : ''}
            <div style="border-top: 1px solid var(--border-color); padding-top: 20px;">
                <strong style="color: var(--accent); font-size: 14px; display: flex; align-items: center; gap: 8px; margin-bottom: 16px;">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" /><path d="M20 21v-2a7 7 0 0 0-7-7h-2a7 7 0 0 0-7 7v2" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                    AI Manager Breakdown
                </strong>
                <div class="report-content" style="font-size: 14px; line-height: 1.6;">${escapeHTML(result.details).replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</div>
            </div>
        `);
    } else {
        closeModal();
        openModal('Error', '<p style="color: var(--danger);">Failed to get AI details. Is the server running?</p>');
    }
}

async function submitCompletionReport(memberId) {
    const checkboxes = document.querySelectorAll('.task-checkbox:checked');
    if (checkboxes.length === 0) return;

    const taskIds = Array.from(checkboxes).map(cb => parseInt(cb.value));

    openModal('Generating Report', `
        <div class="loading-overlay" style="min-height: 200px;">
            <div class="loading-spinner"></div>
            <p>AI Manager is drafting your completion report and notifying the team...</p>
        </div>
    `);

    const result = await api('/api/ai/completion-report', 'POST', {
        member_id: memberId,
        completed_task_ids: taskIds
    });

    if (result && result.report) {
        closeModal();

        // Refresh the profile page
        const select = document.getElementById('profile-select');
        if (select) loadMemberProfile(select.value);

        // Show the generated report
        openModal(`Work Completion Report`, `
            <div style="margin-bottom: 16px; display: flex; align-items: center; gap: 12px; color: var(--success); font-weight: 600;">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
                ${result.completed} tasks marked as done!
            </div>
            <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 24px;">This AI-generated report has been saved to the project logs.</p>
            <div class="card" style="background: var(--bg-color); border: 1px solid var(--border-color);">
                <div class="report-content" style="font-size: 14px; line-height: 1.6;">${escapeHTML(result.report).replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</div>
            </div>
            <button class="btn btn-primary" style="width: 100%; margin-top: 24px;" onclick="closeModal()">Close</button>
        `);
    } else {
        closeModal();
        openModal('Error', '<p style="color: var(--danger);">Failed to generate report. Is the server running?</p>');
    }
}
