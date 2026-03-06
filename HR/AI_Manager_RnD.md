# Research & Development (R&D) Report: AI Manager

## 1. Executive Summary

**Project Name:** AI Manager  
**Objective:** To design and develop an intelligent web application that automates the core responsibilities of a Project Manager and Team Leader using advanced Natural Language Processing (NLP).  
**Core Innovation:** Implementing a fully local, privacy-preserving Large Language Model (Phi-3 via `llama.cpp`) to ingest unstructured client requirements and output structured project architectures, task breakdowns, intelligent team assignments, and automated status reporting.

## 2. Problem Statement

Modern software development and agency workflows are bottlenecked by administrative overhead. Project Managers spend up to 40% of their time on repetitive tasks:
- Manually parsing client emails and translating them into technical requirements.
- Breaking down high-level requirements into granular, actionable tasks.
- Assessing team member availability and skill sets to assign work optimally.
- Chasing updates and writing daily/weekly status reports.

**The goal of this R&D initiative** was to determine if a lightweight, locally hosted LLM could perform these cognitive tasks with high reliability, thereby reducing administrative overhead to near zero.

## 3. Technology Stack & Architecture

To achieve a rapid prototype with robust capabilities, the following stack was selected:

1.  **AI Engine:** `llama.cpp` serving the **Phi-3-Mini (4k context, Q4 quantized)** model.
    *   *Rationale:* Phi-3-Mini offers GPT-3.5-level reasoning capabilities in a highly compressed format (under 3GB). Running it locally ensures zero token costs, complete data privacy for client communications, and offline functionality.
2.  **Backend Framework:** Python / Flask.
    *   *Rationale:* Flask provides a lightweight, unopinionated routing structure ideal for rapid API development and seamless integration with the Python `requests` library for LLM communication.
3.  **Database:** SQLite.
    *   *Rationale:* A file-based MVT (Model-View-Template) database allows for instant setup without complex server configurations, handling relational data (Clients → Projects → Tasks, Team Members) efficiently for the prototype scale.
4.  **Frontend:** Vanilla HTML, CSS, JavaScript (Single Page Application architecture).
    *   *Rationale:* A custom-built, dependency-free frontend ensures maximum performance and deep integration of the premium dark-themed "glassmorphism" UI design language.

## 4. Key Innovations & R&D Outcomes

### 4.1. Automated Requirement Engineering (Task Breakdown)
*   **Mechanism:** The application concatenates project descriptions and client requirements into a carefully engineered prompt. The LLM is forced to return a strictly formatted JSON array defining task titles, detailed descriptions, priority levels, and suggested assignees.
*   **Result:** The system successfully translates vague client requests (e.g., "Build a landing page") into specific technical tasks (e.g., "Design hero section," "Implement email capture API," "Configure DNS").

### 4.2. Algorithmic + AI Task Assignment
*   **Mechanism:** When tasks require assignment, the AI is fed the current state of the `team_members` table, including their roles, predefined skills, and current numeric workload. The AI context window evaluates the best fit for each task.
*   **Result:** The model demonstrates the ability to balance workload. For example, assigning a Python task to a backend developer, unless their workload is critical, in which case it may suggest a full-stack developer.

### 4.3. Natural Language Email Integration (IMAP Polling)
*   **Mechanism:** Instead of requiring manual data entry, an asynchronous daemon (`email_listener.py`) polls an IMAP email inbox.
*   **R&D Breakthrough:** When a new email arrives, the raw body text is passed to the LLM. The LLM uses entity extraction to deduce the Sender Name, Company, parsed Project Scope, and inferred Priority. The system then automatically injects these into the SQLite database as a new `Client` and `Project`.

### 4.4. The "Tick-to-Report" Workflow
*   **Mechanism:** Team members view their individual profiles containing only their assigned active tasks. By simply clicking a checkbox next to completed items, they trigger the `/api/ai/completion-report` endpoint.
*   **Result:** The AI reads the delta between the old state and new state, generating a culturally appropriate, encouraging, and detailed markdown status report for stakeholders, completely eliminating the need for developers to write manual updates.

## 5. Challenges and Mitigations

1.  **Challenge:** LLM Hallucinations causing application crashes when parsing JSON.
    *   *Mitigation:* Developed a robust Regex fallback pattern (`re.search(r'\[.*\]', response, re.DOTALL)`) combined with strict system prompts enforcing "Return ONLY JSON" to sanitize outputs before backend processing.
2.  **Challenge:** AI Server Connection Timeouts.
    *   *Mitigation:* Implemented a background heart-beat check (`/api/ai/status`) to inform the user visually if the `llama-server` goes offline, preventing infinite loading states on the frontend.
3.  **Challenge:** Context Window Limits.
    *   *Mitigation:* For large projects, sending the entire task list to the AI could exceed the 4k token limit of Phi-3. The chat history integration was engineered to only pass the last 10 messages and a highly condensed summary of active tasks to preserve tokens for reasoning.

## 6. Future Roadmap

While the hackathon prototype successfully proves the concept, the following areas are identified for future R&D:

1.  **Vector Database (RAG) Integration:** Implementing ChromaDB or Faiss to store past projects. This would allow the AI to estimate task effort and timeframes based on historical team performance.
2.  **Webhooks & CI/CD Links:** Connecting the tasks directly to GitHub or GitLab issues, allowing the AI Manager to read commit messages and mark tasks as "Review" automatically.
3.  **Agentic Capabilities:** Allowing the AI Manager to autonomously send clarification emails back to the client if the provided requirements are too vague to generate a project scope.

## 7. Conclusion

The AI Manager project successfully demonstrates that the cognitive load of project management can be offloaded to local Large Language Models. By combining zero-setup SQlite databases, a sleek custom frontend, and advanced prompt engineering, the application transforms raw unstructured communication (emails/chats) into structured, actionable business intelligence without human intervention.
