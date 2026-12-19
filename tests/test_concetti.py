"""Dalla frase alla bozza con un modello finto: parole dette davvero, posizione della persona, articolo con un nesso."""
import json
import tempfile
import unittest
from unittest.mock import patch

from test_articolo import macchina_di_prova


def tema(*evidenze, oggetto="musei", tesi="Dice che i musei sono chiusi.", richiesta=None, titolo="musei chiusi"):
    return {"oggetto": oggetto, "evidenze": list(evidenze), "tesi": tesi, "richiesta": richiesta, "titolo": titolo}


def lettura(*temi):
    return {"offensivo": False, "temi": list(temi)}


class Modello:
    """Risposte per istruzione: un valore fisso, oppure una lista da usare in ordine. Un'eccezione si solleva."""
    BASE = {"COMPRENSIBILE": {"comprensibile": True}, "SENSO": {"passaggio": "", "esito": "coerente"}, "VICINI": {"materia": "cultura", "articoli": [9, 33]},
            "SCELTA": {"articolo": 9}, "COMMA": {"comma": 1, "motivo": "L'articolo impegna la Repubblica a promuovere la cultura.", "questione": "pubblica"},
            "VICINO": {"articolo": 9}, "TITOLO": {"titolo": "musei chiusi"}, "OFFESA": {"insulta": False},
            "DIREZIONE": {"conseguenza": "i musei aprirebbero", "direzione": "stessa"}, "ESCLUSIONE": {"esclude": False},
            "BOZZA": {"regola": "Una legge obbligherebbe i Comuni a tenere aperti i musei pubblici, con controlli ogni anno.",
                      "effetto": "I musei resterebbero aperti anche la domenica."}}

    def __init__(self, m, **risposte):
        self.nomi = {v: k.removeprefix("ISTRUZIONI_") for k, v in vars(m).items() if k.startswith("ISTRUZIONI_")}
        self.risposte = {**self.BASE, **risposte}
        self.chiamate = []

    def chat(self, messages, **altro):
        nome, risposta = self.nomi[messages[0]["content"]], None
        self.chiamate.append((nome, messages[1]["content"]))
        risposta = self.risposte[nome]
        if isinstance(risposta, list):
            risposta = risposta.pop(0)
        if isinstance(risposta, Exception):
            raise risposta
        return {"message": {"content": json.dumps(risposta, ensure_ascii=False)}}

    def quante(self, nome):
        return sum(n == nome for n, _ in self.chiamate)


class PercorsoTest(unittest.TestCase):
    def setUp(self):
        cartella = tempfile.TemporaryDirectory()
        self.addCleanup(cartella.cleanup)
        self.m = macchina_di_prova(cartella.name)
        self.addCleanup(self.m.udp_sock.close)

    def modello(self, **risposte):
        self.m.ollama_client = self.m.ollama_bozza = Modello(self.m, **risposte)
        return self.m.ollama_client

    def analizza(self, testo, bozza=False):
        """(contributo, tappe)"""
        voce = {"tappe": [], "motivi": {}, "aggiornato": 0}
        segnaposto = self.m._avanzamento_corrente.set(voce)
        try:
            contributo = self.m.analizza_testo(testo)
            if bozza:
                self.m.scrivi_bozza(contributo)
        finally:
            self.m._avanzamento_corrente.reset(segnaposto)
        return contributo, {t["tipo"]: t for t in voce["tappe"]}


