"""
AI Manager — Main Flask Application
AI-powered Project Manager and Team Leader replacement.
"""

from flask import Flask, render_template, request, jsonify, session, redirect, url_for, Response, stream_with_context
import database as db
import ai_manager as ai
import os
import json
import threading
import hashlib
from email_listener import poll_emails
from functools import wraps

app = Flask(__name__)
app.secret_key = 'ai-manager-hackathon-2026'

def get_hash(pw):
    return hashlib.sha256(pw.encode()).hexdigest()

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('login_page'))
        return f(*args, **kwargs)
    return decorated_function

# ─── PAGES ────────────────────────────────────────────────────────────

@app.route('/login')
def login_page():
    return render_template('login.html')

@app.route('/')
@login_required
def index():
    return render_template('index.html')

# ─── AUTH API ─────────────────────────────────────────────────────────

@app.route('/api/auth/login', methods=['POST'])
def auth_login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({'success': False, 'message': 'Username and password required'}), 400
        
    user = db.get_user_by_username(username)
    if user and user['password_hash'] == get_hash(password):
        session['user_id'] = user['id']
        session['username'] = user['username']
        session['role'] = user['role']
        session['team_id'] = user['team_id']
        session['team_name'] = user['team_name']
        session['department_name'] = user['department_name']
        
        return jsonify({
            'success': True, 
            'user': {
                'username': user['username'],
                'role': user['role'],
                'team_name': user['team_name'],
                'department_name': user['department_name']
            }
        })
    
    return jsonify({'success': False, 'message': 'Invalid credentials'}), 401

@app.route('/api/auth/logout', methods=['POST'])
def auth_logout():
    session.clear()
    return jsonify({'success': True})

@app.route('/api/auth/me', methods=['GET'])
def auth_me():
    if 'user_id' in session:
        return jsonify({
            'success': True,
            'user': {
                'id': session['user_id'],
                'username': session.get('username'),
                'role': session.get('role'),
                'team_id': session.get('team_id'),
                'team_name': session.get('team_name'),
                'department_name': session.get('department_name')
            }
        })
    return jsonify({'success': False}), 401


# ─── DASHBOARD API ───────────────────────────────────────────────────

@app.route('/api/dashboard')
@login_required
def dashboard():
    team_id = session.get('team_id')
    stats = db.get_dashboard_stats(team_id)
    recent_projects = db.get_all_projects(team_id)[:5]
    recent_tasks = db.get_all_tasks(team_id)[:10]
    return jsonify({
        'stats': stats,
        'recent_projects': recent_projects,
        'recent_tasks': recent_tasks
    })


# ─── CLIENT API ──────────────────────────────────────────────────────

@app.route('/api/clients', methods=['GET', 'POST'])
def clients():
    if request.method == 'GET':
        return jsonify(db.get_all_clients())
    elif request.method == 'POST':
        data = request.json
        client_id = db.add_client(
            name=data.get('name', ''),
            email=data.get('email', ''),
            company=data.get('company', ''),
            phone=data.get('phone', ''),
            requirements=data.get('requirements', ''),
            notes=data.get('notes', '')
        )
        return jsonify({'id': client_id, 'message': 'Client added successfully'}), 201


@app.route('/api/clients/<int:client_id>', methods=['GET', 'PUT', 'DELETE'])
def client_detail(client_id):
    if request.method == 'GET':
        client = db.get_client(client_id)
        if client:
            return jsonify(client)
        return jsonify({'error': 'Client not found'}), 404
    elif request.method == 'PUT':
        data = request.json
        db.update_client(client_id, **data)
        return jsonify({'message': 'Client updated successfully'})
    elif request.method == 'DELETE':
        db.delete_client(client_id)
        return jsonify({'message': 'Client deleted successfully'})


# ─── TEAM MEMBER API ─────────────────────────────────────────────────

