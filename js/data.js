/* Kok-Sai River Watch prototype. ALL DATA IS SIMULATED.
   Station and village names are fictional. Thresholds are illustrative demo values. */

window.SEED = {
  stations: [
    { id: "KOK-S01", lat: 19.985, lng: 99.385, river: "Kok", name: "Upper Kok, border reach", x: 90, y: 300, lastSampled: "2026-12-01",
      note: "Proxy sensors normal since 1 Dec.", risk: "normal", label: "PROXY SENSOR",
      reading: "Turbidity 38 NTU", sensor: true },
    { id: "KOK-S02", lat: 19.955, lng: 99.56, river: "Kok", name: "Ban Mae Lao Nuea", x: 230, y: 330, lastSampled: "2026-11-28",
      note: "Last sample rejected, re-sample due 10 Dec.", risk: "watch", label: "ESTIMATED RISK",
      reading: "Estimated, re-sample due" },
    { id: "KOK-S03", lat: 19.935, lng: 99.72, river: "Kok", name: "Ban Pha Kham", x: 370, y: 380, lastSampled: "2026-11-21",
      note: "Routine sample due 5 Dec.", risk: "normal", label: "LAB-CONFIRMED",
      reading: "Arsenic 0.006 mg/L" },
    { id: "KOK-S04", lat: 19.925, lng: 99.86, river: "Kok", name: "Ban Don Charoen", x: 520, y: 420, lastSampled: "2026-12-04",
      note: "Resident report of dead fish, not yet checked.", risk: "watch", label: "ESTIMATED RISK",
      reading: "Downstream of KOK-S03" },
    { id: "KOK-S05", lat: 20.12, lng: 100.06, river: "Kok", name: "Lower Kok, city reach", x: 690, y: 400, lastSampled: "2026-12-04",
      note: "Screening slightly raised, lab test running.", risk: "watch", label: "SCREENING",
      reading: "Arsenic 0.008 mg/L (test kit)" },
    { id: "SAI-S01", lat: 20.44, lng: 99.865, river: "Sai", name: "Upper Sai, border reach", x: 520, y: 95, lastSampled: "2026-12-06",
      note: "Turbidity spike on 6 Dec triggered extra sampling.", risk: "watch", label: "PROXY SENSOR",
      reading: "Turbidity 410 NTU (spike)", sensor: true },
    { id: "SAI-S02", lat: 20.458, lng: 99.935, river: "Sai", name: "Ban Sop Huai", x: 660, y: 120, lastSampled: "2026-12-03",
      note: "Sediment sample received at laboratory.", risk: "watch", label: "ESTIMATED RISK",
      reading: "Estimated from sensor spike" },
    { id: "SAI-S04", lat: 20.36, lng: 100.075, river: "Sai", name: "Sai, Mekong confluence", x: 820, y: 170, lastSampled: "2026-11-28",
      note: "Below threshold for all parameters.", risk: "normal", label: "LAB-CONFIRMED",
      reading: "Arsenic 0.004 mg/L" }
  ],

  villages: [
    { name: "Ban Pha Kham", x: 395, y: 440, lat: 19.905, lng: 99.735 },
    { name: "Ban Don Charoen", x: 545, y: 470, lat: 19.900, lng: 99.875 },
    { name: "Ban Mae Lao Nuea", x: 210, y: 385, lat: 19.925, lng: 99.555 },
    { name: "Ban Sop Huai", x: 690, y: 70, lat: 20.480, lng: 99.945 }
  ],

  intakes: [
    { id: "KI-2", name: "Irrigation intake KI-2", x: 430, y: 395, lat: 19.945, lng: 99.765 },
    { id: "KI-4", name: "Irrigation intake KI-4", x: 610, y: 425, lat: 19.940, lng: 99.905 }
  ],

  zones: [
    { id: "Z1", station: "KOK-S03", label: "ESTIMATED RISK", risk: "high", path: [[19.935, 99.72], [19.93, 99.79], [19.925, 99.86], [19.93, 99.92]],
      d: "M370 380 C430 392 470 408 520 420 C560 427 590 425 615 419" },
    { id: "Z2", station: "SAI-S01", label: "ESTIMATED RISK", risk: "watch", path: [[20.44, 99.865], [20.45, 99.90], [20.458, 99.935], [20.46, 99.97]],
      d: "M520 95 C560 103 610 112 660 120 C690 125 712 131 732 137" }
  ],

  demoSample:
    { id: "KOK-S03-20261205-W-01", station: "KOK-S03", matrix: "Water", state: 0, collector: "Pim (field officer)",
    screening: { param: "As", value: 0.020, unit: "mg/L", method: "Arsenic test kit" },
    results: [
      { param: "As", name: "Arsenic", value: 0.018, lod: 0.001 },
      { param: "Pb", name: "Lead", value: 0.004, lod: 0.001 },
      { param: "Cd", name: "Cadmium", value: null, lod: 0.0005 },
      { param: "Hg", name: "Mercury", value: null, lod: 0.0002 },
      { param: "Mn", name: "Manganese", value: 0.31, lod: 0.01 }
    ],
    qaqc: [
      { check: "Field blank", value: "below detection limit", ok: true },
      { check: "Field duplicate (As)", value: "RPD 6% (limit 20%)", ok: true },
      { check: "Reference material (As)", value: "Recovery 97% (85 to 115%)", ok: true },
      { check: "Holding time", value: "8 h 28 min at receipt", ok: true }
    ],
    lab: "Chiang Rai accredited laboratory (fictional)", instrument: "ICP-MS",
    events: [
      { t: "2026-12-05 09:12", type: "Collected", actor: "Pim", role: "Field officer", detail: "GPS 12 m from station, photo attached, pH 7.1, test kit As 0.020 mg/L (SCREENING)" },
      { t: "2026-12-05 09:20", type: "Sealed", actor: "Pim", role: "Field officer", detail: "Seal 004517, cooler 4.0 °C" },
      { t: "2026-12-05 13:05", type: "Handed over", actor: "Pim to Anan", role: "Field officer to courier", detail: "Both parties scanned the QR code, seal intact" },
      { t: "2026-12-05 17:40", type: "Received", actor: "Laboratory reception", role: "Laboratory", detail: "Seal 004517 intact, cooler 5.5 °C, within holding time" },
      { t: "2026-12-12 15:10", type: "Results submitted", actor: "Dr Kanya", role: "Laboratory analyst", detail: "ICP-MS results via API, blank and duplicate within limits" },
      { t: "2026-12-12 15:11", type: "QA/QC passed", actor: "Validation engine", role: "Platform", detail: "Gate 2 checks passed" }
    ] },

  history: {
    "KOK-S03": [
      { d: "15 Aug", v: 0.004, label: "LAB-CONFIRMED" },
      { d: "12 Sep", v: 0.005, label: "LAB-CONFIRMED" },
      { d: "17 Oct", v: 0.005, label: "LAB-CONFIRMED" },
      { d: "21 Nov", v: 0.006, label: "LAB-CONFIRMED" }
    ]
  },

  thresholds: { As: 0.010, Pb: 0.050, Cd: 0.005, Hg: 0.002, Mn: 1.0 },

  samples: [
    { id: "KOK-S05-20261204-W-01", station: "KOK-S05", matrix: "Water", state: 5, collector: "Somchai (field officer)",
      screening: { param: "As", value: 0.008, unit: "mg/L", method: "Arsenic test kit" },
      results: [], qaqc: [], lab: "Chiang Rai accredited laboratory (fictional)", instrument: "ICP-MS",
      events: [
        { t: "2026-12-04 10:02", type: "Collected", actor: "Somchai", role: "Field officer", detail: "GPS 20 m from station, test kit As 0.008 mg/L (SCREENING)" },
        { t: "2026-12-04 10:10", type: "Sealed", actor: "Somchai", role: "Field officer", detail: "Seal 004498, cooler 4.5 °C" },
        { t: "2026-12-04 14:30", type: "Handed over", actor: "Somchai to Anan", role: "Field officer to courier", detail: "QR scanned by both parties" },
        { t: "2026-12-04 18:05", type: "Received", actor: "Laboratory reception", role: "Laboratory", detail: "Seal intact, cooler 5.0 °C" },
        { t: "2026-12-11 09:40", type: "Tested", actor: "Dr Kanya", role: "Laboratory analyst", detail: "ICP-MS run complete, QA/QC review pending" }
      ] },
    { id: "SAI-S02-20261203-S-01", station: "SAI-S02", matrix: "Sediment", state: 4, collector: "Pim (field officer)",
      screening: { param: "As", value: 14, unit: "mg/kg", method: "Portable XRF (dried sediment)" },
      results: [], qaqc: [], lab: "Chiang Rai accredited laboratory (fictional)", instrument: "ICP-MS after digestion",
      events: [
        { t: "2026-12-03 11:20", type: "Collected", actor: "Pim", role: "Field officer", detail: "Sediment grab, portable XRF As 14 mg/kg on dried subsample (SCREENING)" },
        { t: "2026-12-03 11:31", type: "Sealed", actor: "Pim", role: "Field officer", detail: "Seal 004470, cooler 4.2 °C" },
        { t: "2026-12-03 15:02", type: "Handed over", actor: "Pim to Anan", role: "Field officer to courier", detail: "QR scanned by both parties" },
        { t: "2026-12-03 19:15", type: "Received", actor: "Laboratory reception", role: "Laboratory", detail: "Seal intact" }
      ] },
    { id: "KOK-S02-20261128-W-01", station: "KOK-S02", matrix: "Water", state: -1, collector: "Somchai (field officer)",
      screening: { param: "As", value: 0.004, unit: "mg/L", method: "Arsenic test kit" },
      results: [], qaqc: [], lab: "Chiang Rai accredited laboratory (fictional)", instrument: "ICP-MS",
      flag: "Rejected at receipt: seal number did not match the custody record. Re-sample KOK-S02-20261210-W-01 scheduled.",
      events: [
        { t: "2026-11-28 09:40", type: "Collected", actor: "Somchai", role: "Field officer", detail: "Test kit As 0.004 mg/L (SCREENING)" },
        { t: "2026-11-28 09:52", type: "Sealed", actor: "Somchai", role: "Field officer", detail: "Seal 004402" },
        { t: "2026-11-28 13:40", type: "Handed over", actor: "Somchai to Anan", role: "Field officer to courier", detail: "QR scanned by both parties" },
        { t: "2026-11-28 18:10", type: "Flagged", actor: "Laboratory reception", role: "Laboratory", detail: "Seal 004420 on cooler does not match 004402 in record. Sample quarantined." }
      ] },
    { id: "SAI-S04-20261128-W-01", station: "SAI-S04", matrix: "Water", state: 8, collector: "Pim (field officer)",
      screening: { param: "As", value: 0.005, unit: "mg/L", method: "Arsenic test kit" },
      results: [
        { param: "As", name: "Arsenic", value: 0.004, lod: 0.001 },
        { param: "Pb", name: "Lead", value: 0.002, lod: 0.001 },
        { param: "Cd", name: "Cadmium", value: null, lod: 0.0005 },
        { param: "Hg", name: "Mercury", value: null, lod: 0.0002 },
        { param: "Mn", name: "Manganese", value: 0.12, lod: 0.01 }
      ],
      qaqc: [{ check: "Field blank", value: "below detection limit", ok: true }, { check: "Field duplicate (As)", value: "RPD 9%", ok: true }],
      lab: "Chiang Rai accredited laboratory (fictional)", instrument: "ICP-MS",
      events: [
        { t: "2026-11-28 08:30", type: "Collected", actor: "Pim", role: "Field officer", detail: "Test kit As 0.005 mg/L (SCREENING)" },
        { t: "2026-11-28 08:41", type: "Sealed", actor: "Pim", role: "Field officer", detail: "Seal 004399, cooler 4.1 °C" },
        { t: "2026-11-28 12:10", type: "Handed over", actor: "Pim to Anan", role: "Field officer to courier", detail: "QR scanned by both parties" },
        { t: "2026-11-28 16:20", type: "Received", actor: "Laboratory reception", role: "Laboratory", detail: "Seal intact, cooler 5.2 °C" },
        { t: "2026-12-04 10:00", type: "Results submitted", actor: "Dr Kanya", role: "Laboratory analyst", detail: "ICP-MS results via API" },
        { t: "2026-12-04 10:01", type: "QA/QC passed", actor: "Validation engine", role: "Platform", detail: "Gate 2 checks passed" },
        { t: "2026-12-04 14:22", type: "Verified", actor: "Wichai", role: "QA officer (agency)", detail: "Signed with MFA, consistent with station history" },
        { t: "2026-12-04 14:22", type: "Published", actor: "Platform", role: "Platform", detail: "Released as LAB-CONFIRMED" }
      ] }
  ],

  alerts: [
    { id: "A-118", time: "2026-12-06 16:40", station: "SAI-S01", label: "PROXY SENSOR", risk: "watch",
      title: "Turbidity spike at SAI-S01", summary: "Turbidity rose from 45 to 410 NTU within 3 hours. Extra sampling scheduled for SAI-S01 and SAI-S02.",
      recipients: [{ who: "Environmental agency", via: "Dashboard", status: "Read" }, { who: "Field team", via: "LINE", status: "Read" }],
      publicShown: false }
  ],

  reports: [
    { id: "R-031", time: "2026-12-07 07:50", where: "Near KOK-S04, Ban Don Charoen", text: "Dead fish along the bank, about 20.", photo: true, status: "unverified" },
    { id: "R-030", time: "2026-12-02 17:15", where: "Sai River at Ban Sop Huai", text: "Water darker than usual after rain.", photo: false, status: "checked: matched sensor spike" }
  ],

  kpis: [
    { id: "K1", name: "Sample-to-publication", unit: "days", value: 8, target: "21 days or less", baseText: "60 days", baseline: 60,
      series: [60, 58, 55, 31, 18, 12, 9, 8], better: "down" },
    { id: "K2", name: "Custody completeness", unit: "%", value: 97, target: "98% or more", baseText: "40%", baseline: 40,
      series: [40, 42, 41, 78, 90, 94, 96, 97], better: "up" },
    { id: "K4", name: "Labelled publication", unit: "%", value: 100, target: "100%", baseText: "0%", baseline: 0,
      series: [0, 0, 0, 100, 100, 100, 100, 100], better: "up" },
    { id: "K5", name: "Alert lead time", unit: "min", value: 1, target: "60 min or less", baseText: "14 days", baseline: 20160,
      series: [20160, 20160, 18000, 240, 30, 5, 2, 1], better: "down", display: "1 min" }
  ],
  kpiMonths: ["May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  pilotIndex: 3
};
