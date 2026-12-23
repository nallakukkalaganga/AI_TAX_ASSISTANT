"""
FY 2025-26 (AY 2026-27) Indian Income Tax Engine — Python Reference Implementation.

NOTE:
This file belongs to the standalone Python + Flask + SQLite Skill Wallet reference
implementation inside `/flask_reference/`. The live web application runs on
Node.js + Express + `node:sqlite` in the repository root.
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple


STATUTORY_CAPS = {
    "std_deduction_new": 75_000,
    "std_deduction_old": 50_000,
    "professional_tax": 2_500,
    "family_pension_new": 25_000,
    "family_pension_old": 15_000,
    "sec_80c": 150_000,
    "sec_80ccd1b": 50_000,
    "sec_80d_self_below60": 25_000,
    "sec_80d_self_senior": 50_000,
    "sec_80d_parents_below60": 25_000,
    "sec_80d_parents_senior": 50_000,
    "sec_80d_preventive_total": 5_000,
    "sec_24b_self_occupied": 200_000,
    "hp_loss_setoff": 200_000,
    "sec_80tta": 10_000,
    "sec_80ttb": 50_000,
    "rebate_87a_new_limit": 1_200_000,
    "rebate_87a_new_max": 60_000,
    "rebate_87a_old_limit": 500_000,
    "rebate_87a_old_max": 12_500,
    "stcg_111a_rate": 0.20,
    "ltcg_112a_exemption": 125_000,
    "ltcg_112a_rate": 0.125,
    "ltcg_112_rate": 0.125,
    "cg_max_surcharge": 0.15,
    "cess_rate": 0.04,
}


def _non_neg(value: Any) -> float:
    try:
        n = float(value)
    except (TypeError, ValueError):
        return 0.0
    return n if n > 0 else 0.0


def _round_to_10(amount: float) -> int:
    if amount <= 0:
        return 0
    return int(round(amount / 10.0) * 10)


def _new_slabs() -> List[Tuple[int, int | None, float]]:
    return [
        (0, 400_000, 0.0),
        (400_000, 800_000, 0.05),
        (800_000, 1_200_000, 0.10),
        (1_200_000, 1_600_000, 0.15),
        (1_600_000, 2_000_000, 0.20),
        (2_000_000, 2_400_000, 0.25),
        (2_400_000, None, 0.30),
    ]


def _old_slabs(age_group: str) -> List[Tuple[int, int | None, float]]:
    if age_group == "superSenior":
        return [(0, 500_000, 0.0), (500_000, 1_000_000, 0.20), (1_000_000, None, 0.30)]
    if age_group == "senior":
        return [
            (0, 300_000, 0.0),
            (300_000, 500_000, 0.05),
            (500_000, 1_000_000, 0.20),
            (1_000_000, None, 0.30),
        ]
    return [
        (0, 250_000, 0.0),
        (250_000, 500_000, 0.05),
        (500_000, 1_000_000, 0.20),
        (1_000_000, None, 0.30),
    ]


def _slab_tax(income: float, slabs: List[Tuple[int, int | None, float]]) -> float:
    tax = 0.0
    for low, high, rate in slabs:
        if income <= low:
            break
        upper = income if high is None else min(income, high)
        tax += max(0.0, upper - low) * rate
    return tax


def _capital_gains_tax(
    cg: Dict[str, Any],
    normal_taxable: float,
    residency: str,
    regime: str,
    age_group: str,
) -> Tuple[float, float, float]:
    stcg_111a_gross = _non_neg(cg.get("stcg111A"))
    ltcg_112a_gross = _non_neg(cg.get("ltcg112A"))
    ltcg_112_gross = _non_neg(cg.get("ltcg112"))
    stcg_111a = stcg_111a_gross
    ltcg_112a = max(0.0, ltcg_112a_gross - STATUTORY_CAPS["ltcg_112a_exemption"])
    ltcg_112 = ltcg_112_gross

    basic_limit = (
        400_000
        if regime == "new"
        else (500_000 if age_group == "superSenior" else (300_000 if age_group == "senior" else 250_000))
    )
    if residency == "resident":
        unused = max(0.0, basic_limit - normal_taxable)
        for val_name in ("stcg_111a", "ltcg_112a", "ltcg_112"):
            current = locals()[val_name]
            absorb = min(unused, current)
            if val_name == "stcg_111a":
                stcg_111a -= absorb
            elif val_name == "ltcg_112a":
                ltcg_112a -= absorb
            else:
                ltcg_112 -= absorb
            unused -= absorb

    special_income = stcg_111a + ltcg_112a + ltcg_112
    special_tax = (
        stcg_111a * STATUTORY_CAPS["stcg_111a_rate"]
        + ltcg_112a * STATUTORY_CAPS["ltcg_112a_rate"]
        + ltcg_112 * STATUTORY_CAPS["ltcg_112_rate"]
    )
    return special_income, special_tax, stcg_111a_gross + ltcg_112a_gross + ltcg_112_gross


def _surcharge(total_taxable: float, normal_tax: float, special_tax: float, regime: str, age_group: str) -> float:
    if (normal_tax + special_tax) <= 0 or total_taxable <= 5_000_000:
        return 0.0
    if regime == "new":
        thresholds = [(20_000_000, 0.25, 0.15), (10_000_000, 0.15, 0.10), (5_000_000, 0.10, 0.0)]
        slabs = _new_slabs()
    else:
        thresholds = [
            (50_000_000, 0.37, 0.25),
            (20_000_000, 0.25, 0.15),
            (10_000_000, 0.15, 0.10),
            (5_000_000, 0.10, 0.0),
        ]
        slabs = _old_slabs(age_group)

    match = next((t for t in thresholds if total_taxable > t[0]), None)
    if not match:
        return 0.0
    limit, rate, prev_rate = match
    cg_rate = min(rate, STATUTORY_CAPS["cg_max_surcharge"])
    raw = normal_tax * rate + special_tax * cg_rate
    total_tax = normal_tax + special_tax
    tax_at_limit = _slab_tax(limit, slabs)
    if special_tax == 0:
        total_at_limit = tax_at_limit * (1 + prev_rate)
    else:
        normal_ratio = normal_tax / total_tax
        blended_prev = normal_ratio * prev_rate + (1 - normal_ratio) * min(prev_rate, STATUTORY_CAPS["cg_max_surcharge"])
        total_at_limit = min(tax_at_limit, total_tax) * (1 + blended_prev)
    max_allowed = total_at_limit + (total_taxable - limit)
    relief = max(0.0, (total_tax + raw) - max_allowed)
    return max(0.0, raw - relief)


def compute_tax_comparison(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Compare FY 2025-26 Old vs New Tax Regime liabilities."""
    age_group = payload.get("ageGroup", "below60")
    employer_type = payload.get("employerType", "private")
    residency = payload.get("residency", "resident")
    inc = payload.get("income", {})
    ded = payload.get("deductions", {})
    cg = inc.get("capitalGains", {}) or {}

    is_salaried = bool(inc.get("isSalaried", True))
    basic_plus_da = _non_neg(inc.get("basicSalary")) + _non_neg(inc.get("dearnessAllowance"))
    salary_gross = (
        basic_plus_da
        + _non_neg(inc.get("hraReceived"))
        + _non_neg(inc.get("specialAllowanceAndBonus"))
        + _non_neg(inc.get("otherTaxableSalary"))
        if is_salaried
        else 0.0
    )

    family_pension = _non_neg(inc.get("familyPensionReceived"))
    fam_ded_new = min(round(family_pension / 3.0), STATUTORY_CAPS["family_pension_new"])
    fam_ded_old = min(round(family_pension / 3.0), STATUTORY_CAPS["family_pension_old"])

    stcg_other = _non_neg(cg.get("stcgOther"))
    other_sources = (
        _non_neg(inc.get("savingsInterest"))
        + _non_neg(inc.get("fdAndOtherInterest"))
        + family_pension
        + _non_neg(inc.get("otherIncome"))
        + stcg_other
    )

    gross_rent = _non_neg(inc.get("rentalIncome"))
    municipal_tax = _non_neg(inc.get("municipalTaxesPaid"))
    let_out_int = _non_neg(inc.get("letOutHomeLoanInterest"))
    has_let_out = gross_rent > 0 or municipal_tax > 0 or let_out_int > 0
    nav = max(0.0, gross_rent - min(gross_rent, municipal_tax)) if gross_rent > 0 else 0.0
    raw_let_out = (nav - nav * 0.30 - let_out_int) if has_let_out else 0.0

    # New Regime
    hp_new = max(0.0, raw_let_out)
    std_new = min(STATUTORY_CAPS["std_deduction_new"], salary_gross) if is_salaried else 0.0
    nps2_cap_new = round(basic_plus_da * 0.14) if is_salaried else 0.0
    nps2_new = min(nps2_cap_new, _non_neg(ded.get("sec80CCD2")))
    norm_taxable_new = _round_to_10(
        max(0.0, salary_gross + other_sources + hp_new - std_new - nps2_new - fam_ded_new)
    )
    cg_inc_new, cg_tax_new, cg_gross = _capital_gains_tax(cg, norm_taxable_new, residency, "new", age_group)
    base_new = _slab_tax(norm_taxable_new, _new_slabs())
    reb_new = 0.0
    rel_new = 0.0
    if residency == "resident":
        if norm_taxable_new <= STATUTORY_CAPS["rebate_87a_new_limit"]:
            reb_new = min(base_new, STATUTORY_CAPS["rebate_87a_new_max"])
        elif base_new > (norm_taxable_new - STATUTORY_CAPS["rebate_87a_new_limit"]):
            rel_new = base_new - (norm_taxable_new - STATUTORY_CAPS["rebate_87a_new_limit"])
    norm_after_new = max(0.0, base_new - reb_new - rel_new)
    taxable_new = _round_to_10(norm_taxable_new + cg_inc_new)
    sur_new = _surcharge(taxable_new, norm_after_new, cg_tax_new, "new", age_group)
    total_new = _round_to_10((norm_after_new + cg_tax_new + sur_new) * (1 + STATUTORY_CAPS["cess_rate"]))

    # Old Regime
    self_occ_loss = min(STATUTORY_CAPS["sec_24b_self_occupied"], _non_neg(ded.get("selfOccupiedHomeLoanInterest")))
    combined_hp_old = raw_let_out - self_occ_loss
    hp_old = max(-STATUTORY_CAPS["hp_loss_setoff"], combined_hp_old) if combined_hp_old < 0 else combined_hp_old
    hp_loss_ded = abs(hp_old) if hp_old < 0 else 0.0

    std_old = min(STATUTORY_CAPS["std_deduction_old"], salary_gross) if is_salaried else 0.0
    actual_hra = _non_neg(inc.get("hraReceived")) if is_salaried else 0.0
    rent_paid = _non_neg(ded.get("rentPaidAnnual"))
    city_pct = 0.50 if ded.get("cityType", "metro") == "metro" else 0.40
    hra_exempt = (
        max(0.0, min(actual_hra, max(0.0, rent_paid - basic_plus_da * 0.10), basic_plus_da * city_pct))
        if (is_salaried and rent_paid > 0 and actual_hra > 0)
        else 0.0
    )
    prof_tax = min(STATUTORY_CAPS["professional_tax"], _non_neg(ded.get("professionalTax"))) if is_salaried else 0.0
    lta = min(_non_neg(ded.get("ltaClaimed")), salary_gross) if is_salaried else 0.0
    sec_80c = min(
        STATUTORY_CAPS["sec_80c"],
        sum(
            _non_neg(ded.get(k))
            for k in (
                "sec80CEpf",
                "sec80CPpf",
                "sec80CElss",
                "sec80CLicAndTerm",
                "sec80CHomeLoanPrincipal",
                "sec80COther",
            )
        ),
    )
    sec_80ccd1b = min(STATUTORY_CAPS["sec_80ccd1b"], _non_neg(ded.get("sec80CCD1B")))
    nps2_cap_old = round(basic_plus_da * (0.14 if employer_type == "government" else 0.10)) if is_salaried else 0.0
    nps2_old = min(nps2_cap_old, _non_neg(ded.get("sec80CCD2")))
    self_cap = STATUTORY_CAPS["sec_80d_self_below60"] if age_group == "below60" else STATUTORY_CAPS["sec_80d_self_senior"]
    par_cap = STATUTORY_CAPS["sec_80d_parents_senior"] if ded.get("parentsAreSenior") else STATUTORY_CAPS["sec_80d_parents_below60"]
    prev = min(STATUTORY_CAPS["sec_80d_preventive_total"], _non_neg(ded.get("sec80DPreventiveCheckup")))
    self_d = min(self_cap, _non_neg(ded.get("sec80DSelfAndFamily")) + prev)
    unused_prev = max(0.0, prev - max(0.0, self_cap - _non_neg(ded.get("sec80DSelfAndFamily"))))
    par_d = min(par_cap, _non_neg(ded.get("sec80DParents")) + unused_prev)
    int_cap = STATUTORY_CAPS["sec_80tta"] if age_group == "below60" else STATUTORY_CAPS["sec_80ttb"]
    elig_int = (
        _non_neg(inc.get("savingsInterest"))
        if age_group == "below60"
        else (_non_neg(inc.get("savingsInterest")) + _non_neg(inc.get("fdAndOtherInterest")))
    )
    sec_80tt = min(int_cap, elig_int)
    sec_80e = _non_neg(ded.get("sec80EEducationLoan"))
    sec_80g = _non_neg(ded.get("sec80GDonations"))

    total_ded_old = (
        std_old + fam_ded_old + hra_exempt + prof_tax + lta + hp_loss_ded
        + sec_80c + sec_80ccd1b + nps2_old + self_d + par_d + sec_80tt + sec_80e + sec_80g
    )
    gti_old_normal = salary_gross + other_sources + max(0.0, combined_hp_old)
    norm_taxable_old = _round_to_10(max(0.0, gti_old_normal - total_ded_old))
    cg_inc_old, cg_tax_old, _ = _capital_gains_tax(cg, norm_taxable_old, residency, "old", age_group)
    base_old = _slab_tax(norm_taxable_old, _old_slabs(age_group))
    reb_old = (
        min(base_old, STATUTORY_CAPS["rebate_87a_old_max"])
        if (residency == "resident" and norm_taxable_old <= STATUTORY_CAPS["rebate_87a_old_limit"])
        else 0.0
    )
    norm_after_old = max(0.0, base_old - reb_old)
    taxable_old = _round_to_10(norm_taxable_old + cg_inc_old)
    sur_old = _surcharge(taxable_old, norm_after_old, cg_tax_old, "old", age_group)
    total_old = _round_to_10((norm_after_old + cg_tax_old + sur_old) * (1 + STATUTORY_CAPS["cess_rate"]))

    recommended = "new" if total_new <= total_old else "old"
    return {
        "financialYear": "FY 2025-26",
        "assessmentYear": "AY 2026-27",
        "grossIncome": round(salary_gross + other_sources + hp_new + cg_gross),
        "newRegime": {
            "taxableIncome": taxable_new,
            "baseTax": round(base_new),
            "specialRateTax": round(cg_tax_new),
            "rebate87A": round(reb_new),
            "marginalRelief87A": round(rel_new),
            "surcharge": round(sur_new),
            "totalTax": total_new,
        },
        "oldRegime": {
            "taxableIncome": taxable_old,
            "totalDeductions": round(total_ded_old),
            "hraExemption": round(hra_exempt),
            "baseTax": round(base_old),
            "specialRateTax": round(cg_tax_old),
            "rebate87A": round(reb_old),
            "surcharge": round(sur_old),
            "totalTax": total_old,
        },
        "recommendedRegime": recommended,
        "savingsAmount": abs(total_old - total_new),
    }
