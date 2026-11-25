import unittest
from unittest.mock import patch

from opinia_core import indirizzo_loopback, scegli_vincitore


class SicurezzaTest(unittest.TestCase):
    def test_indirizzi_locali(self):
        self.assertTrue(indirizzo_loopback("127.0.0.1"))
        self.assertTrue(indirizzo_loopback("::1"))

    def test_indirizzi_di_rete(self):
        self.assertFalse(indirizzo_loopback("192.168.1.20"))
        self.assertFalse(indirizzo_loopback("testo-non-valido"))


class TurnoTest(unittest.TestCase):
    def test_turno_vuoto(self):
        self.assertIsNone(scegli_vincitore({}))

    def test_vince_articolo_con_piu_opinioni(self):
        conteggi = {
            "16": {"n": 3, "ultimo": 4},
            "32": {"n": 2, "ultimo": 8},
        }
        with patch("opinia_core.random.choice") as sorteggia:
            self.assertEqual(scegli_vincitore(conteggi), "16")
            sorteggia.assert_not_called()

    def test_sorteggio_solo_fra_gli_articoli_con_il_massimo(self):
        conteggi = {
            "16": {"n": 2, "ultimo": 4},
            "32": {"n": 2, "ultimo": 8},
            "47": {"n": 1, "ultimo": 9},
        }
        for codice in ("16", "32"):
            with self.subTest(codice=codice), patch("opinia_core.random.choice", return_value=codice) as sorteggia:
                self.assertEqual(scegli_vincitore(conteggi), codice)
                sorteggia.assert_called_once_with(["16", "32"])


if __name__ == "__main__":
    unittest.main()
