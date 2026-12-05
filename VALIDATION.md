# Validation status

**This software has not been clinically validated.** Read this before citing results from it.

| Area | What has been done | What has not |
|---|---|---|
| Code correctness | 93 automated self-tests (`node tests/run-tests.js`); seeded fuzz, adversarial-ZIP and middleware tests (`tests/*.js`); Playwright page and feature tests (`tests/browser/`), all on mocked inputs | Independent code review; testing on every browser |
| Rules and patterns | 10 synthetic textbook-style cases (VAL-01..12) check that the code applies the stated rules | Comparison against real, de-identified patient results; sign-off by a clinical pathologist |
| Reference ranges | Internal ranges are labelled "illustrative, not validated"; per-set metadata and citations are supported | Verification against a laboratory's own population and analyser |
| Import | Parsers tested on small synthetic fixtures | Testing on real analyser/LIS output at scale |
| AI explanations | Mocked-endpoint tests; automatic answer checker (missing sections, numbers not in the supplied data) | Accuracy of any model's explanations; live-provider soak testing |
| Image models | None shipped. `ml-training/` scripts are syntax-checked only | Any training or evaluation on real images |
| Security | Roles are interface-level only; the optional middleware has a shared token but no user accounts | Per-user authentication, server-enforced authorisation and server-side audit |

Intended use: teaching, method exploration and research prototyping with synthetic or properly de-identified, openly licensed data.
Not intended for: patient care, triage or any decision about a person's health.

To validate for your own use, follow the Rule-review card (Administration, Rules) and the 200-case comparison described in the project guide.