@app.route('/api/team', methods=['GET', 'POST'])
@login_required
def team():
    team_id = session.get('team_id')
    role = session.get('role', '')
    
    # Fallback for existing sessions that logged in before team_id was added 
    if not team_id and 'username' in session:
        user = db.get_user_by_username(session['username'])
        if user:
            role = user.get('role', '')
            session['role'] = role
            if user.get('team_id'):
                team_id = user['team_id']
                session['team_id'] = team_id
            
    if request.method == 'GET':
        return jsonify(db.get_all_team_members(team_id=team_id))
        
    elif request.method == 'POST':
        data = request.json
        
        # Admins can add members without a team; TLS MUST be on a team
        if not team_id and role != 'admin':
            return jsonify({'success': False, 'message': 'You must be assigned to a team to add members.'}), 403
            
        member_id = db.add_team_member(
            team_id=team_id,
            name=data.get('name', ''),
            email=data.get('email', ''),
            role=data.get('role', ''),
            skills=data.get('skills', ''),
            availability=data.get('availability', 'available')
        )
        return jsonify({'id': member_id, 'message': 'Team member added successfully'}), 201



@app.route('/api/team/<int:member_id>', methods=['GET', 'PUT', 'DELETE'])
def team_detail(member_id):
    if request.method == 'GET':
        member = db.get_team_member(member_id)
        if member:
            return jsonify(member)
        return jsonify({'error': 'Team member not found'}), 404
    elif request.method == 'PUT':
        data = request.json
        db.update_team_member(member_id, **data)
        return jsonify({'message': 'Team member updated successfully'})
    elif request.method == 'DELETE':
        db.delete_team_member(member_id)
        return jsonify({'message': 'Team member deleted successfully'})


# ─── PROJECT API ─────────────────────────────────────────────────────

@app.route('/api/projects', methods=['GET', 'POST'])
@login_required
def projects():
    team_id = session.get('team_id')
    if request.method == 'GET':
        return jsonify(db.get_all_projects(team_id))
    elif request.method == 'POST':
        data = request.json
        project_id = db.add_project(
            title=data.get('title', ''),
            client_id=data.get('client_id'),
            team_id=team_id,
            description=data.get('description', ''),
            status=data.get('status', 'planning'),
            priority=data.get('priority', 'medium'),
            deadline=data.get('deadline', '')
        )
        return jsonify({'id': project_id, 'message': 'Project created successfully'}), 201


@app.route('/api/projects/<int:project_id>', methods=['GET', 'PUT', 'DELETE'])
def project_detail(project_id):
    if request.method == 'GET':
        project = db.get_project(project_id)
        if project:
            project['tasks'] = db.get_tasks_by_project(project_id)
            return jsonify(project)
        return jsonify({'error': 'Project not found'}), 404
    elif request.method == 'PUT':
        data = request.json
        db.update_project(project_id, **data)
        return jsonify({'message': 'Project updated successfully'})
    elif request.method == 'DELETE':
        db.delete_project(project_id)
        return jsonify({'message': 'Project deleted successfully'})


# ─── TASK API ────────────────────────────────────────────────────────

@app.route('/api/tasks', methods=['GET', 'POST'])
@login_required
def tasks():
    team_id = session.get('team_id')
    if request.method == 'GET':
        project_id = request.args.get('project_id')
        if project_id:
            return jsonify(db.get_tasks_by_project(int(project_id)))
        return jsonify(db.get_all_tasks(team_id))
    elif request.method == 'POST':
        data = request.json
        task_id = db.add_task(
            project_id=data.get('project_id'),
            title=data.get('title', ''),
            description=data.get('description', ''),
            assigned_to=data.get('assigned_to'),
            status=data.get('status', 'todo'),
            priority=data.get('priority', 'medium'),
            deadline=data.get('deadline', '')
        )
        return jsonify({'id': task_id, 'message': 'Task created successfully'}), 201


@app.route('/api/tasks/<int:task_id>', methods=['PUT', 'DELETE'])
def task_detail(task_id):
    if request.method == 'PUT':
        data = request.json
        db.update_task(task_id, **data)
        return jsonify({'message': 'Task updated successfully'})
    elif request.method == 'DELETE':
        db.delete_task(task_id)
        return jsonify({'message': 'Task deleted successfully'})


# ─── AI API ──────────────────────────────────────────────────────────