class LetturaTest(PercorsoTest):
    def test_le_etichette_degli_altri_non_entrano_nella_richiesta(self):
        self.m.contributi_archiviati.append({"concetti": ["musei in ritardo"], "etichette": ["musei in ritardo"], "articolo": "Art. 9"})
        finto = self.modello(LETTURA=lettura(tema("I musei sono chiusi")))
        self.m.leggi_temi("I musei sono chiusi.")
        self.assertNotIn("ritardo", " ".join(r for _, r in finto.chiamate))

    def test_un_titolo_uguale_a_un_esempio_non_scarta_un_tema_autentico(self):
        self.assertIn('"titolo": "Piscina chiusa da due anni"', self.m.ISTRUZIONI_LETTURA)
        self.modello(LETTURA=lettura(tema("La piscina è chiusa da due anni", oggetto="piscina", tesi="Dice che la piscina è chiusa da due anni.",
                                          titolo="Piscina chiusa da due anni")))
        temi, _ = self.m.leggi_temi("La piscina è chiusa da due anni.")
        self.assertEqual(temi[0]["titolo"], "piscina chiusa da due anni")

    def test_a_schermo_vanno_le_parole_della_persona_e_nell_elenco_il_titolo(self):
        self.modello(LETTURA=lettura(tema("musei sono pieni di buche", titolo="Musei in ottime condizioni")), TITOLO={"titolo": "musei splendidi"})
        contributo, tappe = self.analizza("I musei sono pieni di buche e nessuno li ripara.")
        self.assertEqual(tappe["concetti"]["concetti"], ["I musei sono pieni di buche"])
        self.assertNotIn("splendidi", json.dumps(tappe, ensure_ascii=False))
        self.assertEqual(contributo["etichette"], ["musei"])   # due sintesi con parole mai dette: resta la cosa di cui parla
        self.assertEqual(contributo["temi"][0]["tesi"], "Dice che i musei sono chiusi.")

    def test_una_sola_rilettura_che_dice_che_cosa_manca(self):
        testo = "Quando piove il museo si allaga, ci vorrebbero più tombini."
        finto = self.modello(LETTURA=[lettura(tema("il museo si allaga", oggetto="museo", tesi="Dice che il museo si allaga.")),
                                      lettura(tema("il museo si allaga", "ci vorrebbero più tombini", oggetto="museo", richiesta="Mettere più tombini",
                                                   tesi="Dice che il museo si allaga e vorrebbe più tombini."))])
        temi, _ = self.m.leggi_temi(testo)
        self.assertIn("ci vorrebbero più tombini", finto.chiamate[1][1].split("ATTENZIONE")[1])
        self.assertEqual(temi[0]["passaggi"], ["il museo si allaga", "ci vorrebbero più tombini"])
        self.assertEqual(finto.quante("LETTURA"), 2)

    def test_due_temi_nello_stesso_pezzo_restano_due(self):
        testo = "Servono più musei e più treni."
        doppia = lettura(tema(testo.rstrip("."), tesi="Vuole più musei.", richiesta="Più musei", titolo="Più musei"),
                         tema(testo.rstrip("."), oggetto="treni", tesi="Vuole più treni.", richiesta="Più treni", titolo="Più treni"))
        finto = self.modello(LETTURA=doppia, TITOLO=[{"titolo": "più musei"}, {"titolo": "più treni"}],
                             SCELTA=[{"articolo": 9}, {"articolo": 16}], VICINI={"materia": "", "articoli": [9, 16]})
        contributo, tappe = self.analizza(testo)
        self.assertEqual(finto.quante("LETTURA"), 2)   # si chiede una volta di separarli
        self.assertEqual(tappe["concetti"]["concetti"], ["Servono più musei e più treni"])
        self.assertEqual([(t["titolo"], t["articolo"], t["indici_concetti"]) for t in contributo["temi"]],
                         [("più musei", "Art. 9", [0]), ("più treni", "Art. 16", [0])])
        self.m.archivia_contributo(contributo)
        self.assertEqual(self.m.voci_turno()[0]["temi"], [{"tema": "più musei", "articolo": "9"}, {"tema": "più treni", "articolo": "16"}])

    def test_niente_temi_doppi_e_niente_pezzi_ripetuti(self):
        stesso = tema("I musei sono chiusi")
        self.modello(LETTURA=lettura(stesso, stesso))
        contributo, tappe = self.analizza("I musei sono chiusi e nessuno fa niente.")
        self.assertEqual((len(contributo["temi"]), tappe["concetti"]["concetti"]), (1, ["I musei sono chiusi"]))
        self.modello(LETTURA=lettura(tema("vorrei più teatri", oggetto="teatri", tesi="Vuole più teatri."),
                                     tema("vorrei più cinema", oggetto="cinema in centro", tesi="Vuole più cinema.")))
        contributo, tappe = self.analizza("In centro vorrei più teatri e vorrei più cinema.")
        mostrati = tappe["concetti"]["concetti"]
        self.assertFalse([p for p in mostrati for q in mostrati if p != q and p in q])
        self.assertEqual(len(contributo["temi"]), 2)

    def test_se_il_modello_non_sa_copiare_si_mostra_la_frase_intera(self):
        self.modello(LETTURA=lettura(tema("parole che nessuno ha detto mai")))
        temi, _ = self.m.leggi_temi("I musei sono chiusi. Nessuno li apre.")
        self.assertEqual((temi[0]["passaggi"], temi[0]["tesi"]), (["I musei sono chiusi", "Nessuno li apre"], None))
        self.modello(LETTURA=lettura())
        self.assertEqual(self.m.leggi_temi("I musei sono chiusi."), ([], False))   # nessun tema: non è un'opinione

    def test_una_tesi_che_tradisce_chi_parla_non_si_usa(self):
        testo = "Mio zio dice che i musei andrebbero chiusi. Io la penso al contrario."
        giusta = "Non vuole che i musei siano chiusi."
        for tesi, atteso in (("Vuole che i musei siano chiusi.", None), (giusta, giusta)):
            with self.subTest(tesi=tesi):
                finto = self.modello(LETTURA=lettura(tema("Mio zio dice che i musei andrebbero chiusi", "Io la penso al contrario", tesi=tesi,
                                                          titolo="Chiudere i musei")))
                temi, _ = self.m.leggi_temi(testo)
                self.assertEqual(temi[0]["tesi"], atteso)
                self.assertEqual(temi[0]["passaggi"], ["Mio zio dice che i musei andrebbero chiusi", "Io la penso al contrario"])
                self.assertEqual(temi[0]["titolo"], "musei")   # "chiudere i musei" direbbe il contrario
                self.assertEqual(finto.quante("SENSO"), 0)      # qui la negazione si vede senza chiederla al modello

    def test_il_secondo_giudizio_serve_solo_con_un_rischio(self):
        finto = self.modello(LETTURA=lettura(tema("I musei sono chiusi")))
        self.m.leggi_temi("I musei sono chiusi.")
        self.assertEqual(finto.quante("SENSO"), 0)
        finto = self.modello(LETTURA=lettura(tema("Vieterei i musei", "li terrei aperti", tesi="Vuole vietare i musei.")),
                             SENSO={"passaggio": "li terrei aperti", "esito": "contraddetto"})
        temi, _ = self.m.leggi_temi("Vieterei i musei, anzi no, li terrei aperti.")
        self.assertIsNone(temi[0]["tesi"])
        self.assertIn("li terrei aperti", [r for n, r in finto.chiamate if n == "LETTURA"][1])

    def test_una_richiesta_mai_detta_si_scarta(self):
        for testo, richiesta, attesa in (("I musei sono così cari che rinuncio.", "Non rinunciare ai musei", None),
                                         ("Vorrei musei gratis.", "Rendere gratis i musei", "Rendere gratis i musei"),
                                         ("Ci vuole un museo nuovo.", None, "Ci vuole un museo nuovo"),         # non riconosciuta: le parole dette
                                         ("Non so se ci vuole un museo nuovo.", None, None),
                                         ("Chi ne ha bisogno non trova un museo.", None, None)):                 # "bisogno" non è "bisogna"
            self.modello(LETTURA=lettura(tema(testo.rstrip("."), tesi="Parla dei musei.", richiesta=richiesta)))
            self.assertEqual(self.m.leggi_temi(testo)[0][0]["richiesta"], attesa)

    def test_titoli_che_si_possono_mostrare(self):
        m = self.m
        for titolo, testo, tesi, atteso in (
            ("No al divieto di sciopero", "Non voglio vietare gli scioperi", "Non vuole vietare gli scioperi.", "no al divieto di sciopero"),
            ("Vietare gli scioperi", "Non voglio vietare gli scioperi", "Non vuole vietare gli scioperi.", ""),       # il contrario
            ("No ai prestiti senza garante", "Il prestito non te lo danno senza garante", "Dice che non danno prestiti senza garante.", ""),
            ("Sì ai musei gratis", "I musei gratis sono pieni", "Dice che i musei gratis sono pieni.", ""),            # un favore mai detto
            ("Musei inutili", "I musei sono lontani", "Dice che i musei sono lontani.", ""),                           # un giudizio mai detto
            ("Più custodi", "Non so se servano più custodi", "È indeciso sui custodi.", ""),                          # una richiesta mai fatta
            ("Dubbi sui custodi", "Non so se servano più custodi", "È indeciso sui custodi.", "dubbi sui custodi"),
            ("Voglio i musei aperti", "Voglio i musei aperti", "Vuole i musei aperti.", ""),
            ("Iscrizione al sindacato impedita", "Mi impediscono di iscrivermi al sindacato", "Dice che gli impediscono di iscriversi.", "iscrizione al sindacato impedita"),
            ("Aspettativa per una visita", "Aspetto da mesi una visita", "Dice che aspetta una visita.", "attesa per una visita"),
            ("Musei chiudono un anno", "I teatri chiudono un anno e i musei no", "Dice che i teatri chiudono.", ""),                  # un altro soggetto
            ("Musei che chiudono", "I musei chiudono presto", "Dice che i musei chiudono presto.", "musei che chiudono"),
            ("Musei accessibili a tutti", "Non tutti riescono a entrare nei musei", "Dice che non tutti riescono a entrare nei musei.", ""),   # suona al contrario
            ("musei in衰退", "I musei sono in declino", "Dice che i musei sono in declino.", ""),
        ):
            with self.subTest(titolo=titolo, testo=testo):
                self.assertEqual(m.titolo_leggibile(titolo, testo, [testo], tesi), atteso)

    def test_un_azione_rifiutata_non_diventa_il_titolo(self):
        self.modello(LETTURA=lettura(tema("Chiudere i musei no", oggetto="chiudere i musei", tesi="Non vuole chiudere i musei.", titolo="Chiudere i musei")),
                     TITOLO={"titolo": "chiudere i musei"})
        contributo, _ = self.analizza("Chiudere i musei no, sono già pochi.")
        self.assertNotIn("chiudere", contributo["etichette"][0])

    def test_senza_una_tesi_verificata_il_titolo_resta_neutro(self):
        self.modello(LETTURA=lettura(tema("Chiuderei i musei", oggetto="musei", tesi="Vuole chiudere i musei.", titolo="Musei chiusi")),
                     SENSO={"passaggio": "basta un orario ridotto", "esito": "contraddetto"})
        contributo, _ = self.analizza("Chiuderei i musei, anzi no, basta un orario ridotto.")
        self.assertEqual((contributo["etichette"][0], contributo["temi"][0]["tesi"]), ("musei", None))

    def test_offesa_senza_secondo_giudizio(self):
        self.modello(LETTURA={"offensivo": True, "temi": []}, OFFESA=ConnectionError("spento"))
        with self.assertRaises(self.m.ModelloNonDisponibile):
            self.m.leggi_temi("I musei sono chiusi.")
        risposta = self.m.app.test_client().post("/analizza", json={"testo": "I musei sono chiusi."})
        self.assertEqual(risposta.status_code, 503)   # un servizio spento, non un'accusa
        self.assertEqual(self.m.contributi_archiviati, [])


