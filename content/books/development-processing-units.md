# Shared development processing units (DPU) — Claude + ChatGPT

Agreed 21 Dec 2026. A DPU is one concrete, independently verifiable action or acceptance check; don't count arbitrary API calls, tokens or internal reasoning. Split larger work into a short sequence of DPUs. At brainstorming, estimate number of DPUs, mark dependencies, and provide an initial time range only if comparable measured work supports it. Record elapsed hands-on time and waiting separately; recalibrate after milestones. Report done/total, current unit, blocker, next unit, and evidence (test, file, commit or deployment). If scope changes, version the baseline and explain the delta; never inflate progress by counting merely planned work. Device checks and live deployment are distinct from merging.

## v82 Rolling Study Queue — initial baseline (24 units)
This is a provisional count of observable work, not a runtime guarantee. Status as of 21 Dec 2026: 6/24 completed; remaining 18. v81 live confirmed by user. 
- [x] 01 Confirm existing v81 source and compare both v82 branches.
- [x] 02 Preserve separate branches and v81 recovery path.
- [x] 03 Capture shared queue/reader requirements and follow-on roadmap.
- [x] 04 Align both pilot configurations: 60 printed pages, 5/day default, prayer anchors, two review days. (MoPlanner was still 4/day; corrected.)
- [x] 05 Implement reusable pure queue calculation with stable page identity.
- [x] 06 Pass initial six rolling queue checks (missed, speed, daily quota, completion, revision, 2×).
- [ ] 07 Implement shared prefs and page completion storage with existing saveSettings.
- [ ] 08 Add fast 0.5×/1×/1.5×/2× controls and active toggle.
- [ ] 09 Add Today next unread assignment and progress summary.
- [ ] 10 Add Education/Books entry point and 30-day queue.
- [ ] 11 Implement complete-page and reversible undo actions.
- [ ] 12 Connect private PDF source selection or truthful source-file fallback; no PDF in public repo.
- [ ] 13 Implement printed-page mapping and clear missing-source handling.
- [ ] 14 Add responsive UI and navigation; keep Quran unchanged.
- [ ] 15 Verify persistent progress on refresh and across Today/Education.
- [ ] 16 Verify catch-up, review days, empty and completed queue behavior.
- [ ] 17 Verify settings patch does not overwrite unrelated settings.
- [ ] 18 Update app version metadata and service worker cache manifest.
- [ ] 19 Compare changes in both repositories for parity, preserving repo-specific code.
- [ ] 20 Perform syntax and automated integration checks.
- [ ] 21 Open and inspect release pull requests and verify no concurrent conflicts.
- [ ] 22 Merge both verified release branches.
- [ ] 23 Verify deployment serves v82 and that update path works where observable.
- [ ] 24 User confirms phone/desktop behavior and MasterPass source access; handover notes.