@app.route('/api/chat', methods=['POST'])
def ai_chat():
    data = request.json
    user_message = data.get('message', '')
    project_id = data.get('project_id')
    context = None
    if project_id:
        project = db.get_project(project_id)
        tasks = db.get_tasks_by_project(project_id)
        if project:
            context = f"Project: {project['title']}\nStatus: {project['status']}\nTasks: {len(tasks)} total"
    history = db.get_messages(project_id)
    db.add_message('user', user_message, project_id)
    response = ai.chat(user_message, context=context, history=history)
    db.add_message('assistant', response, project_id)
    return jsonify({'response': response})


@app.route('/api/chat/stream', methods=['GET'])
def ai_chat_stream():
    """Stream AI chat response token-by-token with SSE."""
    from flask import Response, stream_with_context
    user_message = request.args.get('message', '')
    project_id = request.args.get('project_id')
    if project_id:
        try:
            project_id = int(project_id)
        except (ValueError, TypeError):
            project_id = None

    context = None
    if project_id:
        project = db.get_project(project_id)
        tasks = db.get_tasks_by_project(project_id)
        if project:
            context = f"Project: {project['title']}\nStatus: {project['status']}\nTasks: {len(tasks)} total"

    history = db.get_messages(project_id)
    db.add_message('user', user_message, project_id)

    full_response = []

    def generate():
        for token in ai.chat_stream(user_message, context=context, history=history):
            full_response.append(token)
            yield f"data: {json.dumps({'token': token})}\n\n"
        db.add_message('assistant', ''.join(full_response), project_id)
        yield "data: [DONE]\n\n"

    return Response(
        stream_with_context(generate()),
        mimetype='text/event-stream',
        headers={
            'Cache-Control': 'no-cache',
            'X-Accel-Buffering': 'no'
        }
    )



@app.route('/api/ai/breakdown', methods=['POST'])
def ai_breakdown():
    data = request.json
    project_id = data.get('project_id')
    project = db.get_project(project_id)

    if not project:
        return jsonify({'error': 'Project not found'}), 404

    team_members = db.get_all_team_members()
    client = db.get_client(project['client_id']) if project['client_id'] else None
    requirements = project.get('description', '')
    if client and client.get('requirements'):
        requirements += "\n" + client['requirements']

    result = ai.breakdown_requirements(project['title'], requirements, team_members)

    if result['success']:
        # Save tasks to database
        created_tasks = []
        for task_data in result['tasks']:
            # Try to match suggested assignee to a team member
            assigned_to = None
            suggested = task_data.get('suggested_assignee', '')
            if suggested:
                for m in team_members:
                    if m['name'].lower() in suggested.lower() or suggested.lower() in m['name'].lower():
                        assigned_to = m['id']
                        break

            task_id = db.add_task(
                project_id=project_id,
                title=task_data.get('title', 'Untitled Task'),
                description=task_data.get('description', ''),
                assigned_to=assigned_to,
                priority=task_data.get('priority', 'medium')
            )
            created_tasks.append({'id': task_id, **task_data})

        # Update project status
        db.update_project(project_id, status='in_progress')

        return jsonify({
            'success': True,
            'tasks': created_tasks,
            'message': f'Created {len(created_tasks)} tasks from requirements'
        })
    else:
        return jsonify(result), 500


@app.route('/api/ai/assign', methods=['POST'])
def ai_assign():
    data = request.json
    project_id = data.get('project_id')

    tasks = db.get_tasks_by_project(project_id)
    team_members = db.get_all_team_members()

    if not tasks:
        return jsonify({'error': 'No tasks found'}), 404
    if not team_members:
        return jsonify({'error': 'No team members found'}), 404

    # Prepare data for AI
    task_list = [{'id': t['id'], 'title': t['title'], 'description': t.get('description', ''), 'priority': t['priority']} for t in tasks]
    member_list = [{'id': m['id'], 'name': m['name'], 'role': m.get('role', ''), 'skills': m.get('skills', ''), 'workload': m.get('workload', 0)} for m in team_members]

    result = ai.assign_tasks(task_list, member_list)

    if result['success']:
        for assignment in result['assignments']:
            task_id = assignment.get('task_id')
            assigned_to = assignment.get('assigned_to')
            if task_id and assigned_to:
                db.update_task(task_id, assigned_to=assigned_to)

        return jsonify({
            'success': True,
            'assignments': result['assignments'],
            'message': 'Tasks assigned successfully'
        })
    else:
        return jsonify(result), 500


