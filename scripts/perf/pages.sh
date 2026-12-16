#!/bin/bash
# Times each screen against scripts/perf/mock-supabase.mjs (run that first, from this folder, with DELAY=<ms per call>).
# Build the app with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test first.
# usage: run.sh <app dir> <port> <label>
dir=$1; port=$2; label=$3
(cd $dir && NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test PORT=$port npx next start -p $port >/tmp/$label.server.log 2>&1 &)
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:$port/login && break; sleep 0.5; done
C=$(cat $(dirname "$0")/cookie.txt)
for path in / /gigs /mvscl /parents /me/rocky /training /gym /calendar /jarvis /train/leo; do
  curl -s -o /dev/null -H "Cookie: $C" http://127.0.0.1:$port$path   # warm (JIT, JWKS)
  curl -s http://127.0.0.1:54321/__count >/dev/null
  tot=0; for r in 1 2 3; do t=$(curl -s -o /dev/null -w "%{time_total}" -H "Cookie: $C" http://127.0.0.1:$port$path); tot=$(echo "$tot + $t" | bc); done
  calls=$(curl -s http://127.0.0.1:54321/__count | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s);console.log((a.length/3).toFixed(0))})')
  code=$(curl -s -o /dev/null -w "%{http_code}" -H "Cookie: $C" http://127.0.0.1:$port$path)
  printf "%-12s %-10s %4s ms  %3s calls  http %s\n" "$label" "$path" "$(echo "$tot*1000/3" | bc)" "$calls" "$code"
  curl -s http://127.0.0.1:54321/__count >/dev/null
done
pkill -f "next start -p $port"