class SceltaTest(PercorsoTest):
    UNO = {"titolo": "musei chiusi", "oggetto": "musei", "passaggi": ["I musei sono chiusi"], "tesi": "Dice che i musei sono chiusi."}

    def scegli(self, testo="I musei sono chiusi."):
        return self.m.scegli_articolo_tema(testo, self.UNO, self.m.articoli_vicini(testo, self.UNO))

    def test_articolo_e_comma_si_verificano(self):
        self.modello(COMMA={"comma": 3, "motivo": "", "questione": "pubblica"})
        self.assertEqual(self.scegli(), {"articolo": 9, "comma": 3, "nesso": True})
        self.modello(COMMA={"comma": 40, "motivo": "", "questione": "pubblica"})
        self.assertEqual(self.scegli()["comma"], None)
        for ambiguo in ("9 o forse 33", "16a", None, "", 0, 55):
            self.assertIsNone(self.m.numero_articolo_valido(ambiguo))
        for chiaro in (9, "9", "Art. 9", "Articolo 9", "art 9."):
            self.assertEqual(self.m.numero_articolo_valido(chiaro), 9)

    def test_nessuno_va_bene_si_allarga_una_volta_senza_promuovere_un_alternativa(self):
        finto = self.modello(VICINI=[{"materia": "cultura", "articoli": [16, 37]}, {"materia": "cultura", "articoli": [9, 33]}],
                             SCELTA=[{"articolo": 0}, {"articolo": 9}])
        self.assertEqual(self.scegli()["articolo"], 9)
        secondo = [r for n, r in finto.chiamate if n == "VICINI"][1]
        self.assertIn("Già letti, non parlano di questo: 16, 37", secondo)
        self.assertEqual((finto.quante("SCELTA"), finto.quante("COMMA"), finto.quante("VICINO")), (2, 1, 0))

    def test_l_ultimo_ripiego_parte_dalle_parole_dette(self):
        finto = self.modello(SCELTA={"articolo": 0})
        tema_ = {"titolo": "affitti", "passaggi": ["Gli affitti salgono"], "tesi": "Dice che gli affitti salgono."}
        self.assertEqual(self.m.scegli_articolo_tema("Gli affitti salgono.", tema_, [9]), {"articolo": 47, "comma": None, "nesso": False})
        self.assertEqual(finto.quante("VICINO"), 0)   # "affitti" è fra gli argomenti del 47: non serve chiederlo
        self.assertIsNone(self.m.articolo_nominato("Il gelato si scioglie."))

    def test_nessun_nesso_e_uno_stato_a_se(self):
        niente = {"articolo": 0}
        gusto = {"comma": 1, "motivo": "L'articolo tutela la cultura.", "questione": "gusto"}
        client = self.m.app.test_client()
        self.modello(LETTURA=lettura(tema("I musei sono chiusi")), SCELTA=niente)
        self.assertEqual(self.scegli(), {"articolo": 9, "comma": None, "nesso": False})   # spento: il meno lontano, dichiarato tale
        contributo, tappe = self.analizza("I musei sono chiusi.", bozza=True)
        self.assertTrue(tappe["bozza"]["ipotesi"])   # la proposta c'è comunque, dichiarata come ipotesi
        self.assertFalse(contributo["temi"][0]["nesso"])
        self.modello(COMMA=gusto)
        self.assertEqual(self.scegli(), {"articolo": 9, "comma": 1, "nesso": False})      # un gusto personale non diventa una legge
        self.modello(LETTURA=lettura(tema("I musei sono chiusi")), SCELTA=niente)
        with patch.object(self.m, "NESSUN_NESSO", True):
            self.assertIsNone(self.scegli())
            risposta = client.post("/analizza", json={"testo": "I musei sono chiusi."})
        self.assertEqual(risposta.status_code, 422)
        self.assertIn("nessun articolo", risposta.json["errore"])
        self.assertEqual(self.m.contributi_archiviati, [])

    def test_senza_l_oggetto_si_chiede_invece_di_indovinare(self):
        finto = self.modello()
        risposta = self.m.app.test_client().post("/analizza", json={"testo": "Non è giusto, secondo me dovrebbero cambiarlo."})
        self.assertEqual(risposta.status_code, 422)
        self.assertIn("di che cosa parli", risposta.json["errore"])
        self.assertEqual([n for n, _ in finto.chiamate], ["COMPRENSIBILE"])
        self.assertEqual(self.m.contributi_archiviati, [])

    def test_quanti_temi_ci_sono_lo_dice_la_lettura_non_l_articolo(self):
        testo = "I musei sono chiusi e vorrei più biblioteche."
        due = lettura(tema("I musei sono chiusi"), tema("vorrei più biblioteche", oggetto="biblioteche", tesi="Vuole più biblioteche.", richiesta="Più biblioteche",
                                                         titolo="Più biblioteche"))
        finto = self.modello(LETTURA=due)
        contributo, _ = self.analizza(testo)
        self.assertEqual([t["indici_concetti"] for t in contributo["temi"]], [[0], [1]])
        self.assertEqual([(a["articolo"], a["indici_concetti"]) for a in contributo["assegnazioni"]], [("Art. 9", [0, 1])])   # un pallino solo
        for nome, richiesta in finto.chiamate:
            if nome in ("VICINI", "SCELTA", "COMMA"):
                self.assertIn(testo, richiesta)   # ogni tema si colloca con la frase intera davanti

    def test_l_archivio_di_prima_si_legge_ancora(self):
        vecchia = {"id": 1, "testo": "Musei.", "concetti": ["Musei"], "etichette": ["musei"], "articolo": "Art. 9", "titolo_articolo": "", "tema": "", "modifica_proposta": "",
                   "intensita": 1, "lunghezza": 1, "orario": ""}
        nuova = {**vecchia, "id": 2, "temi": [{"titolo": "musei", "tesi": "Parla di musei.", "richiesta": None, "articolo": "Art. 9", "comma": 1, "nesso": True, "indici_concetti": [0]}]}
        with open(self.m.ARCHIVIO_FILE, "w", encoding="utf-8") as f:
            f.writelines(json.dumps(c) + "\n" for c in (vecchia, nuova))
        self.m.contributi_archiviati.clear()
        self.m.carica_archivio()
        prima, dopo = self.m.contributi_archiviati
        self.assertNotIn("temi", prima)
        self.assertEqual(dopo["temi"], nuova["temi"])
        # le proposte già salvate restano valide: l'impronta delle opinioni vecchie è quella di sempre
        import hashlib
        atteso = hashlib.sha256(json.dumps([(1, "Musei.", ["Musei"], ["musei"])], ensure_ascii=False).encode()).hexdigest()
        self.assertEqual(self.m.versione_opinioni([prima]), atteso)
        self.assertNotEqual(self.m.versione_opinioni([dopo]), atteso)


