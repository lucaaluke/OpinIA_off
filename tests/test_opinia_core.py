import unittest
from unittest.mock import patch

from opinia_core import (bozza_dal_rifiuto, bozza_di_riserva, finisce_la_lamentela, controlla_bozza, preferisce_per_origine, aggancia, aggiunta_come_comma, articoli_giusti, che_cosa_rifiuta, cose_inventate, difetti_modifica, formula_generica, indirizzo_loopback, opinioni_per_articolo, parole_ricopiate, passaggi_fedeli, passaggio_fedele,
                         cifre, pulisci_bozza, pulisci_motivo, scegli_vincitore, solo_una_parola_ripetuta, succede_proprio_quello)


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

    def test_ogni_articolo_riceve_solo_i_suoi_temi(self):
        contributo = {"id": 1, "testo": "Musei chiusi. Troppi cortei.", "articolo": "Art. 9", "concetti": ["Musei chiusi", "Troppi cortei"],
                      "assegnazioni": [{"articolo": "Art. 9", "indici_concetti": [0]}, {"articolo": "Art. 17", "indici_concetti": [1]}],
                      "temi": [{"tesi": "musei", "indici_concetti": [0]}, {"tesi": "cortei", "indici_concetti": [1]}]}
        for codice, tesi in (("9", "musei"), ("17", "cortei")):
            voce, = opinioni_per_articolo([contributo], codice)
            self.assertEqual([t["tesi"] for t in voce["temi"]], [tesi])

    def test_opinione_archiviata_con_un_solo_articolo(self):
        contributo = {"articolo": "Art. 32", "testo": "Attese in ospedale", "concetti": ["Attese"]}
        self.assertEqual(list(opinioni_per_articolo([contributo], "32")), [contributo])
        self.assertEqual(list(opinioni_per_articolo([contributo], "16")), [])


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
            ("Non trovo lavoro e gli affitti sono alti.", "affitti sono alti", "gli affitti sono alti"),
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

    def test_chi_regge_il_passaggio_resta_leggibile(self):
        """Un pezzo copiato bene può dire il contrario di quello che la persona sostiene."""
        self.prova([
            # il giudizio negato, vicino o lontano
            ("Non è giusto che il miliardario paghi come me.", "miliardario paghi come me", "Non è giusto che il miliardario paghi come me"),
            ("Non penso, per quanto se ne parli, che i musei vadano chiusi.", "i musei vadano chiusi",
             "Non penso, per quanto se ne parli, che i musei vadano chiusi"),
            ("Pioveva, c'era la fila, e non credo, con quello che pago, che sia giusto.", "sia giusto",
             "non credo, con quello che pago, che sia giusto"),
            ("Non ho intenzione di chiudere i musei.", "chiudere i musei", "Non ho intenzione di chiudere i musei"),
            # l'idea di un altro
            ("Mio zio dice che i musei andrebbero chiusi.", "i musei andrebbero chiusi", "Mio zio dice che i musei andrebbero chiusi"),
            ("Secondo mio zio i musei andrebbero chiusi, per me no.", "i musei andrebbero chiusi",
             "Secondo mio zio i musei andrebbero chiusi, per me no"),
            # il dubbio e i quantificatori
            ("Sui musei non so se servano più custodi o meno.", "servano più custodi", "Sui musei non so se servano più custodi o meno"),
            ("Non tutti i musei della zona hanno una rampa.", "musei della zona hanno una rampa", "Non tutti i musei della zona hanno una rampa"),
            ("Nel mio palazzo nessuno ha visto il museo.", "ha visto il museo", "nessuno ha visto il museo"),
        ])

    def test_un_opinione_dichiarata_non_allunga_il_passaggio(self):
        self.prova([
            ("Ehm, io penso che i musei non interessano più ai ragazzi.", "i musei non interessano più ai ragazzi",
             "i musei non interessano più ai ragazzi"),
            ("La mia opinione è che i musei costano troppo.", "i musei costano troppo", "i musei costano troppo"),
        ])

    def test_condizioni_e_avverbi_attaccati_non_si_perdono(self):
        self.prova([
            ("Il prestito non te lo danno senza un garante.", "Il prestito non te lo danno", "Il prestito non te lo danno senza un garante"),
            ("Vorrei la settimana corta, senza tagliare lo stipendio.", "Vorrei la settimana corta",
             "Vorrei la settimana corta, senza tagliare lo stipendio"),
            ("È il riposo che non mi danno mai.", "non mi danno", "È il riposo che non mi danno mai"),
            ("Aspettiamo due anni.", "Aspettiamo due", "Aspettiamo due anni"),
            ("I biglietti sono così cari che rinuncio ai musei.", "I biglietti sono così cari", "I biglietti sono così cari che rinuncio ai musei"),
            ("Non solo i musei sono chiusi, ma quando aprono costano troppo.", "Non solo i musei sono chiusi",
             "Non solo i musei sono chiusi, ma quando aprono costano troppo"),
        ])

    def test_chi_si_corregge_non_viene_fermato_alla_prima_versione(self):
        self.prova([
            ("io chiuderei i musei anzi no mi correggo li terrei aperti di notte", "chiuderei i musei",
             "chiuderei i musei anzi no mi correggo li terrei aperti di notte"),
            ("Vieterei i cortei. Anzi no, li lascerei liberi.", "Vieterei i cortei", "Vieterei i cortei. Anzi no, li lascerei liberi"),
        ])


