---
change_id: testing-critical-path-coverage
title: Pokrycie ścieżki krytycznej parafianina testami e2e i integracyjnymi
status: archived
created: 2026-12-21
updated: 2026-12-22
archived_at: 2026-12-22T10:37:56Z
---

## Notes

Open a change folder for rollout Phase 1 of context/foundation/test-plan.md: "Critical-path coverage".
Risks covered: #1 (legalna ścieżka wysyłki umiera po zmianie reguł dostępu w bazie), #2 (zgłoszenie trafia do systemu bez poprawnego kodu albo kod działa po wygaśnięciu).
Test types planned: e2e + integration.
Risk response intent:
- #1: udowodnić, że pełna ścieżka wysyłki kończy się sukcesem dla obu ról — anonimowej i zalogowanej.
- #2: udowodnić, że zgłoszenie z błędnym lub wygasłym kodem nie zmienia statusu i nie pojawia się w panelu.