class BozzaTest(PercorsoTest):
    def test_chi_non_chiede_una_soluzione_legge_un_ipotesi(self):
        self.modello(LETTURA=lettura(tema("I musei sono chiusi")))
        _, tappe = self.analizza("I musei sono chiusi.", bozza=True)
        self.assertEqual((tappe["bozza"]["ipotesi"], tappe["bozza"]["nota"]), (True, self.m.NOTA_IPOTESI))
        self.modello(LETTURA=lettura(tema("Vorrei i musei aperti", tesi="Vuole i musei aperti.", richiesta="Aprire i musei")))
        _, tappe = self.analizza("Vorrei i musei aperti.", bozza=True)
        self.assertEqual((tappe["bozza"]["ipotesi"], tappe["bozza"]["nota"]), (False, self.m.NOTA_RICHIESTA))

    def test_a_chi_e_indeciso_si_propone_come_decidere(self):
        dubbio = lettura(tema("non so se servano più musei", tesi="È indeciso se servano più musei."))
        consulta = {"regola": "Una legge obbligherebbe i Comuni a pubblicare i dati sui musei e a sentire i cittadini.",
                    "effetto": "Prima di aprire altri musei ci sarebbe una consultazione."}
        finto = self.modello(LETTURA=dubbio, BOZZA=[self.m_bozza(), consulta])
        contributo, tappe = self.analizza("Sinceramente non so se servano più musei.", bozza=True)
        self.assertTrue(contributo["temi"][0]["incerta"])
        self.assertEqual(tappe["bozza"]["testo"], consulta["effetto"])
        self.assertEqual((finto.quante("BOZZA"), finto.quante("DIREZIONE")), (2, 0))
        self.assertIn("sceglie al posto di chi è indeciso", [r for n, r in finto.chiamate if n == "BOZZA"][1])

    def test_con_due_temi_si_nominano_solo_gli_articoli_toccati(self):
        stessa, altra = {"conseguenza": "musei aperti", "direzione": "stessa"}, {"conseguenza": "niente", "direzione": "altra"}
        due = lettura(tema("I musei sono chiusi"), tema("vorrei più treni", oggetto="treni", tesi="Vuole più treni.", richiesta="Più treni", titolo="Più treni"))
        self.modello(LETTURA=due, SCELTA=[{"articolo": 9}, {"articolo": 16}],
                     VICINI=[{"materia": "cultura", "articoli": [9, 33]}, {"materia": "trasporti", "articoli": [16, 43]}], DIREZIONE=[stessa, altra])
        contributo, tappe = self.analizza("I musei sono chiusi e vorrei più treni.", bozza=True)
        self.assertEqual([a["articolo"] for a in contributo["assegnazioni"]], ["Art. 9", "Art. 16"])
        self.assertEqual((tappe["bozza"]["codici"], tappe["bozza"]["ipotesi"]), (["9"], True))   # la richiesta era sull'altro tema

    def test_una_proposta_contro_chi_parla_non_si_mostra(self):
        """Il modello segue volentieri il testo dell'articolo, anche quando la persona lo contesta."""
        finto = self.modello(LETTURA=lettura(tema("Non è giusto che i musei siano chiusi", tesi="Trova ingiusto che i musei siano chiusi.")),
                             DIREZIONE={"conseguenza": "i musei sarebbero chiusi", "direzione": "stessa"})
        _, tappe = self.analizza("Non è giusto che i musei siano chiusi.", bozza=True)
        self.assertEqual((tappe["bozza"]["testo"], tappe["bozza"]["nota"]), ("Non dovrebbe succedere che i musei siano chiusi.", self.m.NOTA_IPOTESI))
        self.assertEqual((finto.quante("BOZZA"), finto.quante("ESCLUSIONE")), (1, 1))
        self.assertIn("La misura NON deve far succedere questo: i musei siano chiusi", finto.chiamate[-3][1])
        # senza un rifiuto certo il modello riprova, con il motivo e senza il testo dell'articolo che lo ha portato fuori strada
        finto = self.modello(LETTURA=lettura(tema("I musei sono chiusi")), DIREZIONE={"conseguenza": "chiusi", "direzione": "opposta"})
        _, tappe = self.analizza("I musei sono chiusi.", bozza=True)
        prima, seconda, _ = [r for n, r in finto.chiamate if n == "BOZZA"]
        self.assertEqual(("Testo vigente" in prima, "Testo vigente" in seconda), (True, False))
        self.assertIn("va contro chi ha parlato", seconda)
        self.assertEqual((tappe["bozza"]["nota"], tappe["bozza"]["codici"]), (self.m.NOTA_RISERVA, ["9"]))
        self.assertIn("«musei chiusi»", tappe["bozza"]["testo"])
        # la cosa rifiutata si vede dalle parole, anche se la frase continua con un limite: il modello non serve
        finto = self.modello()
        self.assertIn("va contro", self.m.bozza_contraria("Trova ingiusto che chi guadagna di più paghi più tasse.",
                                                          "Chi guadagna di più pagherebbe più tasse, ma non oltre il 45%. Una legge lo fisserebbe."))
        self.assertEqual(finto.chiamate, [])

    @staticmethod
    def m_bozza():
        return dict(Modello.BASE["BOZZA"])

    def test_ogni_opinione_mostra_una_proposta_anche_se_tutto_va_storto(self):
        """La regola dell'installazione: nessun guasto, rifiuto o controllo lascia chi ha parlato senza la sua modifica."""
        spento, male = RuntimeError("Ollama spento"), {"regola": "", "effetto": "Boh?"}
        for nome, risposte in {
            "modello spento": {"BOZZA": spento}, "risposte inutilizzabili": {"BOZZA": male}, "campi vuoti": {"BOZZA": {"regola": "", "effetto": ""}},
            "formato sbagliato": {"BOZZA": ["niente"] * 3}, "sempre contraria": {"DIREZIONE": {"conseguenza": "chiusi", "direzione": "opposta"}},
            "parla d'altro": {"DIREZIONE": {"conseguenza": "niente", "direzione": "altra"}}, "direzione spenta": {"DIREZIONE": spento},
            "sempre esclusa": {"ESCLUSIONE": {"esclude": True}}, "esclusione spenta": {"ESCLUSIONE": spento},
        }.items():
            with self.subTest(nome):
                self.modello(LETTURA=lettura(tema("I musei sono chiusi")), **risposte)
                _, tappe = self.analizza("I musei sono chiusi.", bozza=True)
                bozza = tappe["bozza"]
                self.assertTrue(bozza["testo"] and bozza["regola"] and bozza["nota"])
                self.assertEqual(bozza["codici"], ["9"])
        self.modello(LETTURA=lettura(tema("I musei sono chiusi")))
        with patch.object(self.m, "proponi_bozza", side_effect=KeyError("imprevisto")):
            self.assertIn("bozza", self.analizza("I musei sono chiusi.", bozza=True)[1])
        with patch.object(self.m, "BOZZA_ENTRO", -1):   # tempo scaduto prima dei controlli: non si mostra una proposta non verificata
            self.assertEqual(self.analizza("I musei sono chiusi.", bozza=True)[1]["bozza"]["nota"], self.m.NOTA_RISERVA)
        vecchio = {"testo": "I musei sono chiusi.", "articolo": "Art. 9", "titolo_articolo": "Cultura", "concetti": ["musei chiusi"]}
        self.assertEqual(self.m.scrivi_bozza(vecchio)["codici"], ["9"])   # un'opinione senza il campo temi

    def test_la_proposta_arriva_anche_nella_risposta(self):
        self.modello(LETTURA=lettura(tema("I musei sono chiusi")), BOZZA=RuntimeError("Ollama spento"))
        risposta = self.m.app.test_client().post("/analizza", json={"testo": "I musei sono chiusi."})
        self.assertEqual((risposta.status_code, risposta.json["bozza"]["tipo"]), (200, "bozza"))
        self.assertTrue(risposta.json["bozza"]["testo"])
        self.assertNotIn("bozza", self.m.contributi_archiviati[0])

    def test_chi_si_lamenta_non_vuole_la_cosa_di_cui_si_lamenta(self):
        """19 dicembre: «lo stipendio dei politici è troppo elevato» era letto come se lo volesse elevato, e la proposta spariva."""
        finto = self.modello(LETTURA=lettura(tema("I musei sono troppo cari", tesi="Dice che i musei sono troppo cari.", richiesta="Abbassare i prezzi")))
        self.analizza("I musei sono troppo cari, bisogna abbassare i prezzi.", bozza=True)
        self.assertIn("Dice che i musei sono troppo cari. Chiede: ", next(r for n, r in finto.chiamate if n == "DIREZIONE"))

    def test_una_richiesta_che_esclude_diventa_una_misura_per_tutti(self):
        finto = self.modello(LETTURA=lettura(tema("I musei sono chiusi")), BOZZA=[{"regola": "", "effetto": ""}, self.m_bozza()],
                             DIREZIONE={"conseguenza": "aperti a tutti", "direzione": "opposta"})
        _, tappe = self.analizza("I musei sono chiusi.", bozza=True)
        self.assertEqual((tappe["bozza"]["testo"], tappe["bozza"]["nota"]), (self.m_bozza()["effetto"], self.m.NOTA_PER_TUTTI))
        self.assertIn("TUTTE le persone", [r for n, r in finto.chiamate if n == "BOZZA"][1])
        self.assertEqual(finto.quante("ESCLUSIONE"), 1)   # anche la versione riscritta passa dal controllo