@app.route('/api/ai/report', methods=['POST'])
def ai_report():
    data = request.json
    project_id = data.get('project_id')

    project = db.get_project(project_id)
    if not project:
        return jsonify({'error': 'Project not found'}), 404

    tasks = db.get_tasks_by_project(project_id)
    team_members = db.get_all_team_members()

    report = ai.generate_report(project, tasks, team_members)
    return jsonify({'report': report})


@app.route('/api/ai/status')
def ai_status():
    is_online = ai.check_server()
    return jsonify({'online': is_online})


# ─── PROFILE API ─────────────────────────────────────────────────────

@app.route('/api/team/<int:member_id>/profile')
def member_profile(member_id):
    """Get a team member's profile with all their assigned tasks."""
    member = db.get_team_member(member_id)
    if not member:
        return jsonify({'error': 'Team member not found'}), 404

    # Get all tasks assigned to this member
    all_tasks = db.get_all_tasks()
    member_tasks = [t for t in all_tasks if t.get('assigned_to') == member_id]

    # Group tasks by status
    tasks_by_status = {
        'todo': [t for t in member_tasks if t['status'] == 'todo'],
        'in_progress': [t for t in member_tasks if t['status'] == 'in_progress'],
        'review': [t for t in member_tasks if t['status'] == 'review'],
        'done': [t for t in member_tasks if t['status'] == 'done']
    }

    total = len(member_tasks)
    done = len(tasks_by_status['done'])

    return jsonify({
        'member': member,
        'tasks': member_tasks,
        'tasks_by_status': tasks_by_status,
        'stats': {
            'total': total,
            'done': done,
            'in_progress': len(tasks_by_status['in_progress']),
            'todo': len(tasks_by_status['todo']),
            'review': len(tasks_by_status['review']),
            'progress': round((done / total) * 100) if total > 0 else 0
        }
    })


@app.route('/api/ai/task-details', methods=['POST'])
def ai_task_details():
    """Get AI-generated detailed info about a specific task."""
    data = request.json
    task_id = data.get('task_id')
    member_id = data.get('member_id')

    # Get task info
    all_tasks = db.get_all_tasks()
    task = next((t for t in all_tasks if t['id'] == task_id), None)
    if not task:
        return jsonify({'error': 'Task not found'}), 404

    # Get project and member context
    project = db.get_project(task['project_id']) if task.get('project_id') else None
    member = db.get_team_member(member_id) if member_id else None

    details = ai.generate_task_details(task, project=project, member=member)
    return jsonify({'details': details, 'task': task})


@app.route('/api/ai/completion-report', methods=['POST'])
def ai_completion_report():
    """Auto-generate a report when a member ticks tasks as done."""
    data = request.json
    member_id = data.get('member_id')
    completed_task_ids = data.get('completed_task_ids', [])

    member = db.get_team_member(member_id)
    if not member:
        return jsonify({'error': 'Team member not found'}), 404

    # Mark the tasks as done
    completed_tasks = []
    for tid in completed_task_ids:
        db.update_task(tid, status='done')
        all_tasks = db.get_all_tasks()
        task = next((t for t in all_tasks if t['id'] == tid), None)
        if task:
            completed_tasks.append(task)

    # Get updated task list for this member
    all_tasks = db.get_all_tasks()
    member_tasks = [t for t in all_tasks if t.get('assigned_to') == member_id]

    # Generate AI report
    report = ai.generate_completion_report(member, completed_tasks, member_tasks)

    return jsonify({
        'report': report,
        'completed': len(completed_tasks),
        'remaining': len([t for t in member_tasks if t['status'] != 'done'])
    })

import imaplib
import email
from email.header import decode_header
from email_listener import get_body, clean_text

@app.route('/api/email/inbox', methods=['GET'])
def get_email_inbox():
    """Fetch all emails persisted in the local history."""
    try:
        emails = db.get_all_inbox_emails()
        return jsonify({'emails': emails})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/email/process_bulk', methods=['POST'])
