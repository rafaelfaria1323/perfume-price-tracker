DENO ?= deno

.PHONY: help check db-test functions-test tool-test app-get app-check app-build app-smoke app-run app-screenshots
help: ## Show the commands
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sed -E 's/:.*## /\t/'

check: db-test functions-test tool-test ## Everything but the app

db-test: ## Migrations and SQL tests on a local Postgres
	tool/db_test.sh
	tool/test_save_vault.sh

# TEST_DATABASE_URL: the database db-test leaves behind; without it the
# store test is skipped.
functions-test: ## Format, lint and test the Edge Functions
	cd supabase/functions && $(DENO) fmt --check && $(DENO) lint && $(DENO) check refresh/index.ts push/index.ts && \
	  $(DENO) test --allow-read=. --allow-env --allow-net=127.0.0.1:5432

tool-test: ## Test and lint the scripts in tool/
	python3 -m unittest discover -s tool -p "test_*.py"
	shellcheck tool/*.sh

app-get: ## Install the app's packages and make its texts
	cd app && flutter pub get --enforce-lockfile

app-check: app-get ## Format, analyze and test the app
	cd app && dart format --output=none --set-exit-if-changed lib test
	cd app && flutter analyze
	cd app && flutter test --exclude-tags=screenshots --reporter=compact

app-build: app-get ## The app for the web, in app/build/web
	cd app && flutter build web --release --no-web-resources-cdn --dart-define-from-file=env/web.json

app-smoke: ## Whether the built app starts in a real Chrome
	tool/app_smoke.sh app/build/web app/build/smoke.png

app-run: app-get ## Run the app in Chrome
	cd app && flutter run -d chrome --dart-define-from-file=env/web.json

app-screenshots: app-get ## Pictures of the screens, in app/build/screenshots
	cd app && flutter test --update-goldens --tags=screenshots
