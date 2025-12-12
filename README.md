# Code Preview (Obsidian plugin)

Preview any code file by providing a path plus optional start/end lines. Supports absolute paths or paths relative to the vault root and includes optional line numbers and basic syntax highlighting (Ruby, Vue, or by file extension).

## Commands
- **Preview code by path**: Opens a prompt to enter path and line range, then shows the snippet in a modal.

## Settings
- Default file path
- Default start and end lines (end `0` = until EOF)
- Toggle line numbers by default

## Development
```
npm install
npm run build
```
Output goes to `dist/`. Use the provided `scripts/install-code-preview.sh` (at vault root) to build and copy the plugin into `.obsidian/plugins/code-preview`.
