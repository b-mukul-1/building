# Source Ledger Notes

Canonical primary-source URLs and acquisition requirements are maintained in:
- [docs/ASSETS.md](../../docs/ASSETS.md)
- [RESEARCH.md](../../RESEARCH.md)
- [website/data/project.json](../../website/data/project.json)

All automated data checks in `website/test/project.test.ts` validate that:
1. Tower unit totals equal `556` (`308` Phase I + `248` Phase II).
2. Phase I typical slots resolve strictly to layouts defined in `layouts`.
3. Phase II towers (`D`, `E`) remain `null` until verified drawings are ingested.