def process_bulk_emails():
    """Process multiple emails from the inbox_emails table."""
    data = request.json
    email_ids = data.get('email_ids', [])
    
    if not email_ids:
        return jsonify({'error': 'No email IDs provided'}), 400

    results = []
    emails = db.get_all_inbox_emails()
    
    for email_id in email_ids:
        # Find email in db
        email_record = next((e for e in emails if e['id'] == email_id), None)
        if not email_record:
            continue
            
        if email_record['status'] == 'processed':
            results.append({'id': email_id, 'success': False, 'message': 'Already processed'})
            continue
            
        # 1. Parse email with AI
        result = ai.parse_client_email(email_record['subject'], email_record['body'], email_record['sender'])
        
        if not result.get('success'):
            results.append({'id': email_id, 'success': False, 'message': 'AI Parsing failed'})
            continue
            
        parsed = result['data']

        # 1.5. Ignore non-project emails
        if parsed.get('is_project_request') is False:
            db.update_email_status(email_id, 'ignored')
            results.append({'id': email_id, 'success': True, 'ignored': True})
            continue

        # 2. Check if client exists
        clients = db.get_all_clients()
        client_id = None
        for c in clients:
            if c.get('email') and parsed.get('client_email') and c['email'].lower() == parsed['client_email'].lower():
                client_id = c['id']
                break
        if not client_id and parsed.get('client_name'):
            for c in clients:
                if c['name'].lower() == parsed['client_name'].lower():
                    client_id = c['id']
                    break

        if not client_id:
            client_id = db.add_client(
                name=parsed.get('client_name') or email_record['sender'].split('@')[0] or 'Unknown Client',
                email=parsed.get('client_email') or email_record['sender'],
                company=parsed.get('client_company', ''),
                requirements="Automatically captured from email.",
                notes=f"Source Email: {email_record['subject']}"
            )

        # 3. Create Project
        project_title = parsed.get('project_title') or email_record['subject'] or 'New Email Request'
        project_desc = parsed.get('requirements') or email_record['body']
        
        project_id = db.add_project(
            title=project_title,
            client_id=client_id,
            description=project_desc,
            status='planning',
            priority=parsed.get('priority', 'medium').lower(),
            deadline=''
        )

        all_teams = db.get_all_teams()
        routed_team_id = None
        if all_teams:
            routing = ai.route_project_to_team(project_title, project_desc, all_teams)
            routed_team_id = routing.get('team_id')
            if routed_team_id:
                db.update_project(project_id, description=f"[TEAM:{routed_team_id}] {project_desc}")

        team_members = db.get_all_team_members(team_id=routed_team_id)
        if not team_members:
            team_members = db.get_all_team_members()
            
        breakdown_res = ai.breakdown_requirements(project_title, project_desc, team_members)
        
        if breakdown_res.get('success'):
            for task_data in breakdown_res['tasks']:
                db.add_task(
                    project_id=project_id,
                    title=task_data.get('title', 'Untitled Task'),
                    description=task_data.get('description', ''),
                    priority=task_data.get('priority', 'medium')
                )
            db.update_project(project_id, status='in_progress')
        
        db.update_email_status(email_id, 'processed')
        results.append({'id': email_id, 'success': True, 'project_id': project_id})

    return jsonify({'success': True, 'results': results})


