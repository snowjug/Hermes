#!/usr/bin/env bash
# Type-check one episode with the kit aliases: tc.sh <episode-folder> [max-lines]
# Writes a throwaway tsconfig next to the app's own (TypeScript 7: no baseUrl), runs the native tsc at nice 10, removes the config.
set -u
EP="${1:?usage: tc.sh <episode-folder>}"
APP=/home/tgdev/hermes-run/Hermes/Motion_as_kit/app
CFG="$APP/tsconfig.tc-$EP-$$.json"
cat > "$CFG" <<EOT
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "paths": {
      "@ep/*": ["../episodes/$EP/*"],
      "@kit/*": ["./src/scenes/*"],
      "@engine/*": ["./src/engine/*"],
      "@root/*": ["../*"]
    }
  },
  "include": ["src", "../episodes/$EP/**/*.ts"]
}
EOT
cd "$APP" || exit 1
nice -n 10 node_modules/.bin/tsc -p "$CFG" --noEmit 2>&1 | grep -E "episodes/$EP|src/scenes/_|tsconfig" | head -${2:-60}
echo "[tsc done]"
rm -f "$CFG"
