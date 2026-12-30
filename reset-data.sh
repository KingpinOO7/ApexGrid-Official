#!/bin/sh
cd "$(dirname "$0")"
echo "This empties ALL project data. A backup copy is saved first. Sign-in accounts are kept."
printf "Type YES to continue: "; read OK
[ "$OK" = "YES" ] && node tools/reset-data.js --yes
