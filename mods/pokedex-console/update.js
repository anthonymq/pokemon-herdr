// The Pokedex updating itself from its GitHub releases, behind the footer's update pill (main.js).
// VERSION is the release these mods come from: bump it in each release commit.
import { exec, appHome } from "herdr";
import { SERVER_DIRS } from "./server.js";

export const VERSION = "v0.10.0";
const REPO = "anthonymq/pokemon-herdr";

const parts = (tag) => String(tag).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
export function newer(tag, than = VERSION) {
  const a = parts(tag), b = parts(than);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}

// The latest release when it is newer than VERSION, else null. Throws when GitHub can't be reached.
export async function availableUpdate() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "pokemon-herdr" },
  });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const release = await r.json();
  return newer(release.tag_name) ? { tag: release.tag_name, name: release.name || release.tag_name } : null;
}

const SYNC = `sync() {
  if command -v rsync >/dev/null; then rsync -a --delete --exclude '*.local.json' --exclude '*.d.ts' --exclude jsconfig.json "$1/" "$2/"
  else mkdir -p "$2" && cp -R "$1/." "$2/"; fi
}`;

// Everything but pokedex-console, in an order that keeps the save safe: the release is downloaded
// first, the server is pulled (and its save copied aside) only from a clean checkout, and the mods
// are copied after the server restarts, so the reloaded mirror finds the new server.
const APPLY = `set -eu
tag="$1"; app="$2"; work="$3"
curl -fsSL "https://codeload.github.com/${REPO}/tar.gz/refs/tags/$tag" | tar xz -C "$work" --strip-components 1
test -f "$work/mods/pokedex-agents/server.js" || { echo "the $tag download has no Pokedex mods" >&2; exit 1; }
state="\${POKEDEX_STATE:-\${XDG_STATE_HOME:-$HOME/.local/state}/pokedex-agents-server}"
server=""
for d in ${SERVER_DIRS}; do
  if [ -n "$d" ] && [ -f "$d/bin/pokedex-agents-server.js" ]; then server="$d"; break; fi
done
if [ -n "$server" ] && [ -d "$server/.git" ]; then
  [ -z "$(git -C "$server" status --porcelain --untracked-files=no)" ] || { echo "pokedex-agents-server has local changes ($server): commit or stash them first" >&2; exit 1; }
  before=$(git -C "$server" rev-parse HEAD)
  git -C "$server" pull --ff-only -q
  if [ "$(git -C "$server" rev-parse HEAD)" != "$before" ]; then
    if [ -f "$state/shared.json" ]; then cp -p "$state/shared.json" "$state/shared.json.bak-update-$(date +%Y%m%d-%H%M%S)"; fi
    pid=$(sed -n 's/.*"pid": *\\([0-9][0-9]*\\).*/\\1/p' "$state/server.json" 2>/dev/null || true)
    # Only the server itself: server.json outlives it, and its pid can be another process by now.
    case "$([ -z "$pid" ] || ps -ww -o command= -p "$pid" 2>/dev/null || true)" in *pokedex-agents-server*) kill "$pid" 2>/dev/null || true ;; esac
    echo server
  fi
fi
${SYNC}
for m in "$work"/mods/pokedex-*; do
  name=$(basename "$m")
  if [ "$name" != pokedex-console ]; then sync "$m" "$app/mods/$name"; fi
done
cp "$work/layouts/pokedex.json" "$app/layouts/pokedex.json"
if [ -d "$work/personal-icons" ]; then mkdir -p "$app/personal-icons" && cp -R "$work/personal-icons/." "$app/personal-icons/"; fi
rex="$HOME/.config/rex/pokedex"
if [ -d "$rex/.git" ] && [ -z "$(git -C "$rex" status --porcelain --untracked-files=no)" ]; then
  before=$(git -C "$rex" rev-parse HEAD)
  if git -C "$rex" pull --ff-only -q && [ "$(git -C "$rex" rev-parse HEAD)" != "$before" ]; then echo rex; fi
fi`;

// Pokedex-console last: copying it reloads this very mod.
const FINISH = `set -eu
${SYNC}
sync "$2/mods/pokedex-console" "$1/mods/pokedex-console"
rm -rf "$2"`;

async function sh(script, args, timeout) {
  const r = await exec("sh", ["-c", script, "sh", ...args], { timeout });
  if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || `exit ${r.code}`);
  return r.stdout.trim().split("\n").filter(Boolean);
}

// Installs `tag` except pokedex-console. Returns what else moved ("server", "rex") and a finish()
// that installs pokedex-console.
export async function applyUpdate(tag) {
  const work = (await sh('mktemp -d "${TMPDIR:-/tmp}/pokedex-update.XXXXXX"', [], 5000))[0];
  try {
    const moved = await sh(APPLY, [tag, appHome(), work], 180000);
    return { moved, finish: () => sh(FINISH, [appHome(), work], 30000) };
  } catch (error) {
    await exec("rm", ["-rf", work]);
    throw error;
  }
}
