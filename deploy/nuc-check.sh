#!/usr/bin/env bash
# READ-ONLY inventory of the NUC before installing My Daymark (ARCHITECTURE.md §9).
# It changes nothing: no installs, no restarts, no writes outside stdout.
# Usage:  bash nuc-check.sh > nuc-report.txt   (then share the report)
set -u
section() { printf '\n===== %s =====\n' "$1"; }
have() { command -v "$1" >/dev/null 2>&1; }

section "System"
uname -a
[ -r /etc/os-release ] && . /etc/os-release && echo "OS: ${PRETTY_NAME:-unknown}"
echo "CPU: $(nproc 2>/dev/null) cores"; free -h 2>/dev/null | head -2
df -h / /var/lib/docker 2>/dev/null

section "Docker"
if have docker; then
  docker --version; docker compose version 2>/dev/null || echo "docker compose plugin: not found"
  docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}' 2>/dev/null || echo "(no permission to list containers: re-run with sudo or as a docker group member)"
  docker network ls 2>/dev/null
  docker volume ls 2>/dev/null
else
  echo "docker: not installed"
fi

section "Listening TCP ports"
if have ss; then ss -tlnp 2>/dev/null || ss -tln; elif have netstat; then netstat -tln; fi

section "PostgreSQL installations"
for b in psql postgres pg_ctl pg_lsclusters; do have "$b" && echo "$b: $(command -v "$b")"; done
have psql && psql --version
have pg_lsclusters && pg_lsclusters
if have systemctl; then systemctl list-units --type=service --all 2>/dev/null | grep -i -E 'postgres|pgsql' || echo "no postgres systemd units"; fi
have docker && docker ps --format '{{.Names}} {{.Image}}' 2>/dev/null | grep -i postgres || true
ls -d /etc/postgresql/* /var/lib/postgresql/* 2>/dev/null

section "Reverse proxies / web servers"
for s in nginx caddy traefik apache2 httpd haproxy; do
  have "$s" && echo "$s binary: $(command -v "$s")"
  have systemctl && systemctl is-active "$s" 2>/dev/null | sed "s/^/$s service: /"
done
have docker && docker ps --format '{{.Names}} {{.Image}}' 2>/dev/null | grep -i -E 'nginx|caddy|traefik|haproxy|proxy' || true

section "Firewall"
have ufw && (ufw status 2>/dev/null || echo "ufw: needs sudo to read")
have firewall-cmd && firewall-cmd --state 2>/dev/null
have nft && echo "nftables present"

section "Time and timezone"
timedatectl 2>/dev/null | grep -E 'Time zone|synchronized' || date

section "Done (nothing was changed)"
