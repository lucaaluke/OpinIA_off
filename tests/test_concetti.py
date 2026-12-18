"""Le parole chiave: parole dette davvero, senza influenza dalle opinioni degli altri e dagli esempi del prompt."""
import json
import tempfile
import unittest
from unittest.mock import Mock

from test_articolo import macchina_di_prova


def concetto(parole, etichetta, materia=1):
    return {"parole": parole, "etichetta": etichetta, "materia": materia}


class ConcettiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cartella = tempfile.TemporaryDirectory()
        cls.m = macchina_di_prova(cls.cartella.name)

    @classmethod
    def tearDownClass(cls):
        cls.cartella.cleanup()

    def setUp(self):
        self.m.contributi_archiviati.clear()
        self.m.ollama_client = Mock()

    def risponde(self, *risposte):
        self.m.ollama_client.chat.side_effect = [{"message": {"content": json.dumps(r)}} for r in risposte]

    def test_le_etichette_degli_altri_non_entrano_nella_richiesta(self):
        self.m.contributi_archiviati.append({"concetti": ["treni in ritardo"], "etichette": ["treni in ritardo"], "articolo": "Art. 16"})
        self.risponde({"offensivo": False, "concetti": [concetto("treni la mattina sono pieni", "treni affollati")]})
        tratti, etichette, _ = self.m.estrai_concetti("I treni la mattina sono pieni.")
        self.assertEqual((tratti, etichette), (["I treni la mattina sono pieni"], ["treni affollati"]))
        messaggi = self.m.ollama_client.chat.call_args.kwargs["messages"]
        self.assertNotIn("ritardo", " ".join(m["content"] for m in messaggi))

    def test_l_etichetta_di_un_esempio_vale_solo_se_la_persona_ne_parla(self):
        for etichetta in self.m.ETICHETTE_ESEMPIO:
            self.assertIn(f'"etichetta": "{etichetta}"', self.m.ISTRUZIONI_CONCETTI)
        copiata = {"concetti": [concetto("La piscina costa troppo", "piscina chiusa")]}
        with self.assertRaises(ValueError):
            self.m.valida_concetti(copiata, "La piscina costa troppo.")
        tratti, *_ = self.m.valida_concetti({"concetti": [concetto("piscina è chiusa", "piscina chiusa")]}, "La piscina è chiusa.")
        self.assertEqual(tratti, ["La piscina è chiusa"])

    def test_a_schermo_vanno_le_parole_della_persona(self):
        testo = "Le strade sono piene di buche e nessuno le ripara."
        self.risponde({"comprensibile": True},
                      {"offensivo": False, "concetti": [concetto("strade sono piene di buche", "strade in buona condizione")]},
                      {"articolo": 16, "alternativa": 43, "motivo": "Le strade servono per muoversi."})
        voce = {"tappe": [], "motivi": {}}
        segnaposto = self.m._avanzamento_corrente.set(voce)
        try:
            contributo = self.m.analizza_testo(testo)
        finally:
            self.m._avanzamento_corrente.reset(segnaposto)
        tappa = next(t for t in voce["tappe"] if t["tipo"] == "concetti")
        self.assertEqual(tappa["concetti"], ["Le strade sono piene di buche"])
        self.assertNotIn("buona condizione", json.dumps(voce["tappe"], ensure_ascii=False))
        self.assertEqual(contributo["etichette"], ["strade in buona condizione"])   # resta per il conteggio

    def test_due_temi_si_dividono_solo_con_indizi_concordi(self):
        def gruppi(*concetti):
            return self.m.separa_materie_distinte([self.m.candidati_concordi(*c) for c in concetti])
        self.assertEqual(gruppi(("Le tasse sono troppo alte", "tasse alte"), ("non trovo una casa in affitto", "affitto difficile")), [[0], [1]])
        self.assertIsNone(gruppi(("non ho nessuna tutela", "tutela lavorativa"), ("niente malattia niente ferie", "benefici sociali")))


if __name__ == "__main__":
    unittest.main()
