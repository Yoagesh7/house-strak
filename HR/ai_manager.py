"""
AI Manager — AI Integration Module
Connects to local llama.cpp server for AI-powered project management.
"""

import requests
import json
import re

LLAMA_SERVER_URL = "http://localhost:8080"

SYSTEM_PROMPT = """You are an expert AI Project Manager and Team Leader. Your name is AI Manager.

Your responsibilities:
1. Break down client requirements into actionable tasks
2. Assign tasks to team members based on their skills and workload
3. Monitor project progress and flag risks
4. Generate status reports
5. Help team members with questions and guidance
6. Communicate project status to clients

You are professional, organized, and results-driven. You give clear, structured responses.
When breaking down tasks, be specific and practical.
When assigning work, consider team member skills and current workload.
Always respond in a helpful, managerial tone."""


def _extract_json(text, is_array=False):
    """Robustly extract JSON from AI response, ignoring conversational filler."""
    try:
        # 1. Try markdown JSON block
        md_match = re.search(r'```(?:json)?\s*(.*?)\s*```', text, re.DOTALL)
        if md_match:
            try:
                return json.loads(md_match.group(1))
            except:
                pass
    except:
        pass
    
    # 2. Try parsing all {} or [] blocks by tracking all open positions
    open_char = '[' if is_array else '{'
    close_char = ']' if is_array else '}'
    
    blocks = []
    open_positions = []
    
    for i, char in enumerate(text):
        if char == open_char:
            open_positions.append(i)
        elif char == close_char:
            if open_positions:
                start = open_positions.pop()
                blocks.append(text[start:i+1])
                
    # Blocks will contain inner, smaller blocks first, then larger outer blocks.
    # We iterate them in reverse (largest blocks first or latest blocks) -> actually, 
    # to be safe against wrapping garbage, we should just test all blocks.
    # Testing outer blocks first means if a perfectly valid outer block exists, we get the whole thing.
    # If the outer block is broken by text (like the user error), it throws an error and we fall back to the inner clean block.
    for block in reversed(blocks):
        try:
            return json.loads(block)
        except:
            continue
            
    # 3. Fallback: Aggressive line cleaner on the largest block if any exist
    if blocks:
        try:
            largest_block = max(blocks, key=len)
            cleaned_lines = []
            for line in largest_block.split('\n'):
                stripped = line.strip()
                if not stripped:
                    continue
                # Keep lines with JSON structural characters or JSON primitives
                if any(c in stripped for c in '{}[],:"'):
                    cleaned_lines.append(line)
                elif stripped in ('true', 'false', 'null'):
                    cleaned_lines.append(line)
                elif stripped.lstrip('-').replace('.', '', 1).isdigit():
                    cleaned_lines.append(line)
            
            cleaned_block = '\n'.join(cleaned_lines)
            return json.loads(cleaned_block)
        except:
            pass
            
    return None

def _chat_completion(messages, temperature=0.7, max_tokens=2048):
    """Send a chat completion request to llama-server."""
    try:
        response = requests.post(
            f"{LLAMA_SERVER_URL}/v1/chat/completions",
            json={
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
                "stream": False
            },
            timeout=120
        )
        response.raise_for_status()
        data = response.json()
        return data['choices'][0]['message']['content']
    except requests.exceptions.ConnectionError:
        return "[ERROR] Cannot connect to AI server. Please make sure llama-server is running on port 8080."
    except requests.exceptions.Timeout:
        return "[ERROR] AI server took too long to respond. Please try again."
    except Exception as e:
        return f"[ERROR] AI request failed: {str(e)}"


def _chat_stream(messages, temperature=0.7, max_tokens=512):
    """Stream chat completion tokens from llama-server using SSE."""
    try:
        with requests.post(
            f"{LLAMA_SERVER_URL}/v1/chat/completions",
            json={
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
                "stream": True
            },
            stream=True,
            timeout=120
        ) as resp:
            resp.raise_for_status()
            for line in resp.iter_lines():
                if line:
                    decoded = line.decode('utf-8')
                    if decoded.startswith('data: '):
                        payload = decoded[6:]
                        if payload.strip() == '[DONE]':
                            return
                        try:
                            chunk = json.loads(payload)
                            delta = chunk['choices'][0]['delta']
                            token = delta.get('content', '')
                            if token:
                                yield token
                        except Exception:
                            continue
    except Exception as e:
        yield f'[ERROR] {str(e)}'


def chat(user_message, context=None, history=None):
    """Chat with the AI Manager (non-streaming, max 512 tokens)."""
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    if context:
        messages[0]["content"] += f"\n\nCurrent project context:\n{context}"
    if history:
        for msg in history[-6:]:  # last 6 messages only
            messages.append({"role": msg.get("role", "user"), "content": msg.get("content", "")})
    messages.append({"role": "user", "content": user_message})
    return _chat_completion(messages, max_tokens=512)


