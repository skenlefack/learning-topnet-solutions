#!/usr/bin/env bash
# ============================================================================
# Topnet Solutions Academy — One-command production deploy
#
# Builds the images on THIS machine (the 1 vCPU / 2 GB VM cannot build them),
# ships them over SSH, syncs the server repo and restarts only the services
# given, then waits for them to be healthy.
#
#   infra/scripts/deploy.sh frontend academy-commerce
#   infra/scripts/deploy.sh backend            # the six Fastify services
#   infra/scripts/deploy.sh --pull-only        # repo sync only (traefik, scripts)
#
# Env: DEPLOY_HOST (default 179.237.122.141), DEPLOY_USER (ubuntu),
#      DEPLOY_KEY (../key/TopnetSolutionsKey next to the repo).
# Database migrations are NOT applied: the script lists new ones to run by hand.
# ============================================================================
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DEPLOY_HOST="${DEPLOY_HOST:-179.237.122.141}"
DEPLOY_USER="${DEPLOY_USER:-ubuntu}"
DEPLOY_KEY="${DEPLOY_KEY:-$REPO_DIR/../key/TopnetSolutionsKey}"
REMOTE_DIR=/opt/topnet-academy
# academy-live is left out: live classes are hidden (no BBB server), so it stays
# stopped; deploy it by name once they come back
BACKEND_SERVICES=(academy-course academy-learning academy-assessment academy-commerce academy-tutor)

log()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }
remote() { ssh -i "$DEPLOY_KEY" -o BatchMode=yes "$DEPLOY_USER@$DEPLOY_HOST" "$@"; }

# ---------------------------------------------------------------------------
# Arguments
# ---------------------------------------------------------------------------
SERVICES=()
PULL_ONLY=false
for arg in "$@"; do
  case "$arg" in
    --pull-only) PULL_ONLY=true ;;
    backend) SERVICES+=("${BACKEND_SERVICES[@]}") ;;
    frontend|academy-course|academy-learning|academy-assessment|academy-live|academy-commerce|academy-tutor) SERVICES+=("$arg") ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) fail "unknown service '$arg' (frontend, backend, academy-<name>, --pull-only)" ;;
  esac
done
$PULL_ONLY || [ ${#SERVICES[@]} -gt 0 ] || fail "nothing to deploy (see --help)"

# ---------------------------------------------------------------------------
# 1. The server pulls from GitHub: what is deployed must be pushed
# ---------------------------------------------------------------------------
cd "$REPO_DIR"
[ -f "$DEPLOY_KEY" ] || fail "SSH key not found: $DEPLOY_KEY"
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] || fail "checkout main first"
[ -z "$(git status --porcelain --untracked-files=no)" ] || fail "commit or stash your changes first"
git fetch -q github main
[ "$(git rev-parse HEAD)" = "$(git rev-parse github/main)" ] || fail "push main to GitHub first (local and github/main differ)"
TARGET=$(git rev-parse --short HEAD)

# ---------------------------------------------------------------------------
# 2. The server must have no local edits to tracked files: a pull would
#    revert them (the TirageSoft Traefik routes were lost that way once)
# ---------------------------------------------------------------------------
log "Checking the server repository"
DIRTY=$(remote "cd $REMOTE_DIR && git status --porcelain --untracked-files=no")
[ -z "$DIRTY" ] || fail "the server has local changes, commit them to the repo first:
$DIRTY"
PREVIOUS=$(remote "cd $REMOTE_DIR && git rev-parse --short HEAD")

# ---------------------------------------------------------------------------
# 3. Build locally, one image at a time
# ---------------------------------------------------------------------------
IMAGES=()
for svc in "${SERVICES[@]}"; do
  log "Building $svc ($TARGET)"
  if [ "$svc" = frontend ]; then
    docker build -q -f infra/docker/Dockerfile.frontend -t topnet-academy-frontend:latest frontend
  else
    docker build -q -f infra/docker/Dockerfile.service --build-arg SERVICE_NAME="$svc" -t "topnet-academy-$svc:latest" backend
  fi
  IMAGES+=("topnet-academy-$svc:latest")
done

if [ ${#IMAGES[@]} -gt 0 ]; then
  log "Shipping ${#IMAGES[@]} image(s) to $DEPLOY_HOST"
  docker save "${IMAGES[@]}" | gzip -1 | remote 'gunzip | docker load'
fi

# ---------------------------------------------------------------------------
# 4. Sync the repo, restart the services
# ---------------------------------------------------------------------------
log "Updating $REMOTE_DIR: $PREVIOUS -> $TARGET"
remote "cd $REMOTE_DIR && git pull -q --ff-only origin main"

NEW_MIGRATIONS=$(git diff --name-only --diff-filter=A "$PREVIOUS" HEAD -- backend/migrations || true)
CHANGED_INFRA=$(git diff --name-only "$PREVIOUS" HEAD -- docker-compose.yml infra/ai infra/scripts/backup-cron.conf || true)

if [ ${#SERVICES[@]} -gt 0 ]; then
  log "Restarting: ${SERVICES[*]}"
  remote "cd $REMOTE_DIR && docker compose up -d --no-deps --no-build ${SERVICES[*]}"

  log "Waiting for the services to be healthy"
  for svc in "${SERVICES[@]}"; do
    container="academy-${svc#academy-}"
    status=unknown
    for _ in $(seq 1 36); do
      status=$(remote "docker inspect -f '{{.State.Health.Status}}' $container" 2>/dev/null || echo missing)
      [ "$status" = healthy ] && break
      sleep 5
    done
    if [ "$status" = healthy ]; then
      echo "  ok  $container"
    else
      remote "docker logs --tail 40 $container" || true
      fail "$container is '$status' after 3 min (logs above)"
    fi
  done
  remote 'docker image prune -f >/dev/null'
fi

# ---------------------------------------------------------------------------
# 5. Smoke test the public sites served by this Traefik
# ---------------------------------------------------------------------------
log "Public checks"
for url in https://learning.topnet-solutions.com/ https://tirage.topnet-solutions.com/; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$url" || echo 000)
  case "$code" in 2*|3*) echo "  ok  $code $url" ;; *) fail "$url answered $code" ;; esac
done

if [ -n "$NEW_MIGRATIONS" ]; then
  printf '\n\033[1;33mNew migrations to apply by hand (backup first):\033[0m\n%s\n' "$NEW_MIGRATIONS"
fi
if [ -n "$CHANGED_INFRA" ]; then
  printf '\n\033[1;33mChanged infra files (other containers / cron may need an update):\033[0m\n%s\n' "$CHANGED_INFRA"
fi
log "Deployed $TARGET"
