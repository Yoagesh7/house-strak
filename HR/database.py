"""
AI Manager — Database Module
SQLite database setup and query helpers for managing clients, team, projects, tasks, and chat.
"""

import sqlite3
import os
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ai_manager.db')


def get_db():
    """Get a database connection with row factory."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    """Initialize the database with all tables."""
    conn = get_db()
    cursor = conn.cursor()

    cursor.executescript('''
        CREATE TABLE IF NOT EXISTS departments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS teams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            department_id INTEGER,
            name TEXT NOT NULL,
            specialization TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT DEFAULT 'team_leader', -- 'admin' or 'team_leader'
            team_id INTEGER, -- Only applied if role is 'team_leader'
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS clients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT,
            company TEXT,
            phone TEXT,
            requirements TEXT,
            notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS team_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            team_id INTEGER,
            name TEXT NOT NULL,
            email TEXT,
            role TEXT,
            skills TEXT,
            availability TEXT DEFAULT 'available',
            workload INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            client_id INTEGER,
            team_id INTEGER,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT DEFAULT 'planning',
            priority TEXT DEFAULT 'medium',
            deadline TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL,
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER,
            assigned_to INTEGER,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT DEFAULT 'todo',
            priority TEXT DEFAULT 'medium',
            deadline TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
            FOREIGN KEY (assigned_to) REFERENCES team_members(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS inbox_emails (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            uid TEXT UNIQUE NOT NULL,
            sender TEXT,
            subject TEXT,
            body TEXT,
            status TEXT DEFAULT 'unread',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    ''')

    conn.commit()

    # --- SEED DEFAULT DATA ---
    import hashlib
    def get_hash(pw):
        return hashlib.sha256(pw.encode()).hexdigest()
    
    seed_exists = conn.execute("SELECT id FROM teams LIMIT 1").fetchone()
    if not seed_exists:
        # Department: Technology Solutions
        tech_dept = conn.execute("INSERT INTO departments (name, description) VALUES (?, ?) RETURNING id",
                                 ('Technology Solutions', 'All digital technology services')).fetchone()['id']
        
        # Department: Creative Studio
        creative_dept = conn.execute("INSERT INTO departments (name, description) VALUES (?, ?) RETURNING id",
                                     ('Creative Studio', 'Design and visual communication')).fetchone()['id']
        
        # 4 Domain Teams
        t_web = conn.execute("INSERT INTO teams (department_id, name, specialization) VALUES (?, ?, ?) RETURNING id",
                             (tech_dept, 'Web Development Team',
                              'Website, web app, landing page, frontend, backend, React, Node.js, HTML, CSS, JavaScript, e-commerce, CMS, REST API')).fetchone()['id']
        
        t_app = conn.execute("INSERT INTO teams (department_id, name, specialization) VALUES (?, ?, ?) RETURNING id",
                             (tech_dept, 'Mobile App Team',
                              'Mobile app, iOS, Android, React Native, Flutter, Swift, Kotlin, cross-platform app, smartphone, tablet')).fetchone()['id']
        
        t_uiux = conn.execute("INSERT INTO teams (department_id, name, specialization) VALUES (?, ?, ?) RETURNING id",
                              (creative_dept, 'UI/UX Design Team',
                               'UI, UX, user interface, user experience, wireframe, prototype, Figma, design system, usability, interaction design, mockup')).fetchone()['id']
        
        t_graphic = conn.execute("INSERT INTO teams (department_id, name, specialization) VALUES (?, ?, ?) RETURNING id",
                                 (creative_dept, 'Graphic & Poster Design Team',
                                  'Poster, graphic design, branding, logo, illustration, social media, flyer, banner, print design, visual identity, marketing material')).fetchone()['id']
        
        # Team Leader accounts: username = team slug, password = team123
        conn.execute("INSERT INTO users (username, password_hash, role, team_id) VALUES (?, ?, ?, ?)",
                    ('web_tl', get_hash('web123'), 'team_leader', t_web))
        conn.execute("INSERT INTO users (username, password_hash, role, team_id) VALUES (?, ?, ?, ?)",
                    ('app_tl', get_hash('app123'), 'team_leader', t_app))
        conn.execute("INSERT INTO users (username, password_hash, role, team_id) VALUES (?, ?, ?, ?)",
                    ('uiux_tl', get_hash('uiux123'), 'team_leader', t_uiux))
        conn.execute("INSERT INTO users (username, password_hash, role, team_id) VALUES (?, ?, ?, ?)",
                    ('design_tl', get_hash('design123'), 'team_leader', t_graphic))
        conn.commit()

    conn.close()
    print("[DB] Database initialized successfully.")

# ─── ERP OPERATIONS (DEPARTMENTS, TEAMS, USERS) ──────────────────────

def get_all_departments():
    conn = get_db()
    departments = conn.execute('SELECT * FROM departments ORDER BY name ASC').fetchall()
    conn.close()
    return [dict(d) for d in departments]

def add_department(name, description=''):
    conn = get_db()
    cursor = conn.execute('INSERT INTO departments (name, description) VALUES (?, ?)', (name, description))
    conn.commit()
    dept_id = cursor.lastrowid
    conn.close()
    return dept_id

def get_all_teams():
    conn = get_db()
    teams = conn.execute('''
        SELECT t.*, d.name as department_name 
        FROM teams t 
        LEFT JOIN departments d ON t.department_id = d.id 
        ORDER BY t.name ASC
    ''').fetchall()
    conn.close()
    return [dict(t) for t in teams]

def get_teams_by_department(department_id):
    conn = get_db()
    teams = conn.execute('SELECT * FROM teams WHERE department_id = ? ORDER BY name ASC', (department_id,)).fetchall()
    conn.close()
    return [dict(t) for t in teams]

def add_team(department_id, name, specialization=''):
    conn = get_db()
    cursor = conn.execute(
        'INSERT INTO teams (department_id, name, specialization) VALUES (?, ?, ?)',
        (department_id, name, specialization)
    )
    conn.commit()
    team_id = cursor.lastrowid
    conn.close()
    return team_id

def get_user_by_username(username):
    conn = get_db()
    user = conn.execute('''
        SELECT u.*, t.name as team_name, d.name as department_name, d.id as department_id
        FROM users u
        LEFT JOIN teams t ON u.team_id = t.id
        LEFT JOIN departments d ON t.department_id = d.id
        WHERE u.username = ?
    ''', (username,)).fetchone()
    conn.close()
    return dict(user) if user else None

def add_user(username, password_hash, role='team_leader', team_id=None):
    conn = get_db()
    try:
        cursor = conn.execute(
            'INSERT INTO users (username, password_hash, role, team_id) VALUES (?, ?, ?, ?)',
            (username, password_hash, role, team_id)
        )
        conn.commit()
        user_id = cursor.lastrowid
        return user_id
    except sqlite3.IntegrityError:
        return None # Username exists
    finally:
        conn.close()


# ─── CLIENT OPERATIONS ───────────────────────────────────────────────

def get_all_clients():
    conn = get_db()
    clients = conn.execute('SELECT * FROM clients ORDER BY created_at DESC').fetchall()
    conn.close()
    return [dict(c) for c in clients]


def get_client(client_id):
    conn = get_db()
    client = conn.execute('SELECT * FROM clients WHERE id = ?', (client_id,)).fetchone()
    conn.close()
    return dict(client) if client else None


def add_client(name, email='', company='', phone='', requirements='', notes=''):
    conn = get_db()
    cursor = conn.execute(
        'INSERT INTO clients (name, email, company, phone, requirements, notes) VALUES (?, ?, ?, ?, ?, ?)',
        (name, email, company, phone, requirements, notes)
    )
    conn.commit()
    client_id = cursor.lastrowid
    conn.close()
    return client_id


def update_client(client_id, **kwargs):
    conn = get_db()
    fields = ', '.join(f'{k} = ?' for k in kwargs.keys())
    values = list(kwargs.values()) + [client_id]
    conn.execute(f'UPDATE clients SET {fields} WHERE id = ?', values)
    conn.commit()
    conn.close()


def delete_client(client_id):
    conn = get_db()
    conn.execute('DELETE FROM clients WHERE id = ?', (client_id,))
    conn.commit()
    conn.close()


# ─── TEAM MEMBER OPERATIONS ──────────────────────────────────────────

def get_all_team_members(team_id=None):
    conn = get_db()
    if team_id:
        members = conn.execute('''
            SELECT tm.*, t.name as team_name 
            FROM team_members tm 
            LEFT JOIN teams t ON tm.team_id = t.id 
            WHERE tm.team_id = ? 
            ORDER BY tm.created_at DESC
        ''', (team_id,)).fetchall()
    else:
        members = conn.execute('''
            SELECT tm.*, t.name as team_name 
            FROM team_members tm 
            LEFT JOIN teams t ON tm.team_id = t.id 
            ORDER BY tm.created_at DESC
        ''').fetchall()
    conn.close()
    return [dict(m) for m in members]


def get_team_member(member_id):
    conn = get_db()
    member = conn.execute('SELECT * FROM team_members WHERE id = ?', (member_id,)).fetchone()
    conn.close()
    return dict(member) if member else None


def add_team_member(team_id, name, email='', role='', skills='', availability='available'):
    conn = get_db()
    cursor = conn.execute(
        'INSERT INTO team_members (team_id, name, email, role, skills, availability) VALUES (?, ?, ?, ?, ?, ?)',
        (team_id, name, email, role, skills, availability)
    )
    conn.commit()
    member_id = cursor.lastrowid
    conn.close()
    return member_id


def update_team_member(member_id, **kwargs):
    conn = get_db()
    fields = ', '.join(f'{k} = ?' for k in kwargs.keys())
    values = list(kwargs.values()) + [member_id]
    conn.execute(f'UPDATE team_members SET {fields} WHERE id = ?', values)
    conn.commit()
    conn.close()


def delete_team_member(member_id):
    conn = get_db()
    conn.execute('DELETE FROM team_members WHERE id = ?', (member_id,))
    conn.commit()
    conn.close()


# ─── PROJECT OPERATIONS ──────────────────────────────────────────────

def get_all_projects(team_id=None):
    conn = get_db()
    if team_id:
        projects = conn.execute('''
            SELECT p.*, c.name as client_name, c.company as client_company,
                   (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as total_tasks,
                   (SELECT COUNT(*) FROM tasks WHERE project_id = p.id AND status = 'done') as completed_tasks
            FROM projects p
            LEFT JOIN clients c ON p.client_id = c.id
            WHERE p.team_id = ?
            ORDER BY p.created_at DESC
        ''', (team_id,)).fetchall()
    else:
        projects = conn.execute('''
            SELECT p.*, c.name as client_name, c.company as client_company,
                   (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as total_tasks,
                   (SELECT COUNT(*) FROM tasks WHERE project_id = p.id AND status = 'done') as completed_tasks
            FROM projects p
            LEFT JOIN clients c ON p.client_id = c.id
            ORDER BY p.created_at DESC
        ''').fetchall()
    conn.close()
    return [dict(p) for p in projects]


def get_project(project_id):
    conn = get_db()
    project = conn.execute('''
        SELECT p.*, c.name as client_name, c.company as client_company
        FROM projects p
        LEFT JOIN clients c ON p.client_id = c.id
        WHERE p.id = ?
    ''', (project_id,)).fetchone()
    conn.close()
    return dict(project) if project else None


def add_project(title, client_id=None, team_id=None, description='', status='planning', priority='medium', deadline=''):
    conn = get_db()
    cursor = conn.execute(
        'INSERT INTO projects (title, client_id, team_id, description, status, priority, deadline) VALUES (?, ?, ?, ?, ?, ?, ?)',
        (title, client_id, team_id, description, status, priority, deadline)
    )
    conn.commit()
    project_id = cursor.lastrowid
    conn.close()
    return project_id


def update_project(project_id, **kwargs):
    conn = get_db()
    fields = ', '.join(f'{k} = ?' for k in kwargs.keys())
    values = list(kwargs.values()) + [project_id]
    conn.execute(f'UPDATE projects SET {fields} WHERE id = ?', values)
    conn.commit()
    conn.close()


def delete_project(project_id):
    conn = get_db()
    conn.execute('DELETE FROM projects WHERE id = ?', (project_id,))
    conn.commit()
    conn.close()


# ─── TASK OPERATIONS ─────────────────────────────────────────────────

def get_tasks_by_project(project_id):
    conn = get_db()
    tasks = conn.execute('''
        SELECT t.*, tm.name as assigned_name
        FROM tasks t
        LEFT JOIN team_members tm ON t.assigned_to = tm.id
        WHERE t.project_id = ?
        ORDER BY
            CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
            t.created_at DESC
    ''', (project_id,)).fetchall()
    conn.close()
    return [dict(t) for t in tasks]


def get_all_tasks(team_id=None):
    conn = get_db()
    if team_id:
        tasks = conn.execute('''
            SELECT t.*, tm.name as assigned_name, p.title as project_title
            FROM tasks t
            LEFT JOIN team_members tm ON t.assigned_to = tm.id
            LEFT JOIN projects p ON t.project_id = p.id
            WHERE p.team_id = ?
            ORDER BY t.created_at DESC
        ''', (team_id,)).fetchall()
    else:
        tasks = conn.execute('''
            SELECT t.*, tm.name as assigned_name, p.title as project_title
            FROM tasks t
            LEFT JOIN team_members tm ON t.assigned_to = tm.id
            LEFT JOIN projects p ON t.project_id = p.id
            ORDER BY t.created_at DESC
        ''').fetchall()
    conn.close()
    return [dict(t) for t in tasks]


def add_task(project_id, title, description='', assigned_to=None, status='todo', priority='medium', deadline=''):
    conn = get_db()
    cursor = conn.execute(
        'INSERT INTO tasks (project_id, title, description, assigned_to, status, priority, deadline) VALUES (?, ?, ?, ?, ?, ?, ?)',
        (project_id, title, description, assigned_to, status, priority, deadline)
    )
    conn.commit()
    task_id = cursor.lastrowid
    # Update team member workload
    if assigned_to:
        conn.execute('''
            UPDATE team_members SET workload = (
                SELECT COUNT(*) FROM tasks WHERE assigned_to = ? AND status != 'done'
            ) WHERE id = ?
        ''', (assigned_to, assigned_to))
        conn.commit()
    conn.close()
    return task_id


def update_task(task_id, **kwargs):
    conn = get_db()
    fields = ', '.join(f'{k} = ?' for k in kwargs.keys())
    values = list(kwargs.values()) + [task_id]
    conn.execute(f'UPDATE tasks SET {fields} WHERE id = ?', values)
    conn.commit()
    # Recalculate workloads for affected team members
    task = conn.execute('SELECT assigned_to FROM tasks WHERE id = ?', (task_id,)).fetchone()
    if task and task['assigned_to']:
        conn.execute('''
            UPDATE team_members SET workload = (
                SELECT COUNT(*) FROM tasks WHERE assigned_to = ? AND status != 'done'
            ) WHERE id = ?
        ''', (task['assigned_to'], task['assigned_to']))
        conn.commit()
    conn.close()


def delete_task(task_id):
    conn = get_db()
    task = conn.execute('SELECT assigned_to FROM tasks WHERE id = ?', (task_id,)).fetchone()
    conn.execute('DELETE FROM tasks WHERE id = ?', (task_id,))
    conn.commit()
    if task and task['assigned_to']:
        conn.execute('''
            UPDATE team_members SET workload = (
                SELECT COUNT(*) FROM tasks WHERE assigned_to = ? AND status != 'done'
            ) WHERE id = ?
        ''', (task['assigned_to'], task['assigned_to']))
        conn.commit()
    conn.close()


# ─── MESSAGE OPERATIONS ──────────────────────────────────────────────

def get_messages(project_id=None, limit=50):
    conn = get_db()
    if project_id:
        messages = conn.execute(
            'SELECT * FROM messages WHERE project_id = ? ORDER BY created_at ASC LIMIT ?',
            (project_id, limit)
        ).fetchall()
    else:
        messages = conn.execute(
            'SELECT * FROM messages WHERE project_id IS NULL ORDER BY created_at ASC LIMIT ?',
            (limit,)
        ).fetchall()
    conn.close()
    return [dict(m) for m in messages]


def add_message(role, content, project_id=None):
    conn = get_db()
    conn.execute(
        'INSERT INTO messages (project_id, role, content) VALUES (?, ?, ?)',
        (project_id, role, content)
    )
    conn.commit()
    conn.close()


# ─── INBOX OPERATIONS ────────────────────────────────────────────────

def add_inbox_email(uid, sender, subject, body):
    conn = get_db()
    try:
        cursor = conn.execute(
            'INSERT INTO inbox_emails (uid, sender, subject, body, status) VALUES (?, ?, ?, ?, ?)',
            (uid, sender, subject, body, 'unread')
        )
        conn.commit()
        return cursor.lastrowid
    except sqlite3.IntegrityError:
        return None # Email UID already exists
    finally:
        conn.close()

def get_all_inbox_emails():
    conn = get_db()
    emails = conn.execute('SELECT * FROM inbox_emails ORDER BY created_at DESC').fetchall()
    conn.close()
    return [dict(e) for e in emails]

def update_email_status(email_id, status):
    conn = get_db()
    conn.execute('UPDATE inbox_emails SET status = ? WHERE id = ?', (status, email_id))
    conn.commit()
    conn.close()


# ─── DASHBOARD STATS ─────────────────────────────────────────────────

def get_dashboard_stats(team_id=None):
    conn = get_db()
    if team_id:
        stats = {
            'total_clients': conn.execute('SELECT COUNT(DISTINCT client_id) FROM projects WHERE team_id = ? AND client_id IS NOT NULL', (team_id,)).fetchone()[0],
            'total_team': conn.execute('SELECT COUNT(*) FROM team_members WHERE team_id = ?', (team_id,)).fetchone()[0],
            'total_projects': conn.execute('SELECT COUNT(*) FROM projects WHERE team_id = ?', (team_id,)).fetchone()[0],
            'active_projects': conn.execute("SELECT COUNT(*) FROM projects WHERE status = 'in_progress' AND team_id = ?", (team_id,)).fetchone()[0],
            'total_tasks': conn.execute('SELECT COUNT(*) FROM tasks t JOIN projects p ON t.project_id = p.id WHERE p.team_id = ?', (team_id,)).fetchone()[0],
            'completed_tasks': conn.execute("SELECT COUNT(*) FROM tasks t JOIN projects p ON t.project_id = p.id WHERE t.status = 'done' AND p.team_id = ?", (team_id,)).fetchone()[0],
            'pending_tasks': conn.execute("SELECT COUNT(*) FROM tasks t JOIN projects p ON t.project_id = p.id WHERE t.status = 'todo' AND p.team_id = ?", (team_id,)).fetchone()[0],
            'in_progress_tasks': conn.execute("SELECT COUNT(*) FROM tasks t JOIN projects p ON t.project_id = p.id WHERE t.status = 'in_progress' AND p.team_id = ?", (team_id,)).fetchone()[0],
        }
    else:
        stats = {
            'total_clients': conn.execute('SELECT COUNT(*) FROM clients').fetchone()[0],
            'total_team': conn.execute('SELECT COUNT(*) FROM team_members').fetchone()[0],
            'total_projects': conn.execute('SELECT COUNT(*) FROM projects').fetchone()[0],
            'active_projects': conn.execute("SELECT COUNT(*) FROM projects WHERE status = 'in_progress'").fetchone()[0],
            'total_tasks': conn.execute('SELECT COUNT(*) FROM tasks').fetchone()[0],
            'completed_tasks': conn.execute("SELECT COUNT(*) FROM tasks WHERE status = 'done'").fetchone()[0],
            'pending_tasks': conn.execute("SELECT COUNT(*) FROM tasks WHERE status = 'todo'").fetchone()[0],
            'in_progress_tasks': conn.execute("SELECT COUNT(*) FROM tasks WHERE status = 'in_progress'").fetchone()[0],
        }
    conn.close()
    return stats
