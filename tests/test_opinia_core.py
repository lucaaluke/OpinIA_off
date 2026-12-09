import unittest
from unittest.mock import patch

from opinia_core import (aggiunta_come_comma, difetti_modifica, formula_generica, indirizzo_loopback, opinioni_per_articolo, parole_ricopiate,
                         pulisci_motivo, scegli_vincitore, separa_materie_distinte, solo_una_parola_ripetuta)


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


class MaterieDistinteTest(unittest.TestCase):
    """Candidati reali dalla preselezione di macchina.py (articoli_candidati)."""

    def test_sanita_e_treni_si_separano(self):
        # «sanità non funziona», «aspettare mesi per una visita», «treni sempre in ritardo» (opinione 74)
        gruppi = separa_materie_distinte([[32, 27, 28, 42], [32], [16]])
        self.assertEqual(gruppi, [[0, 1], [2]])

    def test_concetto_senza_appigli_resta_con_il_primo_gruppo(self):
        # «treni in ritardo», «disagio», «stipendi bassi»
        self.assertEqual(separa_materie_distinte([[16], [], [36]]), [[0, 1], [2]])

    def test_stesso_tema_non_si_divide(self):
        # «treni in ritardo», «possiamo prendere provvedimenti» (nessun appiglio)
        self.assertIsNone(separa_materie_distinte([[16], None]))
        # «treni in ritardo», «ritardi al lavoro»: stesso primo candidato
        self.assertIsNone(separa_materie_distinte([[16], [16, 1, 4, 35]]))

    def test_articoli_vicini_non_si_dividono(self):
        # «caro vita» suggerisce anche il 36 degli stipendi: nel dubbio resta una materia
        self.assertIsNone(separa_materie_distinte([[32, 36], [36]]))


class DifettiModificaTest(unittest.TestCase):
    VIGENTE = ("Non è ammessa forma alcuna di detenzione, di ispezione o perquisizione personale, "
               "se non per atto motivato dall'autorità giudiziaria.")

    def test_aggiunta_che_ricopia_l_articolo(self):
        testo = "Non è ammessa forma alcuna di detenzione, di ispezione o perquisizione personale, salvo il parere di un medico."
        difetti = difetti_modifica(testo, self.VIGENTE)
        self.assertEqual(len(difetti), 1)
        self.assertIn("ricopia", difetti[0])

    def test_sostituzione_puo_riprendere_le_parole(self):
        testo = "Non è ammessa forma alcuna di detenzione, di ispezione o perquisizione personale."
        self.assertEqual(difetti_modifica(testo, self.VIGENTE, sostituzione=True), [])

    def test_formula_generica(self):
        for testo in ("La Repubblica promuove misure per ridurre i ritardi.", "La Repubblica tutela e promuove il trasporto."):
            with self.subTest(testo=testo):
                self.assertTrue(formula_generica(testo))
        self.assertTrue(formula_generica("Il biglietto è rimborsato. La Repubblica promuove la sicurezza."))
        self.assertFalse(formula_generica("La Repubblica garantisce una visita entro tre mesi."))

    def test_modifica_precisa_accettata(self):
        testo = "Chi gestisce i treni rimborsa il biglietto quando il ritardo supera trenta minuti."
        self.assertEqual(difetti_modifica(testo, self.VIGENTE), [])
        self.assertEqual(difetti_modifica(testo, ""), [])

    def test_comma_intero_non_puo_essere_un_pezzo_di_frase(self):
        frammento = "assicurare a ogni lavoratore una retribuzione minima."
        self.assertEqual(len(difetti_modifica(frammento, comma_intero=True)), 1)
        self.assertEqual(difetti_modifica(frammento), [])
        self.assertEqual(difetti_modifica("È garantita una retribuzione minima.", comma_intero=True), [])

    def test_le_parole_aggiunte_diventano_un_comma(self):
        self.assertEqual(aggiunta_come_comma("Al secondo comma, dopo le parole «di legge», aggiungere"),
                         "Dopo il secondo comma, inserire il seguente:")
        self.assertEqual(aggiunta_come_comma("Dopo le parole «ogni primo comma», aggiungere"),
                         "Aggiungere in fine il seguente comma:")
        for uguale in ("Dopo il terzo comma, inserire", "Al primo comma, sostituire le parole «di legge» con"):
            self.assertEqual(aggiunta_come_comma(uguale), uguale)

    def test_una_sola_parola_ripetuta_e_rumore(self):
        self.assertTrue(solo_una_parola_ripetuta(["sbagli", "sbagli", "sbagli"]))
        self.assertFalse(solo_una_parola_ripetuta(["picchi"]))
        self.assertFalse(solo_una_parola_ripetuta(["tren", "ritard", "tren"]))

    def test_parole_ricopiate_ignora_maiuscole_e_punteggiatura(self):
        self.assertEqual(parole_ricopiate("Ogni ATTO motivato, dall'autorità", self.VIGENTE),
                         ["atto", "motivato", "dall", "autorità"])


class MotivoTest(unittest.TestCase):
    def test_la_motivazione_diventa_una_frase_pulita(self):
        self.assertEqual(pulisci_motivo('  "perché la salute è un diritto di tutti"  '), "La salute è un diritto di tutti.")
        self.assertEqual(pulisci_motivo("Tutela la libertà di muoversi. Inoltre parla dei trasporti."),
                         "Tutela la libertà di muoversi.")

    def test_motivazioni_inutili_non_si_mostrano(self):
        for vuota in (None, "", "salute", " ".join(["parola"] * 30), 32,
                      "Stipendi, salario minimo, costo della vita, orario di lavoro, ferie."):
            self.assertEqual(pulisci_motivo(vuota), "")


if __name__ == "__main__":
    unittest.main()
