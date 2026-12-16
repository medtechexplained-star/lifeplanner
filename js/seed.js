// Neutral sample data: used only to set up a brand-new empty account and for demo mode. No personal data here.
export const SEED={
 "fixed": [
  {
   "days": [
    1,
    2,
    3,
    4
   ],
   "start": "20:00",
   "end": "20:30",
   "title": "Prepare for tomorrow's work"
  },
  {
   "days": [
    1,
    4
   ],
   "start": "19:30",
   "end": "20:00",
   "title": "Workout (30 min)"
  },
  {
   "days": [
    0
   ],
   "start": "20:30",
   "end": "21:00",
   "title": "Weekly review and plan next week"
  }
 ],
 "settings": {
  "cap": 8,
  "capWork": 3,
  "lat": 51.5074,
  "lng": -0.1278,
  "prayerBuf": 15,
  "sleep": "23:00",
  "travel": 20,
  "wake": "06:30",
  "week": {
   "0": {
    "on": false,
    "start": "09:00",
    "end": "17:00",
    "label": "Off"
   },
   "1": {
    "on": true,
    "start": "09:00",
    "end": "17:00",
    "label": "Work"
   },
   "2": {
    "on": true,
    "start": "09:00",
    "end": "17:00",
    "label": "Work"
   },
   "3": {
    "on": true,
    "start": "09:00",
    "end": "17:00",
    "label": "Work"
   },
   "4": {
    "on": true,
    "start": "09:00",
    "end": "17:00",
    "label": "Work"
   },
   "5": {
    "on": true,
    "start": "09:00",
    "end": "17:00",
    "label": "Work"
   },
   "6": {
    "on": false,
    "start": "09:00",
    "end": "17:00",
    "label": "Off"
   }
  }
 },
 "targets": [
  {
   "daily": true,
   "dom": "quran",
   "id": "qr",
   "pref": "am",
   "pri": 1,
   "quota": 140,
   "session": 20,
   "title": "Quran (learn verses)"
  },
  {
   "dom": "health",
   "id": "ex",
   "pref": "am",
   "pri": 2,
   "quota": 150,
   "session": 30,
   "title": "Exercise"
  },
  {
   "dom": "people",
   "id": "fam",
   "pref": "pm",
   "pri": 2,
   "quota": 120,
   "session": 30,
   "title": "Call family"
  },
  {
   "deck": "anaes",
   "dom": "clinical",
   "id": "an",
   "pref": "any",
   "pri": 2,
   "quota": 180,
   "session": 30,
   "title": "Anaesthesia revision"
  },
  {
   "deck": "icu",
   "dom": "clinical",
   "id": "icu",
   "pref": "pm",
   "pri": 3,
   "quota": 90,
   "session": 30,
   "title": "ICU revision"
  },
  {
   "dom": "portfolio",
   "id": "pp",
   "pref": "any",
   "pri": 2,
   "quota": 120,
   "session": 60,
   "title": "Portfolio evidence"
  },
  {
   "dom": "portfolio",
   "id": "llp",
   "pref": "any",
   "pri": 3,
   "quota": 60,
   "session": 30,
   "title": "Logbook gaps"
  },
  {
   "dom": "money",
   "id": "fin",
   "pref": "pm",
   "pri": 4,
   "quota": 30,
   "session": 30,
   "title": "Finance review"
  },
  {
   "dom": "reading",
   "id": "rd",
   "pref": "pm",
   "pri": 4,
   "quota": 60,
   "session": 20,
   "title": "Reading"
  }
 ],
 "budgets": [
  [
   "Mortgage or rent",
   0
  ],
  [
   "Groceries",
   0
  ],
  [
   "Utilities",
   0
  ],
  [
   "Transport",
   0
  ],
  [
   "Children",
   0
  ],
  [
   "Sadaqah and charity",
   0
  ],
  [
   "Savings",
   0
  ],
  [
   "Other",
   0
  ]
 ],
 "quranPages": {}
};
