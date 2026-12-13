#!/usr/bin/env bash
# Deploys Awaaz to Cloud Run from local source. Safe to re-run: APIs/secrets/IAM bindings
# are all idempotent, and the deploy itself just rolls out a new revision.
#
# Secrets (GEMINI_API_KEY, TELEGRAM_BOT_TOKEN) are read from the local .env file and sent to
# Secret Manager via stdin — never echoed to the terminal and never passed as a CLI argument.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

PROJECT_ID="${PROJECT_ID:-awaaz-voice-16206}"
REGION="asia-south1"
SERVICE_NAME="awaaz"

if [ ! -f .env ]; then
  echo "Error: .env not found at repo root. Copy .env.example to .env and fill it in first." >&2
  exit 1
fi

dotenv_value() {
  grep -E "^$1=" .env | tail -n1 | cut -d'=' -f2- | tr -d '\r' || true
}

echo "==> Enabling required APIs on $PROJECT_ID"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  --project "$PROJECT_ID"

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

# Creates the secret (or adds a new version if it already exists) from a value read out of
# .env, then grants the Cloud Run runtime service account access to read it. Returns 1
# (without failing the script) if there's no value and no pre-existing secret to fall back on.
sync_secret() {
  local name="$1" required="$2" value
  value="$(dotenv_value "$name")"

  local exists=false
  if gcloud secrets describe "$name" --project "$PROJECT_ID" >/dev/null 2>&1; then
    exists=true
  fi

  if [ -n "$value" ]; then
    if [ "$exists" = true ]; then
      printf '%s' "$value" | gcloud secrets versions add "$name" --project "$PROJECT_ID" --data-file=- >/dev/null
      echo "    $name: added a new secret version from .env"
    else
      printf '%s' "$value" | gcloud secrets create "$name" --project "$PROJECT_ID" --data-file=- --replication-policy=automatic >/dev/null
      echo "    $name: created secret from .env"
      exists=true
    fi
  elif [ "$exists" = true ]; then
    echo "    $name: no value in .env, keeping the existing secret version"
  else
    if [ "$required" = true ]; then
      echo "Error: $name has no value in .env and no existing secret in Secret Manager." >&2
      echo "Fill in $name in .env and re-run." >&2
      exit 1
    fi
    echo "    $name: no value in .env and no existing secret — skipping (left unset on Cloud Run)"
    return 1
  fi

  gcloud secrets add-iam-policy-binding "$name" \
    --project "$PROJECT_ID" \
    --member "serviceAccount:${RUNTIME_SA}" \
    --role "roles/secretmanager.secretAccessor" \
    --condition=None >/dev/null
}

echo "==> Syncing secrets to Secret Manager"
SECRET_PAIRS=()
if sync_secret GEMINI_API_KEY true; then
  SECRET_PAIRS+=("GEMINI_API_KEY=GEMINI_API_KEY:latest")
fi
if sync_secret TELEGRAM_BOT_TOKEN false; then
  SECRET_PAIRS+=("TELEGRAM_BOT_TOKEN=TELEGRAM_BOT_TOKEN:latest")
fi
if sync_secret TICKET_WEBHOOK_SECRET false; then
  SECRET_PAIRS+=("TICKET_WEBHOOK_SECRET=TICKET_WEBHOOK_SECRET:latest")
fi

echo "==> Building plain env vars from .env"
ENV_PAIRS=("DB_DRIVER=memory" "NODE_ENV=production")
add_env_from_dotenv() {
  local key="$1" val
  val="$(dotenv_value "$key")"
  if [ -n "$val" ]; then
    ENV_PAIRS+=("${key}=${val}")
    echo "    $key: set"
  fi
}
add_env_from_dotenv LIVE_MODEL
add_env_from_dotenv EMBED_MODEL
add_env_from_dotenv MAX_SESSIONS
add_env_from_dotenv MAX_SESSION_MINUTES
add_env_from_dotenv GOOGLE_GENAI_USE_VERTEXAI
add_env_from_dotenv GOOGLE_CLOUD_PROJECT
add_env_from_dotenv GOOGLE_CLOUD_LOCATION
add_env_from_dotenv TELEGRAM_CHAT_TECH
add_env_from_dotenv TELEGRAM_CHAT_SUPPLY
add_env_from_dotenv TELEGRAM_CHAT_DESIGN
add_env_from_dotenv TELEGRAM_CHAT_TRAINING
add_env_from_dotenv TELEGRAM_CHAT_SOFTWARE
add_env_from_dotenv TELEGRAM_CHAT_DEFAULT
add_env_from_dotenv ONBOARDING_SHEET_ID
add_env_from_dotenv ONBOARDING_SHEET_GID
add_env_from_dotenv TICKET_WEBHOOK_URL

join_with() {
  local IFS="$1"
  shift
  echo "$*"
}
ENV_VARS_JOINED="$(join_with ';' "${ENV_PAIRS[@]}")"

DEPLOY_ARGS=(
  run deploy "$SERVICE_NAME"
  --project "$PROJECT_ID"
  --source .
  --region "$REGION"
  --timeout=3600
  --min-instances=1
  --max-instances=1
  --session-affinity
  --memory=512Mi
  --allow-unauthenticated
  --set-env-vars "^;^${ENV_VARS_JOINED}"
)

if [ "${#SECRET_PAIRS[@]}" -gt 0 ]; then
  SECRETS_JOINED="$(join_with ';' "${SECRET_PAIRS[@]}")"
  DEPLOY_ARGS+=(--set-secrets "^;^${SECRETS_JOINED}")
fi

echo "==> Deploying $SERVICE_NAME to Cloud Run ($REGION)"
gcloud "${DEPLOY_ARGS[@]}"

SERVICE_URL="$(gcloud run services describe "$SERVICE_NAME" --project "$PROJECT_ID" --region "$REGION" --format='value(status.url)')"
echo ""
echo "==> Deployed: $SERVICE_URL"