class PassaggiFedeliTest(unittest.TestCase):
    def mostra(self, testo, *evidenze):
        return [testo[inizio:fine] for inizio, fine in passaggi_fedeli(evidenze, testo)]

    def test_si_mostra_il_testo_originale_anche_se_il_modello_lo_ritocca(self):
        testo = "L’università  costa TROPPO per i tremi e i libbri."
        self.assertEqual(self.mostra(testo, "l'università costa troppo"), ["L’università  costa TROPPO"])
        self.assertEqual([testo[a:b] for a, b in aggancia("i treni e i libri", testo)], ["i tremi e i libbri"])
        self.assertEqual(aggancia("parole mai dette da nessuno", testo), [])

    def test_le_stesse_parole_con_sensi_diversi(self):
        # chi si corregge intende l'ultima; altrimenti non si sceglie a caso
        self.assertEqual(self.mostra("Voglio votare, anzi non voglio votare.", "voglio votare"), ["non voglio votare"])
        with self.assertRaises(ValueError):
            self.mostra("Io voglio votare. Mia sorella invece non voglio votare dice.", "voglio votare")

    def test_quello_che_serve_a_capire_entra_nei_passaggi(self):
        testo = "Quando piove il parco si allaga, ci vorrebbero più tombini."
        self.assertEqual([testo[a:b] for a, b in passaggi_fedeli(["il parco si allaga"], testo, [testo.index("ci vorrebbero")])],
                         ["il parco si allaga", "ci vorrebbero più tombini"])
        testo = "Secondo me nei parchi le panchine starebbero meglio verdi."
        self.assertEqual([testo[a:b] for a, b in passaggi_fedeli(["le panchine starebbero meglio verdi"], testo, [testo.index("parchi")])],
                         ["nei parchi le panchine starebbero meglio verdi"])

    def test_due_frasi_stanno_su_due_righe(self):
        self.assertEqual(self.mostra("Mio zio dice che i musei vanno chiusi. Per me ha torto.", "Mio zio dice che i musei vanno chiusi. Per me ha torto."),
                         ["Mio zio dice che i musei vanno chiusi", "Per me ha torto"])

    def test_due_pezzi_lontani_non_diventano_una_citazione(self):
        self.assertEqual(self.mostra("Per i musei, secondo me, ci vorrebbero più custodi.", "ci vorrebbero più custodi", "i musei"),
                         ["i musei", "ci vorrebbero più custodi"])

    def test_un_frammento_si_unisce_al_pezzo_a_cui_e_attaccato(self):
        self.assertEqual(self.mostra("Le ditte che sporcano dovrebbero pagare e chiudere.", "Le ditte che sporcano dovrebbero pagare", "chiudere"),
                         ["Le ditte che sporcano dovrebbero pagare e chiudere"])
        self.assertEqual(self.mostra("I musei sono chiusi la domenica e il biglietto costa troppo.", "I musei sono chiusi la domenica",
                                     "il biglietto costa troppo"), ["I musei sono chiusi la domenica", "il biglietto costa troppo"])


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

    def test_cifre_e_categorie_vengono_dalle_opinioni(self):
        voci = "Aspettiamo due anni. Vorrei musei per gli anziani."
        self.assertEqual(cose_inventate("Chi aspetta più di 2 anni ha la precedenza, anziani compresi.", voci), [])
        self.assertEqual(cose_inventate("Se sei in attesa, i termini sono stabiliti dalla legge.", voci), [])   # "sei" verbo
        for testo, quali in (("La visita arriva entro sei mesi.", "(6)"), ("Entro trenta giorni.", "(30)"), ("Vale per tutti gli italiani.", "(italiani)")):
            difetti = cose_inventate(testo, voci)
            self.assertEqual(len(difetti), 1, testo)
            self.assertIn(quali, difetti[0])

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

    def test_il_numero_e_i_nomi_inventati_non_si_ripetono(self):
        for grezzo, pulito in (("L'articolo 40 del Codice Costituzionale regola il diritto di sciopero.", "L'articolo regola il diritto di sciopero."),
                               ("L'articolo 36 del comma 3 garantisce il riposo settimanale", "L'articolo garantisce il riposo settimanale."),
                               ("Il comma 1 dell'articolo 9 tutela la cultura", "L'articolo tutela la cultura."),
                               ("L'articolo protegge gli animali.", "L'articolo protegge gli animali.")):
            self.assertEqual(pulisci_motivo(grezzo), pulito)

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
        self.assertEqual(articoli_giusti("Regole sui scioperi, il stipendio, I studenti, al zoo, dubbi sui regole, i due sindacati, gli stage"),
                         "Regole sugli scioperi, lo stipendio, Gli studenti, allo zoo, dubbi sulle regole, i due sindacati, gli stage")

    def test_una_proposta_che_fa_proprio_la_cosa_rifiutata_si_riconosce(self):
        self.assertEqual(che_cosa_rifiuta("Trova ingiusto che chi ha il giardino paghi di più."), "chi ha il giardino paghi di più")
        self.assertEqual(che_cosa_rifiuta("Non vuole chiudere i musei."), "chiudere i musei")
        self.assertEqual(che_cosa_rifiuta("Vuole chiudere i musei."), "")
        for rifiutato, conseguenza, contro in (
            ("chi ha il giardino paghi di più l'acqua", "chi ha il giardino pagherebbe di più l'acqua", True),
            ("chi ha lo yacht non paghi il porto", "chi ha lo yacht pagherebbe il porto", False),
            ("i musei siano chiusi la domenica", "i musei sarebbero aperti la domenica", False),
            ("i musei siano chiusi", "i musei sarebbero chiusi", True),
            ("", "i musei sarebbero chiusi", False)):
            self.assertEqual(succede_proprio_quello(rifiutato, conseguenza), contro, conseguenza)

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
            self.assertTrue(controlla_bozza(effetto, regola, self.OPINIONE)[1])   # il motivo torna al modello

    def test_una_precedenza_per_origine_si_vede_dalle_parole(self):
        for testo, esclude in (("Gli italiani avrebbero priorità nelle richieste per le case popolari.", True), ("Gli stranieri non avrebbero la casa popolare.", True),
                               ("Il posto al nido andrebbe prima a chi è nato in Italia.", True), ("Le case andrebbero prima a chi ha più bisogno.", False),
                               ("Gli stipendi dei politici sarebbero ridotti.", False), ("Gli stranieri avrebbero le stesse cure di tutti.", False)):
            self.assertEqual(preferisce_per_origine(testo), esclude, testo)

    def test_se_finisce_cio_di_cui_si_lamenta_la_proposta_va_bene(self):
        for tesi, conseguenza, finisce in (
            ("Dice che lo stipendio dei politici è troppo elevato.", "lo stipendio dei politici non sarebbe più elevato", True),
            ("Dice che i treni sono sempre in ritardo.", "i treni non sarebbero più in ritardo", True),
            ("Dice che i musei gratis sono una bella cosa.", "i musei non sarebbero più gratis", False),
            ("Dice che i treni sono sempre in ritardo.", "i treni sarebbero ancora in ritardo", False),
            ("Dice che i treni sono sempre in ritardo.", "i musei non sarebbero più chiusi", False),
            ("Vuole i musei gratis.", "i musei non sarebbero più gratis", False), (None, "i musei non sarebbero più gratis", False)):
            self.assertEqual(finisce_la_lamentela(tesi, conseguenza), finisce, (tesi, conseguenza))

    def test_chi_rifiuta_qualcosa_ha_una_proposta_nella_sua_direzione(self):
        for tesi, effetto in (
            ("Non crede che la leva obbligatoria vada rimessa.", "Non dovrebbe succedere che la leva obbligatoria sia rimessa."),
            ("Trova ingiusto che chi guadagna di più paghi più tasse.", "Non dovrebbe succedere che chi guadagna di più paghi più tasse."),
            ("Non vuole che i musei siano chiusi.", "Non dovrebbe succedere che i musei siano chiusi."),
            ("Non crede che serva un divieto.", None), ("Non vuole chiudere i musei.", None), ("Dice che i musei sono chiusi.", None), (None, None)):
            self.assertEqual((bozza_dal_rifiuto(tesi) or {}).get("effetto"), effetto, tesi)

    def test_la_proposta_di_riserva_rispetta_le_stesse_regole(self):
        for titolo in ("stipendio elevato dei politici", "", "  «musei chiusi».  ", "l'ospedale", " ".join(["parola"] * 30), None):
            for per_tutti in (False, True):
                riserva = bozza_di_riserva(titolo, per_tutti)
                self.assertEqual(controlla_bozza(riserva["effetto"], riserva["regola"]), (riserva, ""))
        self.assertIn("«stipendio elevato dei politici»", bozza_di_riserva("stipendio elevato dei politici")["effetto"])
        self.assertNotIn("italiani", " ".join(bozza_di_riserva("case prima agli italiani", per_tutti=True).values()))


if __name__ == "__main__":
    unittest.main()
