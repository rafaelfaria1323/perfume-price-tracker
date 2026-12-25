DENO ?= deno

.PHONY: help check db-test functions-test
help: ## Show the commands
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sed -E 's/:.*## /\t/'

check: db-test functions-test ## Everything CI runs

db-test: ## Migrations and SQL tests on a local Postgres
	tool/db_test.sh

functions-test: ## Format, lint and test the Edge Functions
	cd supabase/functions && $(DENO) fmt --check && $(DENO) lint && $(DENO) test --allow-read=.
