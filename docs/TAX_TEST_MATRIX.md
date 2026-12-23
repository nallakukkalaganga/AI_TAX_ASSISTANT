# FY 2025–26 (AY 2026–27) Tax Calculation Test Matrix

All expected figures below reflect official Indian Income Tax provisions for **FY 2025–26 (AY 2026–27)** (New Tax Regime u/s 115BAC slabs 0–4L 0%, 4–8L 5%, 8–12L 10%, 12–16L 15%, 16–20L 20%, 20–24L 25%, >24L 30%; ₹75k std deduction; 87A rebate up to ₹12L taxable with marginal relief; 4% Health & Education Cess; Sec 288A/288B rounding to nearest ₹10). Actual values were captured directly by executing `computeTaxFromInput` on `2026-12-23`.

| ID | Scenario / Input Summary | Expected New Tax | Actual New Tax | Expected Old Tax | Actual Old Tax | Key Verified Provision | Status |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| TM-01 | Zero income (non-salaried) | ₹0 | ₹0 | ₹0 | ₹0 | Tie verdict, zero tax | Pass |
| TM-02 | ₹12.75L salaried (Resident, no deductions) | ₹0 | ₹0 | ₹1,87,200 | ₹1,87,200 | ₹75k Std Ded + ₹60k Sec 87A rebate | Pass |
| TM-03 | ₹12.95L Cliff Test preset | ₹20,800 | ₹20,800 | ₹1,34,660 | ₹1,34,660 | Sec 87A marginal relief ₹43,000 + 4% cess | Pass |
| TM-04 | ₹15L non-salaried (Resident) | ₹1,09,200 | ₹1,09,200 | ₹2,73,000 | ₹2,73,000 | No Std Ded for non-salaried | Pass |
| TM-05 | ₹12L salaried (Non-Resident / NRI) | ₹54,600 | ₹54,600 | ₹1,63,800 | ₹1,63,800 | NRI excluded from Sec 87A rebate | Pass |
| TM-06 | ₹5L non-salaried (Super Senior 80+) | ₹0 | ₹0 | ₹0 | ₹0 | Old 0% slab up to ₹5L without 87A | Pass |
| TM-07 | ₹22L + Home Loan preset | ₹2,34,000 | ₹2,34,000 | ₹2,28,570 | ₹2,28,570 | Old Regime wins by ₹5,430 | Pass |
| TM-08 | Senior Pensioner preset | ₹91,820 | ₹91,820 | ₹1,62,950 | ₹1,62,950 | Age 60–79 slabs + ₹50k Sec 80TTB | Pass |
| TM-09 | ₹10.75L salary + ₹1L STCG u/s 111A | ₹20,800 | ₹20,800 | ₹1,45,600 | ₹1,45,600 | 87A ₹40k on normal only; 20% CG + 4% cess | Pass |
| TM-10 | ₹24L non-salaried | ₹3,12,000 | ₹3,12,000 | ₹5,53,800 | ₹5,53,800 | Exact top of 25% slab | Pass |
| TM-11 | ₹30L non-salaried | ₹4,99,200 | ₹4,99,200 | ₹7,41,000 | ₹7,41,000 | 30% slab above ₹24L | Pass |
| TM-12 | ₹50L non-salaried | ₹11,23,200 | ₹11,23,200 | ₹13,65,000 | ₹13,65,000 | Surcharge ₹0 at exact ₹50L boundary | Pass |
| TM-13 | ₹51L non-salaried | ₹12,27,200 | ₹12,27,200 | ₹14,69,000 | ₹14,69,000 | Surcharge ₹70,000 (MR ₹41,000) | Pass |
| TM-14 | ₹15L non-salaried + ₹2L TDS paid | ₹1,09,200 | ₹1,09,200 | ₹2,73,000 | ₹2,73,000 | Net balance `-₹90,800` (Refund) | Pass |
| TM-15 | ₹2L normal + ₹3L STCG 111A (Resident) | ₹20,800 | ₹20,800 | ₹52,000 | ₹52,000 | ₹2L unused basic exemption absorbed | Pass |

## Automated Test Suite Coverage
- `tests/taxEngine.test.ts` — 21 tests (slabs, 87A, HRA, 80CCD(2), vacant HP loss, Family Pension, CG 111A/112A/112/other, 80GG, 80D preventive, 80G categories, surcharge caps, opportunities, sensitivity curve, `safeNumberInput`).
- `tests/phase5.test.ts` — Additional matrix boundary checks (`TM-01`..`TM-15`).
- `flask_reference/tests/test_reference.py` — 4 Python tests verifying parity for zero tax, marginal relief, CG exclusion from 87A, and pre-absorption gross CG reporting.