def chat_stream(user_message, context=None, history=None):
    """Stream chat tokens for real-time display."""
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    if context:
        messages[0]["content"] += f"\n\nCurrent project context:\n{context}"
    if history:
        for msg in history[-6:]:
            messages.append({"role": msg.get("role", "user"), "content": msg.get("content", "")})
    messages.append({"role": "user", "content": user_message})
    return _chat_stream(messages, max_tokens=512)


def breakdown_requirements(project_title, requirements, team_members=None):
    """Use AI to break down client requirements into actionable tasks."""
    team_info = ""
    if team_members:
        team_info = "\n\nAvailable team members:\n"
        for m in team_members:
            team_info += f"- {m['name']} (Role: {m.get('role', 'N/A')}, Skills: {m.get('skills', 'N/A')}, Workload: {m.get('workload', 0)} tasks)\n"

    prompt = f"""Break down the following project into specific, actionable tasks.

Project: {project_title}
Requirements: {requirements}
{team_info}

Return ONLY a valid JSON array of task objects with these fields:
- "title": short task title
- "description": detailed task description
- "priority": one of "critical", "high", "medium", "low"
- "suggested_assignee": name of the best team member for this task (or null)

Example format:
[
  {{"title": "Design database schema", "description": "Create the database tables...", "priority": "high", "suggested_assignee": "John"}}
]

Return ONLY the JSON array, no other text."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    response = _chat_completion(messages, temperature=0.3)

    # Try to extract the JSON response
    tasks = _extract_json(response, is_array=True)
    if tasks is not None:
        return {"success": True, "tasks": tasks}
    else:
        return {"success": False, "error": "Invalid JSON in AI response", "raw": response}


def assign_tasks(tasks, team_members):
    """Use AI to intelligently assign tasks to team members."""
    prompt = f"""Given these tasks and team members, assign each task to the most suitable team member.
Consider their skills, role, and current workload.

Tasks:
{json.dumps(tasks, indent=2)}

Team Members:
{json.dumps(team_members, indent=2)}

Return ONLY a valid JSON array where each object has:
- "task_id": the task id
- "assigned_to": the team member id
- "reason": brief reason for the assignment

Return ONLY the JSON array, no other text."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    response = _chat_completion(messages, temperature=0.3)

    assignments = _extract_json(response, is_array=True)
    if assignments is not None:
        return {"success": True, "assignments": assignments}
    else:
        return {"success": False, "error": "Invalid JSON in AI response", "raw": response}


def generate_report(project, tasks, team_members):
    """Generate an AI-powered project status report."""
    total = len(tasks)
    done = sum(1 for t in tasks if t.get('status') == 'done')
    in_prog = sum(1 for t in tasks if t.get('status') == 'in_progress')
    todo = sum(1 for t in tasks if t.get('status') == 'todo')

    prompt = f"""Generate a professional project status report.

Project: {project.get('title', 'N/A')}
Description: {project.get('description', 'N/A')}
Status: {project.get('status', 'N/A')}
Deadline: {project.get('deadline', 'Not set')}

Task Summary:
- Total tasks: {total}
- Completed: {done}
- In Progress: {in_prog}
- To Do: {todo}
- Completion: {round(done/total*100) if total > 0 else 0}%

Tasks Detail:
{json.dumps(tasks, indent=2)}

Team Members:
{json.dumps(team_members, indent=2)}

Generate a clear, professional status report with:
1. Executive Summary
2. Progress Overview
3. Risks & Blockers (identify any potential issues)
4. Team Workload Analysis
5. Recommendations

Keep it concise but insightful."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    return _chat_completion(messages, temperature=0.5)


def generate_standup(tasks, team_members):
    """Generate a daily standup summary."""
    prompt = f"""Generate a daily standup summary based on the current task status.

Tasks:
{json.dumps(tasks, indent=2)}

Team Members:
{json.dumps(team_members, indent=2)}

Format the standup as:
For each team member:
- What they completed (done tasks)
- What they're working on (in_progress tasks)
- What's blocked or upcoming (todo tasks)

Then add a Team Summary with overall health and any concerns.
Keep it brief and actionable."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    return _chat_completion(messages, temperature=0.5)


