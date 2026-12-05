# 5-Minute Demo Walkthrough — Project Echo

1. **Sign In (0:30)**: Open Echo and click **Sign in with Demo ID (Admin)** (`demo@echo.local`). Point out the clean, calm 5-item workspace.
2. **Ingest Organizational Memory (1:00)**: Go to **Knowledge**, multi-select `01_project_alpha_technical_report.md`, `02_team_meeting_notes.md`, `03_historical_database_issue_report.md`, and `05_organizational_decision_records.md` from `sample_data/`. Watch statuses progress `queued → reading → indexing → analyzing → ready`.
3. **Grounded Q&A & Follow-ups (1:15)**: Go to **Ask Echo**.
   - Ask: *"What decisions were made in Project Alpha, and why?"* Click a `[1]` citation chip to show the exact source snippet.
   - Follow up: *"What problems came up there?"* (resolved in context).
   - Ask: *"What is the office Wi-Fi password in Zurich?"* → Echo honestly responds it couldn't find supporting information.
4. **The Star Feature: Forgotten Knowledge Discovery (1:15)**: Return to **Knowledge** and upload `04_project_beta_progress_report.md`. Without running any search, open **Discoveries** (or notice the notification bell): Echo automatically surfaces the Project Alpha PgBouncer connection-pool solution for Project Beta's timeouts, explaining similarities, differences, and citations to both sides. Rate it **Useful**.
5. **Memory Evolution & Conflicts (1:00)**: Open **Insights → Conflicts** to see the `Database A` vs `Database B` contradiction between Document 1 and Document 5 (older marked *Possibly outdated*, both preserved), then **Timeline** and **Analytics** (showing the unanswered Wi-Fi question as an Information Gap).
