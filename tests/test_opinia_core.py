import unittest
from unittest.mock import patch

from opinia_core import indirizzo_loopback, opinioni_per_articolo, scegli_vincitore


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


class AssegnazioniTest(unittest.TestCase):
    def test_due_materie_conservano_la_stessa_trascrizione(self):
        contributo = {
            "id": 1,
            "testo": "Treni in ritardo e corse soppresse. Troppe attese in ospedale.",
            "articolo": "Art. 16",
            "concetti": ["Treni in ritardo", "corse soppresse", "attese in ospedale"],
            "etichette": ["ritardi dei treni", "corse cancellate", "attese sanitarie"],
            "assegnazioni": [
                {"articolo": "Art. 16", "indici_concetti": [0, 1]},
                {"articolo": "Art. 32", "indici_concetti": [2]},
            ],
        }
        treni, = opinioni_per_articolo([contributo], "16")
        sanita, = opinioni_per_articolo([contributo], "32")
        self.assertEqual(treni["id"], sanita["id"])
        self.assertEqual(treni["testo"], sanita["testo"])
        self.assertEqual(treni["concetti"], ["Treni in ritardo", "corse soppresse"])
        self.assertEqual(sanita["articolo"], "Art. 32")
        self.assertEqual(sanita["concetti"], ["attese in ospedale"])
        self.assertEqual(sanita["etichette"], ["attese sanitarie"])
        self.assertEqual(list(opinioni_per_articolo([contributo], "36")), [])

    def test_opinione_archiviata_con_un_solo_articolo(self):
        contributo = {"articolo": "Art. 32", "testo": "Attese in ospedale", "concetti": ["Attese"]}
        self.assertEqual(list(opinioni_per_articolo([contributo], "32")), [contributo])
        self.assertEqual(list(opinioni_per_articolo([contributo], "16")), [])


if __name__ == "__main__":
    unittest.main()