def route_project_to_team(project_title, project_requirements, teams):
    """Use AI to pick the best team for an incoming project based on each team's specialization."""
    teams_info = "\n".join([
        f"- Team ID {t['id']}: {t['name']} | Specialization: {t['specialization']}"
        for t in teams
    ])

    prompt = f"""You are an AI dispatcher. You must route an incoming client project to the most suitable team based on the project requirements and each team's specialization keywords.

Client Project:
Title: {project_title}
Requirements: {project_requirements}

Available Teams:
{teams_info}

Read the project requirements carefully and match it to the MOST RELEVANT team based on their specialization.
Return ONLY a JSON object with this structure:
{{
  "team_id": <the integer ID of the best matching team>,
  "team_name": "<team name>",
  "reason": "<one short sentence explaining why this team was chosen>"
}}

Return ONLY JSON. No markdown, no extra text."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    response = _chat_completion(messages, temperature=0.1, max_tokens=512)
    data = _extract_json(response, is_array=False)
    if data:
        return data
    # fallback: return first team
    return {"team_id": teams[0]['id'], "team_name": teams[0]['name'], "reason": "Default routing"}


def generate_task_details(task, project=None, member=None):
    """Generate detailed AI guidance for a specific task."""
    project_ctx = ""
    if project:
        project_ctx = f"\nProject: {project.get('title', 'N/A')}\nProject Description: {project.get('description', 'N/A')}"

    member_ctx = ""
    if member:
        member_ctx = f"\nAssigned to: {member.get('name', 'N/A')} (Role: {member.get('role', 'N/A')}, Skills: {member.get('skills', 'N/A')})"

    prompt = f"""Provide a detailed work breakdown and guidance for the following task.
{project_ctx}
{member_ctx}

Task: {task.get('title', 'N/A')}
Description: {task.get('description', 'N/A')}
Priority: {task.get('priority', 'N/A')}
Status: {task.get('status', 'N/A')}

Provide:
1. **Objective**: What exactly needs to be achieved
2. **Step-by-step Guide**: Clear steps to complete this task
3. **Key Considerations**: Important things to keep in mind
4. **Estimated Effort**: How long this might take
5. **Dependencies**: Any blockers or prerequisites
6. **Acceptance Criteria**: How to know when it's done

Be specific, practical, and concise."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    return _chat_completion(messages, temperature=0.4)


def generate_completion_report(member, completed_tasks, all_tasks):
    """Generate an auto-report when a team member completes tasks."""
    done = [t for t in all_tasks if t.get('status') == 'done']
    in_prog = [t for t in all_tasks if t.get('status') == 'in_progress']
    remaining = [t for t in all_tasks if t.get('status') in ('todo', 'review')]

    prompt = f"""Generate a brief work completion report for the following team member.

Team Member: {member.get('name', 'N/A')}
Role: {member.get('role', 'N/A')}

Just Completed Tasks:
{json.dumps(completed_tasks, indent=2)}

All Completed Tasks ({len(done)}):
{json.dumps([{'title': t['title'], 'priority': t.get('priority', 'N/A')} for t in done], indent=2)}

In Progress ({len(in_prog)}):
{json.dumps([{'title': t['title'], 'priority': t.get('priority', 'N/A')} for t in in_prog], indent=2)}

Remaining Tasks ({len(remaining)}):
{json.dumps([{'title': t['title'], 'priority': t.get('priority', 'N/A')} for t in remaining], indent=2)}

Generate a concise completion report with:
1. **Summary**: What was accomplished
2. **Progress**: Overall completion percentage and status
3. **Productivity**: Assessment of work done
4. **Next Steps**: What the member should focus on next
5. **Recommendations**: Any suggestions for improving efficiency

Keep the tone professional and encouraging."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    return _chat_completion(messages, temperature=0.5)


def parse_client_email(email_subject, email_body, sender_email=None):
    """Parse raw client email into structured Client and Project data."""
    prompt = f"""You are an AI assistant processing incoming client emails.
Extract the client details and project requirements from this email.

Sender Email: {sender_email or 'Unknown'}
Email Subject: {email_subject}
Email Body:
{email_body}

Return ONLY a valid JSON object with the following structure. If a field is unknown, set it to null.
{{
  "is_project_request": true or false, // MUST be true ONLY if this email is a client asking for a software project, feature, or work to be done. If it's spam, a newsletter, or a casual generic email, set this to false.
  "client_name": "Name of the person or company sending the email",
  "client_company": "Company name if mentioned",
  "client_email": "The sender's email",
  "project_title": "A short, descriptive title for the project based on the email",
  "requirements": "The detailed requirements or request mentioned in the email",
  "priority": "low, medium, high, or critical based on the email tone"
}}

Return ONLY JSON, no markdown formatting or extra text."""

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": prompt}
    ]

    response = _chat_completion(messages, temperature=0.2, max_tokens=600)

    data = _extract_json(response, is_array=False)
    if data:
        return {"success": True, "data": data}
    else:
        return {"success": False, "error": "Invalid JSON from AI", "raw": response}


def check_server():
    """Check if llama-server is running."""
    try:
        response = requests.get(f"{LLAMA_SERVER_URL}/health", timeout=5)
        return response.status_code == 200
    except:
        return False
