# Risk and safety file (starter hazard log)

Research and teaching use only. This is a starting log, not a completed clinical safety case.

| # | Hazard | Cause | Possible effect | Control in the repo | Residual risk / action |
|---|---|---|---|---|---|
| 1 | Wrong unit | Value entered in g/L not g/dL | Wrong flag | Plausible-range checks; unit recognition refuses incompatible conversions | Medium. Add more unit tests with a lab |
| 2 | Wrong reference interval | Illustrative defaults used | Wrong flag | Labelled "illustrative, not validated"; profile manager; provenance shown | High if misused. Lab must verify its own |
| 3 | AI states something false | Language-model error | Misleading text | Separate engine; citation checker; "not run" shown; disagreement shown | Medium. Checker does not prove a claim |
| 4 | Automation bias | User follows AI/model | Missed error | Models give candidate labels; human review step; reader-study tool measures it | Medium. Needs a reader study |
| 5 | Model on unfamiliar images | Different stain, scanner, modality | Confident wrong label | Uncertainty tiers; "unclassified" outcome; RedTell failure documented | High. Input checks are unvalidated heuristics |
| 6 | False reassurance from abstention failure | Wrong cell passes the threshold | Error accepted | Errors-that-still-pass reported per model | Medium. Always a human check |
| 7 | Patient data in the browser | Local storage is not secure | Privacy breach | Warnings; no upload by default; offline mode | High if real data used. Use synthetic or de-identified data |
| 8 | Imported rules/profiles | Malicious or wrong bundle | Wrong behaviour | Imported rules never auto-activate; preview and restore point | Low-medium |
| 9 | Malicious ZIP | Zip bomb, path tricks | Crash | Size and path checks, tests | Low |
| 10 | Shared token in middleware | One secret for all | No individual accountability | Account mode with per-person logins and hash-chained audit | Medium. No MFA, TLS not provided |
| 11 | Sickle/target/spherocyte absent from models | No cleared training data | Missed class | Stated in cards and README | High for those classes |

## Regulatory note
Software intended to influence diagnosis, triage or treatment may be regulated as a medical device in the UK (MHRA guidance on software and AI as a medical device). Do not broaden the intended-use statement until the regulatory status has been properly assessed. This is not legal advice.
