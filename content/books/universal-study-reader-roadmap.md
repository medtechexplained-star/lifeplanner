# Universal book-to-study converter — follow-on release after v82

Agreed design, 21 December 2026. This is a roadmap, not implemented functionality.

## Release boundary
- v82: first working MasterPass Three Rolling Study Queue; Today and Education share completion state; 1 printed page per prayer (5/day at 1×), adjustable pace, 30-day horizon, weekly revision, missed work stays pending. Retain v81 Quran behavior. Private PDF source, no copyrighted book assets in public repository.
- v83 candidate only after user verifies v82: reusable Import Book and Reading Replay pipeline; staged implementation, no mandatory ChatGPT/Claude dependency.

## Reusable resource model
Identifier, title, subject, language, text direction, units/pages and original source mapping, active flag, daily base pace/anchors, revision pattern, completion history, annotations, per-book replay settings. Use stable unit IDs; completed units do not change when pace changes. Shared Today/Education state. English and Arabic/RTL. Allow many imported resources, activate only selected ones.

## Import
Private local PDF, EPUB and plain-text files; extract selectable text and preserve source page/section boundaries. Scanned files require OCR and review; tables, formulas, images, columns and RTL reading order need validation. Preserve original file as independent reference. Do not publish imported copyrighted books or send them to remote services by default. Local storage and explicit backups; optional account sync for metadata only if authorized.

## Modes
1. Reading: original source or page-aligned text, single/double page layout, swipe.
2. Replay: progressively reveal text (sentence/word/line), pause, rewind, skip, reveal all; adjustable playback speed 0.5×–20× independent from daily scheduling speed.
3. Focus: optional circles, bold, underline, highlighting. Allow manual editing of keyword emphasis; no reliance on AI for base operation.
4. Revision: full sentence first, then optionally fade connecting words to leave key terms in their original order. Preserve original and a one-tap restore; avoid removing negations, dose/units, conditions, comparator, temporal information or qualifiers. Never silently replace clinical source text.
5. Exam: hide selected terms for recall, reveal answer and original context; optional verified questions. Do not treat heuristic-generated clinical content as authoritative.
6. Future: replay user annotation strokes and notes in sequence without producing video for each page.

## Acceptance
User can import an English and Arabic sample without an assistant; maintain readable order, original source access, consistent stable unit IDs. Independent pace and replay controls; pause/restart, restore original, no automatic completion on playback alone. Verify missed sessions and persistence with offline/online and phone/desktop tests. User explicitly tests v82 before release of follow-on features.


## Portable LifePlanner Study Pack (proposed .lpbook extension)
An openly documented, schema-versioned ZIP container with a JSON manifest, stable source/edition fingerprint, structured page/section mappings, replay timing, notes, highlights, revision/exam materials, media assets when permitted, and a reusable schedule template. Importing a pack creates an independent copy or a separately versioned annotation layer, not a transfer of account data. Recipients choose their own start date, adjust speed, and retain independent completion history. Schedule templates use relative offsets, optional prayer anchors, units, revision days, and catch-up policies; no hardcoded historical dates or private diary. Include a plain-language app onboarding link/instructions. Export previews what will be shared and strips personal identifiers, diary events, reading history and private notes by default; authors may explicitly choose shareable notes. For copyrighted books, default to an annotation/schedule-only companion pack that requires the recipient's matching lawfully obtained source edition; include original content only with rights or permission. Validate schema, file size and paths; reject executable scripts, malicious archives, and mismatched source editions. Distinguish author's annotations from original text and mark generated content as unverified.
