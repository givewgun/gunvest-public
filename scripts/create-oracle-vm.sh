#!/bin/bash
# ══════════════════════════════════════════════════════════════════════
# GunVest — Oracle Cloud VM Creation with Auto-Retry
#
# Singapore A1 capacity is often exhausted. This script retries until
# a slot opens up, then configures GitHub Secrets automatically.
#
# Usage: bash scripts/create-oracle-vm.sh
# Leave running in background. Check create-oracle-vm.log for progress.
# ══════════════════════════════════════════════════════════════════════

OCI="/c/Program Files (x86)/Oracle/oci_cli/oci.exe"
GH="/c/Program Files/GitHub CLI/gh.exe"
GITHUB_REPO="givewgun/gunvest"
LOG="$(dirname "$0")/create-oracle-vm.log"

TENANCY_ID="ocid1.tenancy.oc1..aaaaaaaaf5pe5byjgg4upyrf23qsmng7kzhlbjfj5722fdkselkyfussy2ua"
SUBNET_ID="ocid1.subnet.oc1.ap-singapore-1.aaaaaaaa7av23agfbhrkgkv3ozsampxcw42pzvhk3hoqmc4wp7534upfsd3q"
IMAGE_ID="ocid1.image.oc1.ap-singapore-1.aaaaaaaafa5ym7zga7cbi5sgagpc6kkwjdsst3vccqxxi4bm7rrvgz4o7wba"
AD="ZaCL:AP-SINGAPORE-1-AD-1"
SSH_KEY="/Users/gunka/OneDrive/Documents/gunvest/gunvest-pvt.key"

RETRY_INTERVAL=120  # Retry every 2 minutes
MAX_RETRIES=720     # Try for up to 24 hours (720 × 2min)

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG"; }

log "═══════════════════════════════════════════════"
log " GunVest — Oracle VM Creation with Auto-Retry"
log " Will retry every ${RETRY_INTERVAL}s (up to 24h)"
log "═══════════════════════════════════════════════"

for i in $(seq 1 $MAX_RETRIES); do
  log "Attempt $i/$MAX_RETRIES: Launching VM.Standard.A1.Flex (1 OCPU / 6GB)..."

  RESULT=$("$OCI" compute instance launch \
    --compartment-id "$TENANCY_ID" \
    --availability-domain "$AD" \
    --display-name "gunvest" \
    --image-id "$IMAGE_ID" \
    --shape "VM.Standard.A1.Flex" \
    --shape-config '{"ocpus":1,"memoryInGBs":6}' \
    --subnet-id "$SUBNET_ID" \
    --assign-public-ip true \
    --ssh-authorized-keys-file "${SSH_KEY}.pub" \
    --boot-volume-size-in-gbs 50 \
    2>&1)

  if echo "$RESULT" | grep -q "Out of host capacity"; then
    log "  No capacity yet. Waiting ${RETRY_INTERVAL}s..."
    sleep $RETRY_INTERVAL
    continue
  fi

  if echo "$RESULT" | grep -q '"id"'; then
    INSTANCE_ID=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['data']['id'])")
    log "  Instance created! ID: $INSTANCE_ID"
    break
  fi

  # Other error
  log "  Unexpected error: $RESULT"
  log "  Waiting ${RETRY_INTERVAL}s before retry..."
  sleep $RETRY_INTERVAL
done

if [ -z "${INSTANCE_ID:-}" ]; then
  log "ERROR: Failed to create instance after $MAX_RETRIES attempts"
  exit 1
fi

# ── Wait for instance to be RUNNING ───────────────────────────────────
log "Waiting for instance to reach RUNNING state..."
for i in $(seq 1 60); do
  STATE=$("$OCI" compute instance get \
    --instance-id "$INSTANCE_ID" \
    --query "data.\"lifecycle-state\"" \
    --raw-output 2>&1)
  log "  State: $STATE"
  if [ "$STATE" = "RUNNING" ]; then
    break
  fi
  sleep 10
done

# ── Get Public IP ──────────────────────────────────────────────────────
log "Getting public IP..."
sleep 15  # Allow VNIC attachment to complete
PUBLIC_IP=$("$OCI" compute instance list-vnics \
  --instance-id "$INSTANCE_ID" \
  --query "data[0].\"public-ip\"" \
  --raw-output 2>&1)

if [ -z "$PUBLIC_IP" ] || [ "$PUBLIC_IP" = "null" ]; then
  log "ERROR: Could not get public IP"
  log "Find it manually: $OCI compute instance list-vnics --instance-id $INSTANCE_ID"
  exit 1
fi

log "═══════════════════════════════════════════════"
log " VM is RUNNING!"
log " Public IP: $PUBLIC_IP"
log " Instance:  $INSTANCE_ID"
log "═══════════════════════════════════════════════"

# ── Update GitHub Secret ───────────────────────────────────────────────
log "Updating ORACLE_VM_HOST GitHub Secret to: $PUBLIC_IP"
echo "$PUBLIC_IP" | "$GH" secret set ORACLE_VM_HOST --repo "$GITHUB_REPO"

log "Done!"
log ""
log "Next steps:"
log "1. Create a GitHub PAT at: https://github.com/settings/tokens/new"
log "   (Fine-grained token → givewgun/gunvest → Contents: Read-only)"
log "2. Upload and run setup:"
log "   scp -i $SSH_KEY scripts/oracle-vm-setup.sh opc@${PUBLIC_IP}:/tmp/"
log "   ssh -i $SSH_KEY opc@${PUBLIC_IP}"
log "   bash /tmp/oracle-vm-setup.sh <YOUR_GITHUB_PAT>"