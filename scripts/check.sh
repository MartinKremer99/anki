#!/bin/bash
# Builds once, then runs all independent checks at the same time. Add "cards" to check the card files too.
cd "$(dirname "$0")/.." || exit 1
out=$(mktemp -d)
server=
trap '[ -n "$server" ] && kill $server 2>/dev/null && wait $server 2>/dev/null; rm -rf "$out"' EXIT
names=(); pids=()
part() { names+=("$1"); shift; "$@" >"$out/${names[${#names[@]}-1]}.log" 2>&1 & pids+=($!); }

# These need no server, so they start right away.
part types pnpm exec tsc --noEmit
part unit pnpm exec vitest run
[ "$1" = cards ] && part cards pnpm exec vitest run --config vitest.cards.config.ts

# Vite allows one build of a project at a time, so the second one runs while the first is being tested.
build() { pnpm exec vite build --outDir "$out/$1" --emptyOutDir >"$out/build-$1.log" 2>&1 || { tail -30 "$out/build-$1.log"; exit 1; }; }
port=$((4200 + RANDOM % 700))
mkdir -p "$out/dist" "$out/cloud"
node scripts/serve.mjs "$out/dist" "$port" "$out/cloud" "$((port + 1))" >"$out/server.log" 2>&1 & server=$!
wait_for() {
  for _ in $(seq 100); do curl -sf "http://localhost:$1/" >/dev/null && return; sleep 0.1; done
  echo "The test server did not start:"; tail -5 "$out/server.log"; exit 1
}
browser() { part "$1" env E2E_PART="$1" pnpm exec playwright test --workers=2 --project="$2" ${3:+--shard="$3"}; }

build dist
wait_for "$port"
export E2E_URL="http://localhost:$port"
browser iphone-1 iphone 1/2
browser iphone-2 iphone 2/2
browser klein klein
browser chrome chrome
browser ipad ipad

export VITE_SUPABASE_URL=https://example.supabase.co VITE_SUPABASE_KEY=test
build cloud
wait_for "$((port + 1))"
export E2E_URL="http://localhost:$((port + 1))"
browser cloud cloud

failed=0
for i in "${!pids[@]}"; do
  if wait "${pids[$i]}"; then echo "ok      ${names[$i]}  $(grep -oE '[0-9]+ passed[^)]*\)?' "$out/${names[$i]}.log" | tail -1)"
  else failed=1; echo "FAILED  ${names[$i]}"; grep -vE '^\s*$|trace|attachment|Usage' "$out/${names[$i]}.log" | tail -45; fi
done
exit $failed
