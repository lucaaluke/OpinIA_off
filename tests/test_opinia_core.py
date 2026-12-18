import unittest
from unittest.mock import patch

from opinia_core import (aggiunta_come_comma, difetti_modifica, formula_generica, indirizzo_loopback, opinioni_per_articolo, parole_ricopiate, passaggio_fedele,
                         cifre, pulisci_bozza, pulisci_motivo, scegli_vincitore, separa_materie_distinte, solo_una_parola_ripetuta)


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


class PassaggioFedeleTest(unittest.TestCase):
    """Le parole chiave a schermo sono della persona: il taglio non ne cambia il senso."""

    def prova(self, casi):
        for testo, tratto, atteso in casi:
            with self.subTest(tratto=tratto):
                self.assertEqual(passaggio_fedele(tratto, testo), atteso)
                self.assertIn(atteso, testo)

    def test_la_negazione_resta_nel_passaggio(self):
        self.prova([
            ("Noi giovani non possiamo comprare casa.", "possiamo comprare casa", "non possiamo comprare casa"),
            ("Qui non c'è più il medico di base.", "medico di base", "non c'è più il medico di base"),
            ("Non mi hanno rinnovato il contratto.", "Non mi hanno rinnovato il contratto", "Non mi hanno rinnovato il contratto"),
            ("Lavoro senza contratto da anni.", "contratto da anni", "senza contratto da anni"),
            ("Chi non ha soldi per curarsi aspetta.", "soldi per curarsi", "Chi non ha soldi per curarsi"),
        ])

    def test_una_negazione_che_parla_d_altro_non_si_aggiunge(self):
        self.prova([
            ("Non va bene. I treni sono pieni.", "treni sono pieni", "I treni sono pieni"),
            ("Non è giusto che il miliardario paghi come me.", "miliardario paghi come me", "il miliardario paghi come me"),
            ("Non solo i treni sono in ritardo.", "treni sono in ritardo", "i treni sono in ritardo"),
        ])

    def test_le_parole_che_completano_il_senso_restano(self):
        self.prova([
            ("L'università costa troppo, tra tasse e libri.", "università costa troppo", "L'università costa troppo"),
            ("Una causa civile dura dieci anni, è assurdo.", "causa civile dura dieci anni", "Una causa civile dura dieci anni"),
            ("Al sud la sanità funziona peggio che al nord.", "Al sud la sanità funziona peggio", "Al sud la sanità funziona peggio"),
            ("In montagna se non hai la macchina sei isolato.", "se non hai la macchina sei isolato", "se non hai la macchina sei isolato"),
            ("Ci sono troppi sprechi nella spesa pubblica.", "sprechi nella spesa pubblica", "troppi sprechi nella spesa pubblica"),
        ])

    def test_le_parole_appese_si_tolgono(self):
        self.prova([
            ("Le strade sono piene di buche e nessuno le ripara.", "strade sono piene di buche e", "Le strade sono piene di buche"),
            ("Le tasse sono alte e gli affitti pure.", "e gli affitti pure", "gli affitti pure"),
            ("I costi dell'università sono alti.", "università sono alti", "università sono alti"),
        ])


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


class BozzaTest(unittest.TestCase):
    OPINIONE = "Per una visita dal cardiologo mi hanno dato appuntamento tra otto mesi"
    EFFETTO = "Una visita prescritta arriverebbe entro 60 giorni, non dopo mesi."
    REGOLA = ("Una legge fisserebbe tempi massimi per ogni visita: se l’azienda sanitaria non li rispetta, "
              "la visita si farebbe in una struttura convenzionata, senza costi in più.")

    def test_effetto_e_regola_si_mostrano_puliti(self):
        self.assertEqual(pulisci_bozza('  "una visita prescritta arriverebbe entro 60 giorni, non dopo mesi!"  ', self.REGOLA, self.OPINIONE),
                         {"effetto": self.EFFETTO, "regola": self.REGOLA})

    def test_l_apostrofo_diventa_tipografico(self):
        bozza = pulisci_bozza(self.EFFETTO, self.REGOLA.replace("’", "'"), self.OPINIONE)
        self.assertEqual(bozza["regola"], self.REGOLA)

    def test_le_cifre_sono_ammesse_come_parametri_della_regola(self):
        bozza = pulisci_bozza("Il tuo paese avrebbe un autobus almeno ogni ora, fino alle 22.",
                              "Le Regioni garantirebbero per legge un servizio minimo a ogni comune: chi non lo assicura perderebbe il contratto pubblico.")
        self.assertIsNotNone(bozza)

    def test_le_cifre_si_riconoscono_anche_in_lettere(self):
        self.assertEqual(cifre("Settecento euro per una stanza, da dieci anni, 3 volte"), {700, 10, 3})
        self.assertEqual(cifre("Se sei a casa, una volta"), set())

    def test_l_articolo_davanti_alla_s_impura_si_corregge(self):
        bozza = pulisci_bozza("Avresti un stipendio minimo garantito per legge.",
                              "Lo Stato fisserebbe un salario minimo orario valido in tutti i contratti, con controlli degli ispettori del lavoro.")
        self.assertEqual(bozza["effetto"], "Avresti uno stipendio minimo garantito per legge.")

    def test_proposte_da_non_mostrare(self):
        for effetto, regola in (
            (None, self.REGOLA), (self.EFFETTO, ""), ("Più visite.", self.REGOLA),
            (self.EFFETTO, "Le visite sarebbero più veloci per tutti quanti, senza attese inutili."),   # nessuno che la applica
            ("Oggi si aspetta in media otto mesi per una visita.", self.REGOLA),                         # un dato inventato
            (self.EFFETTO, "Secondo l'ISTAT servono più medici: lo Stato ne assumerebbe di più nelle aziende sanitarie."),
            (self.EFFETTO, "La legge 833/1978 verrebbe cambiata dallo Stato per fissare tempi massimi alle visite."),
            (self.EFFETTO, "L'articolo 32 obbligherebbe lo Stato a fissare tempi massimi per ogni tipo di visita."),
            ("Finalmente potresti stare tranquillo con le visite.", self.REGOLA),
            ("Le visite dal cardiologo arriveranno entro 60 giorni.", self.REGOLA),                       # una promessa al futuro
            (self.EFFETTO, "Un decreto ministeriale fisserebbe tempi massimi per le visite nelle aziende sanitarie."),
            (self.EFFETTO, "Lo Stato creerebbe un fondo di 500 milioni per pagare le visite nelle strutture convenzionate."),
            ("Le visite dal cardiologo arriverebbero al massimo entro 8 mesi.", self.REGOLA),          # la cifra del problema
            ("Le visite dal cardiologo arriverebbero al massimo entro otto mesi.", self.REGOLA),
            ("Vuoi visite entro 60 giorni?", self.REGOLA),
            (self.EFFETTO, "Lo Stato: per una visita dal cardiologo mi hanno dato appuntamento tra otto mesi, e basta."),
        ):
            self.assertIsNone(pulisci_bozza(effetto, regola, self.OPINIONE), (effetto, regola))


if __name__ == "__main__":
    unittest.main()
