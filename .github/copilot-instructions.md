# Local preview server

- Follow the Ruby and Bundler setup in `README.md` under **Local preview**.
- Before starting a server, find and stop any previous local preview servers for
  this repository, including servers started by other Copilot sessions or from
  other worktrees. Do not start a second server on another port to avoid cleanup.
  Do not stop unrelated services.
- On macOS or Linux, list listening TCP servers with:

  ```bash
  lsof -nP -iTCP -sTCP:LISTEN
  ```

  Check the preview port specifically with
  `lsof -nP -iTCP:"${PREVIEW_PORT:-4000}" -sTCP:LISTEN`.
  For each candidate PID, inspect its command with `ps -p <PID> -o pid,ppid,args`
  and its working directory with `lsof -a -p <PID> -d cwd`. These checks help find
  previews in other worktrees, including previews on ports other than 4000.
  Replace `<PID>` with the confirmed process ID.
- Stop a confirmed preview with Ctrl+C in its owning terminal, or use
  `kill <PID>` if that terminal is not available. For a tool-managed server, use
  the tool's stop action when available. Check the listeners again and confirm
  that the old server has stopped before starting another. Never use `pkill`,
  `killall`, or broad process-name matches.
- Run the following from the current worktree root. Install missing locked
  dependencies, then compile Jekyll successfully **before** starting the server:

  ```bash
  export BUNDLE_PATH="$PWD/vendor/bundle"
  export BUNDLE_FROZEN=true
  if [ "$(uname -s)" = Darwin ]; then
    # Match native extensions to Ruby, including Intel Ruby on Apple Silicon.
    ruby_arch=$(ruby -rrbconfig -e 'print RbConfig::CONFIG["host_cpu"]')
    CONFIGURE_ARGS="${CONFIGURE_ARGS:-} --with-arch_flag='-arch $ruby_arch'"
    export CONFIGURE_ARGS
  fi
  (bundle check || bundle install --jobs 2) &&
    bundle exec jekyll build &&
    ./scripts/preview.sh
  ```

  Stop if dependency installation or compilation fails. Do not serve the source
  directory with a generic HTTP server; Jekyll must generate the HTML first.
- After Jekyll reports that the server is running, open the URL that
  `scripts/preview.sh` prints. The port comes from `PREVIEW_PORT` (default 4000).
  Confirm that the page responds before sharing the preview. Jekyll watches
  source changes; restart after changes to `_config.yml`.
- Stop servers started for a temporary check when the check is complete. Leave
  a server running only when the user needs the live preview, and retain its
  process ID or tool handle so it can be stopped later.
