import unittest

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
        self.assertEqual(scegli_vincitore(conteggi), "16")

    def test_a_parita_vince_opinione_piu_recente(self):
        conteggi = {
            "16": {"n": 2, "ultimo": 4},
            "32": {"n": 2, "ultimo": 8},
        }
        self.assertEqual(scegli_vincitore(conteggi), "32")


if __name__ == "__main__":
    unittest.main()
