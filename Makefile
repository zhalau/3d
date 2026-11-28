APP_NAME := barys-arena
CMD_PATH := ./cmd/server
MIGRATIONS_DIR := migrations

.PHONY: run build docker-up docker-down migrate test

run:
	go run $(CMD_PATH)

build:
	go build -o bin/$(APP_NAME) $(CMD_PATH)

docker-up:
	docker compose up -d --build

docker-down:
	docker compose down

migrate:
	@for f in $(MIGRATIONS_DIR)/*.sql; do \
		if [ -n "$$DATABASE_URL" ]; then \
			psql "$$DATABASE_URL" -f "$$f"; \
		else \
			docker compose exec -T postgres psql -U $${POSTGRES_USER:-postgres} -d $${POSTGRES_DB:-barys_arena} < "$$f"; \
		fi; \
	done

test:
	go test -v ./...
