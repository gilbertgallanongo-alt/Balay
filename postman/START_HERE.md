# Balay LOCAL - Final
1. Use a separate local PostgreSQL test database and private .env. Never use the shared Render database. In VS Code run `$env:PORT=3000; npm start`.
2. Import only `Balay.postman_collection.json` from this folder. Select No environment; variables are stored in the collection. Close old request tabs.
3. Run folders 01–05 in order, then 06. Register landlord generates fresh fictional credentials; login captures tokens; Create listing captures IDs. Do not restart folder 01 midway.
4. In folder 03 select the bundled `demo-photo.png` manually in Body > binary if Postman cannot resolve the relative file path. Set Postman working directory to this folder for runner file access.
5. Optional A is manual before folder 07. OSRM needs campus coordinates and internet. External payment is not active; use the separate loopback fictional demo collection instead. No real payments.
6. Run 07 last to archive the test listing and logout. Test accounts, inquiries and rent records remain. Do not run on production.
7. Save actual test results; do not export tokens. Expected statuses are in each request Tests script.
