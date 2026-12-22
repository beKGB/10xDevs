---
change_id: unconfirmed-stays-private
title: Niepotwierdzone zgłoszenie nie dociera do księdza
status: archived
created: 2026-12-22
updated: 2026-12-22
archived_at: 2026-12-22T10:38:34Z
---

## Notes

Wycinek F-02 z context/foundation/roadmap.md. Treść zgłoszenia dociera do panelu księdza zanim parafianin potwierdzi je kodem z e-maila, co przewraca sens kroku potwierdzania: każdy może wpisać cudzy adres i cudze nazwisko, a sprawa ląduje u księdza podpisana tą osobą.

Wykryte przez badanie context/changes/testing-critical-path-coverage/research.md (2026-12-21), nie przez użytkownika. Dwa osobne defekty:
1. src/pages/dashboard.astro:49-52 — domyślny widok panelu nie filtruje po statusie, więc wiersze pending_confirmation renderują się z pełną treścią, nazwiskiem i e-mailem.
2. src/pages/api/submissions/handle.ts:88-91 — update keyed wyłącznie na id, bez warunku na stan wyjściowy. Sprawę nigdy niepotwierdzoną da się zamknąć jako obsłużoną.

PRD: FR-004, §US-01 Acceptance Criteria („zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu weryfikacyjnego"), §Guardrails (treść nie jest widoczna dla nikogo poza księdzem).

Jest już warstwa e2e (8 testów, tests/e2e/) i cookbook w context/foundation/test-plan.md §6 — ta zmiana powinna dołożyć test chroniący poprawkę.
