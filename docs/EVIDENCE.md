# Evidence guide
Run `powershell -ExecutionPolicy Bypass -File .\capture-documentation.ps1` from the project root while the local server is running. Captures public home, architecture, comparison and reconstructed previews at 1440×900 and 390×844; saves fresh test, count and comparison logs. Review actual output. Authenticated dashboard screenshots can be captured using `node scripts/capture-system.mjs`. For location-only recapture use `node scripts/capture-location.mjs`; inspect the resulting map images. Hide tokens, private locations and credentials in evidence. Historical initial screenshot and genuine group review remain outstanding. See API-TEST-RESULTS.md. Render deployment of 6143d75 was confirmed by the team; latest UI deployment and external Stripe verification remain pending. Existing screenshots are historical.

Postman repair evidence: see postman-repair-results.txt (transcribed from the team-provided terminal output). Save an actual terminal screenshot separately; do not expose tokens.

Database diagram: [MySQL Workbench export](Balay_ERD.png) and [editable model](Balay_ERD.mwb).
