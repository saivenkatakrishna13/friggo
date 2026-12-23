# IncidentFlow browser tests

Use the project's Node version with a local MongoDB server binary (`mongod`) on your PATH. Install the client and server dependencies first. Run these commands from the repository root.

```sh
npm ci --prefix tests/e2e
cd tests/e2e
npx playwright install chromium
npm run test:smoke
npm test
```

Each run creates a private temporary directory and prints its location. It starts a disposable local replica set, runs the Express API with generated test credentials and serves a production client build. The copied application excludes environment files. No Atlas account or running development server is needed.

Use the configured single worker. Tests share fictional accounts and the final empty-state check clears the disposable incident data. Some failure scenarios intercept browser requests to simulate server and network errors.

After teardown the report, build log, screenshots and any failure artifacts stay in the printed directory. The database, test signing key and application copy are removed. Treat failure artifacts as private because they may contain test session data.