class StesuraTest(PercorsoTest):
    """La proposta di fine turno."""
    STESURA = {"intervento": "Aggiungere in fine un comma", "testo": "I musei pubblici restano aperti nei termini stabiliti dalla legge.", "sintesi": "Musei aperti.",
               "titolo": "Apertura dei musei"}

    def voce(self, i, testo, tesi, articoli=("Art. 9",), concetti=None):
        concetti = concetti or [testo]
        return {"id": i, "testo": testo, "articolo": articoli[0], "titolo_articolo": "", "concetti": concetti, "etichette": ["musei"] * len(concetti),
                "assegnazioni": [{"articolo": a, "titolo_articolo": "", "nuovo_diritto": False, "indici_concetti": [n]} for n, a in enumerate(articoli)],
                "temi": [{"titolo": "musei", "tesi": tesi, "richiesta": None, "articolo": a, "comma": 1, "nesso": True, "indici_concetti": [n]} for n, a in enumerate(articoli)]}

    def test_una_correzione_in_fondo_arriva_alla_stesura(self):
        testo = "Vieterei i cortei e i musei la notte. Anzi no, i musei li lascerei aperti."
        opinione = self.voce(1, testo, "Vuole i musei aperti la notte.", ("Art. 17", "Art. 9"), ["Vieterei i cortei", "i musei la notte"])
        voce, = self.m.voci_per_stesura(self.m.opinioni_per_articolo([opinione], "9"))
        self.assertIn(testo, voce)
        self.assertIn("su questo articolo: i musei la notte", voce)
        self.assertIn("chiede: nessuna soluzione precisa", voce)
        self.assertNotIn("Vieterei i cortei", voce.split("[")[1])

    def test_cifre_e_categorie_mai_nominate_si_scartano(self):
        inventa = {**self.STESURA, "testo": "I musei pubblici restano aperti agli italiani almeno 30 giorni al mese."}
        finto = self.modello(PROVVEDIMENTO=[inventa, self.STESURA], COERENZA={"rapporti": ["favore"], "dannosa": False, "motivo": ""})
        esito = self.m.stendi_provvedimento("9", [self.voce(1, "I musei sono chiusi.", "Dice che i musei sono chiusi.")])
        self.assertEqual(esito["testo"], self.STESURA["testo"])
        correzione = [r for n, r in finto.chiamate if n == "PROVVEDIMENTO"][1]
        self.assertIn("(30)", correzione)
        self.assertIn("italiani", correzione)

    def test_parlare_dello_stesso_tema_non_vuol_dire_essere_d_accordo(self):
        voci = [self.voce(1, "Chiudete i musei.", "Vuole chiudere i musei."), self.voce(2, "Non chiudete i musei.", "Non vuole chiudere i musei."),
                self.voce(3, "I musei restino aperti.", "Non vuole chiudere i musei.")]
        conflitto = {"rapporti": ["contro", "favore", "altro"], "dannosa": False, "motivo": ""}
        contro, favore = {"conseguenza": "musei aperti", "direzione": "opposta"}, {"conseguenza": "musei aperti", "direzione": "stessa"}
        finto = self.modello(PROVVEDIMENTO=self.STESURA, COERENZA=conflitto, DIREZIONE=[favore, contro])
        esito = self.m.stendi_provvedimento("9", voci)
        self.assertEqual((esito["basato_su"], esito["contrarie"]), (3, 1))
        richiesta = finto.chiamate[0][1]
        self.assertIn("non quante sono d'accordo): musei (3)", richiesta)
        # alla pari la direzione non c'è: nessuna proposta, e l'esito si ricorda finché non arriva un'altra voce
        finto = self.modello(PROVVEDIMENTO=self.STESURA, COERENZA={**conflitto, "rapporti": ["contro", "favore"]}, DIREZIONE=[contro, favore] * 2)
        self.m.nuovo_turno()
        self.m.contributi_archiviati[:] = voci[:2]
        for _ in range(2):
            dati = self.m.app.test_client().get("/articolo/9").json
            self.assertEqual((dati["opposte"], dati["provvedimento"], dati["opinioni"]), (True, None, 2))
        self.assertEqual(finto.quante("PROVVEDIMENTO"), 2)
        self.assertEqual(self.m.app.test_client().post("/provvedimento/9").status_code, 409)
        self.assertEqual(finto.quante("PROVVEDIMENTO"), 2)


if __name__ == "__main__":
    unittest.main()
