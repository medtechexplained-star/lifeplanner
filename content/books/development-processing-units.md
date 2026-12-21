# Shared development processing units (DPU) — Claude + ChatGPT

Agreed 21 Dec 2026. A DPU is one concrete, independently verifiable action or acceptance check; don't count arbitrary API calls, tokens or internal reasoning. Split larger work into a short sequence of DPUs. At brainstorming, estimate number of DPUs, mark dependencies, and provide an initial time range only if comparable measured work supports it. Record elapsed hands-on time and waiting separately; recalibrate after milestones. Report done/total, current unit, blocker, next unit, and evidence (test, file, commit or deployment). If scope changes, version the baseline and explain the delta; never inflate progress by counting merely planned work. Device checks and live deployment are distinct from merging.

## v82 Rolling Study Queue — initial baseline (24 units)
This is a provisional count of observable work, not a runtime guarantee. Status as of 21 Dec 2026, resumed checkpoint: 15/24 completed; remaining 9. v81 live confirmed by user. 
- [x] 01 Confirm existing v81 source and compare both v82 branches.
- [x] 02 Preserve separate branches and v81 recovery path.
- [x] 03 Capture shared queue/reader requirements and follow-on roadmap.
- [x] 04 Align both pilot configurations: 60 printed pages, 5/day default, prayer anchors, two review days. (MoPlanner was still 4/day; corrected.)
- [x] 05 Implement reusable pure queue calculation with stable page identity.
- [x] 06 Pass initial six rolling queue checks (missed, speed, daily quota, completion, revision, 2×).
- [x] 07 Implement shared prefs and page completion storage with existing saveSettings.
- [x] 08 Add fast 0.5×/1×/1.5×/2× controls and active toggle.
- [x] 09 Add Today next unread assignment and progress summary.
- [x] 10 Add Education/Books entry point and 30-day queue.
- [x] 11 Implement complete-page and reversible undo actions.
- [x] 12 Connect private PDF source selection or truthful source-file fallback; no PDF in public repo.
- [x] 13 Implement printed-page mapping and clear missing-source handling.
- [ ] 14 Add responsive UI and navigation; keep Quran unchanged.
- [ ] 15 Verify persistent progress on refresh and across Today/Education.
- [x] 16 Verify catch-up, review days, empty and completed queue behavior.
- [x] 17 Verify settings patch does not overwrite unrelated settings.
- [ ] 18 Update app version metadata and service worker cache manifest.
- [ ] 19 Compare changes in both repositories for parity, preserving repo-specific code.
- [ ] 20 Perform syntax and automated integration checks.
- [ ] 21 Open and inspect release pull requests and verify no concurrent conflicts.
- [ ] 22 Merge both verified release branches.
- [ ] 23 Verify deployment serves v82 and that update path works where observable.
- [ ] 24 User confirms phone/desktop behavior and MasterPass source access; handover notes.


## Model-adjusted processing points (MPP) — timing estimate
User wants a single model-adjusted workload number comparable across projects, not merely the number of checklist items. Use two measures: DPUs (verifiable milestones, model-independent) and MPP (estimated processing effort for chosen model/workflow). Tentative normalization, adopted for illustration only: 100 MPP ≈ 5 minutes of active work (1 point ≈ 3 seconds). This is a convention, not a measured capability of any model. Estimate each DPU's active effort as a range using prior comparable tasks and chosen model; sum ranges and convert minutes to points at 20 MPP/minute. If a heavier model adds expected processing time, increase the MPP estimate, not the DPU count; if it completes faster, reduce MPP. Model multipliers are not fixed until empirically calibrated. Track deployment/network/approval waits separately, report elapsed wall time and active processing when observable, and do not promise exact finishing times. Example hypothetical: 200 MPP ≈ 10 active minutes; 300 ≈ 15 active minutes, excluding external waits; recalibrate from measured releases. Never imply access to proprietary internal inference steps, hidden reasoning, token usage or future capacity. At start and milestones present DPU completed/total, model-adjusted estimated total/remaining MPP range, elapsed time if measured, and any blocker or uncertainty. Do not retroactively invent measured v82 throughput.

## Resume checkpoint — 21 Dec 2026
Both v82 branches have identical updated app.js and study-queue.js blobs (edaa0cd756cac16ee43872abc3772cd0d0e16062 and cbbbc98c8f58ee1f39eb95a51873b240e85c6f16). Existing Today/Education controls and saveSettings wiring confirmed by code inspection; no live settings touched. Improved scheduled prayer/target display, printed-page fallback, pre-start quota, empty-plan guard and completed queue handling. Node syntax check and 16 assertions passed. DPU 07–12 are implementation milestones only; persistence/device verification remains separate. Next: page-offset/source handling, layout, refresh/persistence, settings patch fixture, cache/version alignment, parity and release checks. Private branch has earlier duplicate root files alongside web files; inspect before PR, do not delete unrelated existing files. Not merged or released. No reliable measured MPP throughput yet.

## Next checkpoint — page mapping and settings isolation
Manual edition-specific viewer index for printed page 1 implemented, optional, validated, stored as numeric preference only. No PDF selection, transfer, storage or upload; external PDF fallback remains. Both views display mapped next unread page when available. Nonconsecutive page numbering requires manual verification. Identical branch blobs: app f5c9bac290bf27035071d45a39844ff9d0fe7829; queue 2768e5760180c683e6042317cf62eb47447e8ba8. Local Node passed 16 queue, 11 mapping, 7 actual extracted store applyPatch/saveSettings fixture assertions (34 total), and app syntax. Settings tests confirm unrelated settings and independently added entries survive, including undo null tombstone; concurrency within same book preference object remains untested. No live settings or PDF inspected. Responsive/device layout and actual refresh/sync remain unverified. Next DPU 14, 15, 18–24; no main merge yet.
