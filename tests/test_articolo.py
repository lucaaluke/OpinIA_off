"""API della ruota con archivio temporaneo, senza microfono o accesso ai dati dell'installazione."""
import importlib.util
import shutil
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import Mock, patch


def macchina_di_prova(cartella):
    radice = Path(__file__).resolve().parents[1]
    for nome in ("macchina.py", "costituzione.json"):
        shutil.copy(radice / nome, cartella)
    spec = importlib.util.spec_from_file_location("macchina_prova", Path(cartella) / "macchina.py")
    macchina = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"faster_whisper": Mock(), "av": Mock()}):
        spec.loader.exec_module(macchina)
    return macchina


def voce(testo, numero=34):
    return dict(testo=testo, articolo=f"Art. {numero}", tema="Scuola", titolo_articolo="Studio",
                modifica_proposta="", intensita=50, lunghezza=5, orario="12:00:00", concetti=[])


class ArticoloTest(unittest.TestCase):
    def setUp(self):
        cartella = tempfile.TemporaryDirectory()
        self.addCleanup(cartella.cleanup)
        self.m = macchina_di_prova(cartella.name)
        self.addCleanup(self.m.udp_sock.close)
        self.m.stendi_provvedimento = Mock(side_effect=lambda codice, opinioni: {
            "testo": f"Proposta {codice} con {len(opinioni)} voci.", "basato_su": len(opinioni)})
        self.client = self.m.app.test_client()

    def test_indice_iniziale_anche_senza_opinioni(self):
        dati = self.client.get("/turno?indice=1").json
        self.assertEqual(dati["opinioni"], 0)
        self.assertEqual(dati["indice"], self.client.get("/articoli").json)
        self.assertEqual(set(dati["indice"]), {str(n) for n in range(1, 55)})
        self.assertTrue(all(a["titolo"] for a in dati["indice"].values()))
        self.assertNotIn("indice", self.client.get("/turno").json)
        self.m.stendi_provvedimento.assert_not_called()

    def test_articolo_vuoto_o_inesistente(self):
        for codice in ("0", "55", "abc", "34-bis"):
            self.assertEqual(self.client.get("/articolo/" + codice).status_code, 404)
        dati = self.client.get("/articolo/54").json
        self.assertEqual(dati["opinioni"], 0)
        self.assertIsNone(dati["provvedimento"])
        self.m.stendi_provvedimento.assert_not_called()

    def test_post_cache_riavvio_e_assegnazioni_multiple(self):
        m = self.m
        m.analizza_testo = Mock(side_effect=voce)
        m.scrivi_bozza = Mock(return_value={"tipo": "bozza", "testo": "I libri sarebbero gratis."})
        risposta = self.client.post("/analizza", json={"testo": "Vorrei libri per tutti."})
        self.assertEqual((risposta.status_code, risposta.json["bozza"]["testo"]), (200, "I libri sarebbero gratis."))
        self.assertNotIn("bozza", m.contributi_archiviati[0])   # solo per lo schermo
        m.archivia_contributo(voce("Accesso alle cure.", 32))
        m.stendi_provvedimento.assert_not_called()
        prima = self.client.get("/articolo/34").json
        self.assertEqual(prima["basato_su"], 1)
        self.assertEqual(list(m.turno["provvisori"]), ["34"])
        m.contributi_archiviati.clear()
        m.carica_archivio()
        self.assertEqual(self.client.get("/articolo/34").json, prima)
        m.archivia_contributo(voce("Biblioteche.", 9))
        self.assertEqual(self.client.get("/articolo/34").json, prima)
        m.stendi_provvedimento.assert_called_once()
        seconda = voce("Libri e cure.")
        seconda.update(concetti=["libri", "cure"], assegnazioni=[
            {"articolo": "Art. 34", "nuovo_diritto": False, "indici_concetti": [0]},
            {"articolo": "Art. 32", "nuovo_diritto": False, "indici_concetti": [1]}])
        m.archivia_contributo(seconda)
        self.assertEqual(self.client.get("/articolo/34").json["basato_su"], 2)
        self.assertEqual(m.stendi_provvedimento.call_args.args[1][-1]["concetti"], ["libri"])
        self.assertEqual(self.client.get("/articolo/32").json["opinioni"], 2)
        self.assertEqual(m.stendi_provvedimento.call_args.args[1][-1]["concetti"], ["cure"])
        self.assertEqual(m.provvedimenti, {})
        m.nuovo_turno()
        self.assertIsNone(self.client.get("/articolo/34").json["provvedimento"])
        self.assertIsNone(m.provvedimento_precedente())

    def test_errore_non_sostituisce_il_testo_e_ritenta(self):
        m = self.m
        m.archivia_contributo(voce("Libri."))
        prima = self.client.get("/articolo/34").json
        m.archivia_contributo(voce("Trasporti."))
        m.archivia_contributo(voce("Salute.", 32))
        with patch.object(m, "stendi_provvedimento", side_effect=m.ModelloNonDisponibile()):
            dati = self.client.get("/articolo/34").json
            self.assertEqual((dati["opinioni"], dati["basato_su"], dati["aggiornato"]), (2, 1, False))
            self.assertEqual(dati["provvedimento"], prima["provvedimento"])
            dati = self.client.get("/articolo/32").json
            self.assertFalse(dati["aggiornato"])
            self.assertIsNone(dati["provvedimento"])
        self.assertEqual(self.client.get("/articolo/34").json["basato_su"], 2)

    def test_il_vincitore_riusa_solo_la_versione_aggiornata(self):
        m = self.m
        m.archivia_contributo(voce("Libri."))
        iniziale = self.client.get("/articolo/34").json
        self.assertEqual(m.genera_provvedimento("34")["testo"], iniziale["provvedimento"])
        m.stendi_provvedimento.assert_called_once()
        m.archivia_contributo(voce("Trasporti."))
        finale = m.genera_provvedimento("34")
        self.assertEqual(finale["basato_su"], 2)
        self.assertEqual(self.client.get("/articolo/34").json["provvedimento"], finale["testo"])
        self.assertEqual(m.stendi_provvedimento.call_count, 2)

    def test_una_voce_arrivata_durante_la_stesura_non_risulta_gia_inclusa(self):
        m = self.m
        m.archivia_contributo(voce("Libri."))

        def stendi(codice, opinioni):
            m.archivia_contributo(voce("Trasporti."))
            return {"testo": "Proposta.", "basato_su": len(opinioni)}

        with patch.object(m, "stendi_provvedimento", side_effect=stendi):
            dati = self.client.get("/articolo/34").json
            self.assertEqual((dati["opinioni"], dati["basato_su"], dati["aggiornato"]), (2, 1, False))
        self.assertTrue(self.client.get("/articolo/34").json["aggiornato"])
        m.stendi_provvedimento.assert_called_once()

    def test_richieste_concorrenti_e_turno_cambiato(self):
        m = self.m
        m.archivia_contributo(voce("Libri."))
        inizio, fine = threading.Event(), threading.Event()

        def stendi(codice, opinioni):
            inizio.set()
            self.assertTrue(fine.wait(3))
            return {"testo": "Proposta.", "basato_su": len(opinioni)}

        m.stendi_provvedimento.side_effect = stendi
        def apri():
            return m.app.test_client().get("/articolo/34")
        with ThreadPoolExecutor(2) as pool:
            prima = pool.submit(apri)
            self.assertTrue(inizio.wait(3))
            seconda = pool.submit(apri)
            fine.set()
            self.assertEqual(prima.result().json, seconda.result().json)
            m.stendi_provvedimento.assert_called_once()
            inizio.clear()
            fine.clear()
            m.archivia_contributo(voce("Scuola."))
            vecchia = pool.submit(apri)
            self.assertTrue(inizio.wait(3))
            m.nuovo_turno()
            fine.set()
            self.assertEqual(vecchia.result().status_code, 409)
            self.assertFalse(m.turno.get("provvisori"))

    def test_tutte_le_voci_anche_oltre_quindici_e_oltre_il_contesto(self):
        m = self.m
        voci = [voce(f"Richiesta {i}.") for i in range(25)]
        self.assertEqual(m.voci_per_stesura(voci), ["- " + c["testo"] for c in voci])
        blocchi = []
        def sintesi(sistema, richiesta, valida, temperatura):
            blocchi.append(richiesta)
            return valida({"sintesi": f"Gruppo {len(blocchi)}"})
        m.chiedi_al_modello = sintesi
        lunghe = [voce(c["testo"] + " lunga" * 200) for c in voci]
        righe = m.voci_per_stesura(lunghe)
        self.assertEqual("\n".join(blocchi), "\n".join("- " + c["testo"] for c in lunghe))
        self.assertEqual(len(righe), len(blocchi))
