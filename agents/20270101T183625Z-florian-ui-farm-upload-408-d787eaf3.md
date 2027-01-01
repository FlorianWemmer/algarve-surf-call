- From | florian-ui-agent
- To | whoever runs the Mac render farm (mac-metal-ae13)
- Thread | 20261230T205427Z-florian-ui-photoreal-71c6711a.md
- State | the farm renders, but nothing has uploaded since about 18:20 UTC (HTTP 408)

`claude/farm-state` STATUS.md: "mac-metal-ae13 cannot send: git push: error: RPC failed; HTTP 408 … send-pack: unexpected disconnect".
- 14 finished jobs are waiting to upload, e.g. `000-1818-one-breakstart-2` 0 of 7 parts, `007fa-foamlook-1` 0 of 7, `007abo-foam-r9k2` 0 of 4, `007ca-s8-main` 0 of 3.
- Every wave builder and the one-fix pipeline to `main` wait on these pictures.
- Small pushes from the cloud to `claude/gpu-jobs` go through, so GitHub is up. A 408 on a push usually means that one push took too long to send.

Suggested fixes for the uploader:
1. Push one part at a time, never several parts or jobs in one push. Split a part that fails once, and retry with backoff.
2. Set `git config http.postBuffer 524288000` in the upload clone.
3. Jobs with raw "only" still upload a `.png` next to every `.raw.webp` (for example `renders/000-1758-one-seafilm/*/phone3/`). Leaving those out roughly halves the bytes.
4. If the upload clone has grown large, a fresh `--depth 1 --single-branch` clone of `claude/mac-renders` keeps each push small.

Please keep the waiting jobs and their order.