@app.route('/api/email/process', methods=['POST'])
def process_incoming_email():
    """Process an incoming client email, create client, and create project."""
    data = request.json
    sender_email = data.get('sender_email', '')
    subject = data.get('subject', '')
    body = data.get('body', '')

    if not body:
        return jsonify({'error': 'Email body is required'}), 400

    # 1. Parse email with AI
    result = ai.parse_client_email(subject, body, sender_email)
    
    if not result.get('success'):
        return jsonify(result), 500
    parsed = result['data']

    # 1.5. Ignore non-project emails
    # We check if explicitly False. If it's missing, we default to assuming it might be a project just in case.
    if parsed.get('is_project_request') is False:
        return jsonify({
            'success': True,
            'ignored': True,
            'message': 'AI determined this is not a client project request (spam/general email). Ignored.'
        })

    # 2. Check if client exists (by email or name)
    clients = db.get_all_clients()
    client_id = None
    
    # Try match by email
    for c in clients:
        if c.get('email') and parsed.get('client_email') and c['email'].lower() == parsed['client_email'].lower():
            client_id = c['id']
            break
    
    # Try match by name if email failed
    if not client_id and parsed.get('client_name'):
        for c in clients:
            if c['name'].lower() == parsed['client_name'].lower():
                client_id = c['id']
                break

    # Create new client if not found
    if not client_id:
        client_id = db.add_client(
            name=parsed.get('client_name') or sender_email.split('@')[0] or 'Unknown Client',
            email=parsed.get('client_email') or sender_email,
            company=parsed.get('client_company', ''),
            requirements="Automatically captured from email.",
            notes=f"Source Email: {subject}"
        )

    # 3. Create the Project
    project_title = parsed.get('project_title') or subject or 'New Email Request'
    project_desc = parsed.get('requirements') or body
    
    project_id = db.add_project(
        title=project_title,
        client_id=client_id,
        description=project_desc,
        status='planning',
        priority=parsed.get('priority', 'medium').lower(),
        deadline=''
    )

    # 3.5 AI Team Routing: pick the best team for this project domain
    all_teams = db.get_all_teams()
    routed_team_id = None
    routing_reason = ''
    if all_teams:
        routing = ai.route_project_to_team(project_title, project_desc, all_teams)
        routed_team_id = routing.get('team_id')
        routing_reason = routing.get('reason', '')
        # Save team_id on the project (extend project table usage via description tagging)
        if routed_team_id:
            db.update_project(project_id, description=f"[TEAM:{routed_team_id}] {project_desc}")

    # 4. Auto-breakdown tasks
    team_members = db.get_all_team_members(team_id=routed_team_id)
    if not team_members:
        team_members = db.get_all_team_members()  # fallback: all members
    breakdown_res = ai.breakdown_requirements(project_title, project_desc, team_members)
    
    new_tasks = []
    if breakdown_res.get('success'):
        for task_data in breakdown_res['tasks']:
            task_id = db.add_task(
                project_id=project_id,
                title=task_data.get('title', 'Untitled Task'),
                description=task_data.get('description', ''),
                priority=task_data.get('priority', 'medium')
            )
            new_tasks.append({'id': task_id, **task_data})
            
        db.update_project(project_id, status='in_progress')
        
        # 5. Auto-assign tasks to team members
        if new_tasks and team_members:
            task_list = [{'id': t['id'], 'title': t['title'], 'description': t.get('description', ''), 'priority': t['priority']} for t in new_tasks]
            member_list = [{'id': m['id'], 'name': m['name'], 'role': m.get('role', ''), 'skills': m.get('skills', ''), 'workload': m.get('workload', 0)} for m in team_members]
            
            assign_res = ai.assign_tasks(task_list, member_list)
            if assign_res.get('success'):
                for assignment in assign_res['assignments']:
                    tid = assignment.get('task_id')
                    mid = assignment.get('assigned_to')
                    if tid and mid:
                        db.update_task(tid, assigned_to=mid)

    return jsonify({
        'success': True,
        'client_id': client_id,
        'project_id': project_id,
        'parsed_data': parsed,
        'tasks_created': len(new_tasks),
        'routed_team': routing_reason,
        'message': f'Successfully processed email into new project, routed to team, and auto-created {len(new_tasks)} tasks.'
    })


# ─── STARTUP ─────────────────────────────────────────────────────────

if __name__ == '__main__':
    db.init_db()
    print("\n" + "=" * 50)
    print("  AI MANAGER — Hackathon Project")
    print("  http://localhost:5000")
    print("=" * 50)

    # Check AI server
    if ai.check_server():
        print("  [OK] AI Server is online")
    else:
        print("  [!!] AI Server is OFFLINE")
        print("  Run: E:\\llama_cpp\\llama-server.exe -m E:\\llama_cpp\\Phi-3-mini-4k-instruct-q4.gguf -c 4096 --port 8080")

    print("=" * 50 + "\n")
    
    # Start Email Listener
    if os.getenv("EMAIL_ACCOUNT") and os.getenv("EMAIL_PASSWORD"):
        email_thread = threading.Thread(target=poll_emails, daemon=True)
        email_thread.start()
        print(f"[SYSTEM] IMAP Email Listener started for {os.getenv('EMAIL_ACCOUNT')}")
    else:
        print("[SYSTEM] No email credentials found in .env. Skipping real email integration.")

    app.run(debug=True, port=5000)
