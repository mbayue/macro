#!/usr/bin/env bash
# Configure AWS Lightsail inbound public ports on the `macro` instance:
#
#   Inbound tcp 80 and 443: Cloudflare IPv4 + IPv6 ranges only, so CF-Connecting-IP
#                           cannot be spoofed by hitting the VM directly.
#   Inbound tcp 22:         ${SSH_ALLOW_CIDR:-0.0.0.0/0} (SSH is key-only; narrow it
#                           to your own address when you can). Default also opens ::/0.
#
# NOTE: Lightsail firewall filters INBOUND traffic only. Outbound control for
# Sandboxes lives in the egress proxy (proxy/proxy.ts), not here.
#
# Usage:
#   deploy/macro/lightsail-firewall.sh --dry-run
#   deploy/macro/lightsail-firewall.sh
#
# Environment:
#   LIGHTSAIL_INSTANCE     instance name (default: macro; refuses yue-demo)
#   AWS_PROFILE            AWS CLI profile (optional; passes --profile if set)
#   AWS_REGION             AWS region (default: ap-southeast-1)
#   SSH_ALLOW_CIDR         comma-separated IPv4/IPv6 CIDRs for port 22 (default 0.0.0.0/0)
#
# Requires: bash, curl, jq (and aws CLI v2 when not using --dry-run).
set -euo pipefail

INSTANCE_NAME="${LIGHTSAIL_INSTANCE:-macro}"
AWS_REGION="${AWS_REGION:-ap-southeast-1}"
SSH_ALLOW_CIDR="${SSH_ALLOW_CIDR:-0.0.0.0/0}"
DRY_RUN=0

die() { echo "error: $*" >&2; exit 1; }
say() { echo "$*"; }

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "unknown argument: $arg (use --dry-run or --help)" ;;
  esac
done

command -v curl >/dev/null 2>&1 || die "curl is required"
command -v jq >/dev/null 2>&1 || die "jq is required"
if (( DRY_RUN == 0 )); then
  command -v aws >/dev/null 2>&1 || die "aws CLI v2 is required"
fi

[[ "$INSTANCE_NAME" != "yue-demo" ]] || die "refusing to attach Cloudflare-only rules to yue-demo"

fetch_ranges() { # url kind(v4|v6)
  local body line re n=0
  body=$(curl -fsS --max-time 20 "$1") || die "could not fetch $1"
  if [[ "$2" == v4 ]]; then
    re='^[0-9]{1,3}(\.[0-9]{1,3}){3}/[0-9]{1,2}$'
  else
    re='^[0-9A-Fa-f:]+/[0-9]{1,3}$'
  fi
  while IFS= read -r line; do
    line=${line%$'\r'}
    [[ -z "$line" ]] && continue
    [[ "$line" =~ $re ]] || die "unexpected line in $1: $line"
    printf '%s\n' "$line"
    n=$((n + 1))
  done <<<"$body"
  (( n >= 3 )) || die "$1 returned fewer than 3 ranges"
}

CF_V4=$(fetch_ranges https://www.cloudflare.com/ips-v4 v4 | jq -R . | jq -s .)
CF_V6=$(fetch_ranges https://www.cloudflare.com/ips-v6 v6 | jq -R . | jq -s .)

IFS=',' read -r -a SSH_CIDRS <<<"$SSH_ALLOW_CIDR"
SSH_V4_LIST=()
SSH_V6_LIST=()
for cidr in "${SSH_CIDRS[@]}"; do
  cidr=${cidr// /}
  [[ -n "$cidr" ]] || continue
  [[ "$cidr" == */* ]] || die "SSH_ALLOW_CIDR entries must be CIDRs (got: $cidr)"
  if [[ "$cidr" == *:* ]]; then
    SSH_V6_LIST+=("$cidr")
  else
    SSH_V4_LIST+=("$cidr")
  fi
done
if [[ "$SSH_ALLOW_CIDR" == "0.0.0.0/0" ]]; then
  SSH_V6_LIST+=("::/0")
fi

SSH_V4_JSON=$(printf '%s\n' "${SSH_V4_LIST[@]+"${SSH_V4_LIST[@]}"}" | jq -R 'select(length > 0)' | jq -s .)
SSH_V6_JSON=$(printf '%s\n' "${SSH_V6_LIST[@]+"${SSH_V6_LIST[@]}"}" | jq -R 'select(length > 0)' | jq -s .)

PAYLOAD=$(jq -nc \
  --arg inst "$INSTANCE_NAME" \
  --argjson ssh4 "$SSH_V4_JSON" \
  --argjson ssh6 "$SSH_V6_JSON" \
  --argjson cf4 "$CF_V4" \
  --argjson cf6 "$CF_V6" \
  '{
    instanceName: $inst,
    portInfos: [
      { fromPort: 22, toPort: 22, protocol: "tcp", cidrs: $ssh4, ipv6Cidrs: $ssh6 },
      { fromPort: 80, toPort: 80, protocol: "tcp", cidrs: $cf4, ipv6Cidrs: $cf6 },
      { fromPort: 443, toPort: 443, protocol: "tcp", cidrs: $cf4, ipv6Cidrs: $cf6 }
    ]
  }')

RULE_COUNT=$(printf '%s' "$PAYLOAD" | jq '[.portInfos[] | (.cidrs | length) + (.ipv6Cidrs | length)] | add')
say "Cloudflare ranges: $(printf '%s' "$CF_V4" | jq length) IPv4, $(printf '%s' "$CF_V6" | jq length) IPv6 (total Lightsail rules: $RULE_COUNT/60)"
(( RULE_COUNT <= 60 )) || die "$RULE_COUNT rules exceed Lightsail's 60-rule limit per instance"

if (( DRY_RUN == 1 )); then
  say "[dry-run] payload for '$INSTANCE_NAME' ($AWS_REGION):"
  printf '%s\n' "$PAYLOAD" | jq .
  exit 0
fi

AWS_ARGS=(--region "$AWS_REGION")
if [[ -n "${AWS_PROFILE:-}" ]]; then
  AWS_ARGS+=(--profile "$AWS_PROFILE")
fi

aws lightsail put-instance-public-ports "${AWS_ARGS[@]}" --cli-input-json "$PAYLOAD"
aws lightsail get-instance-port-states "${AWS_ARGS[@]}" --instance-name "$INSTANCE_NAME"
