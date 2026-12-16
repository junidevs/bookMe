# 0020. AWS pricing from the Price List API, Terraform described, not written

**Status:** accepted, 2026-12

**Context:** AWS Pricing Calculator is a browser application, and saving an estimate creates a public link. Terraform is not on the list of tools that may be downloaded.

**Decision:** the prices in `docs/aws.md` come from the Price List API, with a link and a date. The infrastructure in `infra/aws` is described, but not written.

**Why:** nothing is published, and every number has a source. There is no code that could not even be checked with `terraform validate`.

**Consequences:** before stage 1 on AWS, the Terraform has to be written and the items copied into the calculator.
