import os
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from db import ReferenceTaxDB, hash_password, verify_password  # noqa: E402
from tax_engine import compute_tax_comparison  # noqa: E402


class TestFlaskReferenceModules(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
        self.tmp.close()
        self.db = ReferenceTaxDB(self.tmp.name)

    def tearDown(self) -> None:
        self.db.close()
        if os.path.exists(self.tmp.name):
            os.unlink(self.tmp.name)

    def test_fy2526_new_regime_zero_tax_and_marginal_relief(self) -> None:
        res_zero = compute_tax_comparison({
            "ageGroup": "below60",
            "employerType": "private",
            "residency": "resident",
            "income": {"isSalaried": True, "basicSalary": 1_275_000},
            "deductions": {},
        })
        self.assertEqual(res_zero["newRegime"]["totalTax"], 0)
        self.assertEqual(res_zero["newRegime"]["rebate87A"], 60_000)

        res_cliff = compute_tax_comparison({
            "ageGroup": "below60",
            "employerType": "private",
            "residency": "resident",
            "income": {"isSalaried": True, "basicSalary": 1_295_000},
            "deductions": {},
        })
        self.assertEqual(res_cliff["newRegime"]["marginalRelief87A"], 43_000)
        self.assertEqual(res_cliff["newRegime"]["totalTax"], 20_800)

    def test_capital_gains_excluded_from_87a_rebate(self) -> None:
        res = compute_tax_comparison({
            "ageGroup": "below60",
            "employerType": "private",
            "residency": "resident",
            "income": {
                "isSalaried": True,
                "basicSalary": 1_075_000,
                "capitalGains": {"stcg111A": 100_000, "ltcg112A": 0, "ltcg112": 0, "stcgOther": 0},
            },
            "deductions": {},
        })
        self.assertEqual(res["newRegime"]["specialRateTax"], 20_000)
        self.assertEqual(res["newRegime"]["totalTax"], 20_800)

    def test_scrypt_and_sqlite_ownership_isolation(self) -> None:
        h1 = hash_password("SecurePass!2025")
        h2 = hash_password("SecurePass!2025")
        self.assertNotEqual(h1, h2)
        self.assertTrue(verify_password("SecurePass!2025", h1))
        self.assertFalse(verify_password("WrongPass", h1))

        alice = self.db.create_user("alice@example.com", "Alice", "AlicePass123!")
        bob = self.db.create_user("bob@example.com", "Bob", "BobPass123!")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.create_user("ALICE@example.com", "Dup", "AlicePass123!")

        tok = self.db.create_session(alice["id"])
        self.assertEqual(self.db.get_user_by_token(tok)["id"], alice["id"])

        tax_in = {"income": {"isSalaried": True, "basicSalary": 1_500_000}, "deductions": {}}
        plan = self.db.create_plan(alice["id"], "FY25 Draft", "Note", tax_in, compute_tax_comparison(tax_in))
        self.assertEqual(len(self.db.list_plans(alice["id"])), 1)
        self.assertEqual(len(self.db.list_plans(bob["id"])), 0)
        self.assertFalse(self.db.delete_plan(bob["id"], plan["id"]))
        self.assertTrue(self.db.delete_plan(alice["id"], plan["id"]))

        self.db.delete_session(tok)
        self.assertIsNone(self.db.get_user_by_token(tok))

    def test_gross_capital_gains_preserved_after_exemption_absorption(self) -> None:
        res = compute_tax_comparison({
            "ageGroup": "below60",
            "employerType": "private",
            "residency": "resident",
            "income": {
                "isSalaried": False,
                "basicSalary": 0,
                "otherIncome": 200_000,
                "capitalGains": {"stcg111A": 300_000, "ltcg112A": 0, "ltcg112": 0, "stcgOther": 0},
            },
            "deductions": {},
        })
        # Basic exemption 4L absorbs 2L unused against STCG 111A; gross must still be 5L
        self.assertEqual(res["grossIncome"], 500_000)
        # Remaining taxable STCG 111A = 1L * 20% = 20,000 + 4% cess = 20,800
        self.assertEqual(res["newRegime"]["specialRateTax"], 20_000)
        self.assertEqual(res["newRegime"]["totalTax"], 20_800)


if __name__ == "__main__":
    unittest.main()
