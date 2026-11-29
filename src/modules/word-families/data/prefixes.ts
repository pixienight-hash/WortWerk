export interface PrefixInfo {
  label: string;
  meaning: string;
}

export const PREFIX_MEANINGS: Record<string, PrefixInfo> = {
  "-": {
    label: "Βασική μορφή",
    meaning: "Η αμετάβλητη σημασία της ρίζας, χωρίς πρόθεμα.",
  },
  "be-": {
    label: "be-",
    meaning:
      "Συχνά κάνει ένα ρήμα μεταβατικό (με άμεσο αντικείμενο) και στρέφει τη δράση κατευθείαν σε κάτι/κάποιον — π.χ. suchen → besuchen (όχι απλώς 'ψάχνω', αλλά στοχευμένα 'επισκέπτομαι').",
  },
  "ent-": {
    label: "ent-",
    meaning:
      "Δηλώνει απομάκρυνση, αποχωρισμό ή το αντίθετο — κάτι φεύγει, εξαφανίζεται ή αναιρείται (entschließen = αποφασίζω, entkommen = ξεφεύγω).",
  },
  "er-": {
    label: "er-",
    meaning:
      "Δείχνει την επίτευξη ενός αποτελέσματος ή την ολοκλήρωση μιας διαδικασίας — συχνά 'φέρνω κάτι επιτυχώς σε πέρας' (erreichen = πετυχαίνω, erfahren = μαθαίνω).",
  },
  "ge-": {
    label: "ge-",
    meaning:
      "Συχνά έχει συλλογική ή περιληπτική σημασία, ή είναι καθαρά γραμματικό (Partizip II).",
  },
  "ver-": {
    label: "ver-",
    meaning:
      "Πολύ ευέλικτο πρόθεμα: μπορεί να εκφράζει αλλαγή κατάστασης, κάτι λάθος/χαμένο, ή μια πλήρη ολοκλήρωση της δράσης (verschließen = κλείνω εντελώς, versuchen = δοκιμάζω).",
  },
  "zer-": {
    label: "zer-",
    meaning:
      "Δηλώνει καταστροφή ή διάλυση — κάτι χαλάει ή διασπάται σε κομμάτια (zerstören = καταστρέφω, zerreißen = σκίζω).",
  },
  "an-": {
    label: "an-",
    meaning:
      "Δηλώνει προσέγγιση, επαφή ή την έναρξη μιας δράσης (ankommen = φτάνω, anschließen = συνδέω).",
  },
  "auf-": {
    label: "auf-",
    meaning:
      "Κίνηση προς τα πάνω, άνοιγμα, ή η αρχή μιας διαδικασίας (aufgehen = ανατέλλω, aufschließen = ξεκλειδώνω).",
  },
  "aus-": {
    label: "aus-",
    meaning:
      "Κίνηση προς τα έξω ή η πλήρης ολοκλήρωση μιας δράσης (ausschließen = αποκλείω, aussuchen = διαλέγω).",
  },
  "ein-": {
    label: "ein-",
    meaning:
      "Κίνηση προς τα μέσα ή το κλείσιμο/περιορισμός κάτι μέσα σε κάτι άλλο (einschließen = συμπεριλαμβάνω, einsteigen = επιβιβάζομαι).",
  },
  "mit-": {
    label: "mit-",
    meaning:
      "Συμμετοχή, κοινή δράση με άλλους (mitkommen = έρχομαι μαζί, mitmachen = συμμετέχω).",
  },
  "nach-": {
    label: "nach-",
    meaning:
      "Χρονική ή χωρική ακολουθία — κάτι συμβαίνει μετά ή ύστερα (nachdenken = σκέφτομαι προσεκτικά, nachgehen = ακολουθώ).",
  },
  "vor-": {
    label: "vor-",
    meaning:
      "Χωρικά ή χρονικά 'μπροστά' — συχνά με την έννοια του να προτείνεις ή να παρουσιάζεις κάτι (vorschlagen = προτείνω, vorstellen = συστήνω).",
  },
  "zu-": {
    label: "zu-",
    meaning:
      "Κατεύθυνση προς κάτι, συχνά αύξηση ή προσθήκη (zunehmen = αυξάνομαι, zuschließen = κλειδώνω).",
  },
  "ab-": {
    label: "ab-",
    meaning:
      "Απομάκρυνση, μείωση, ή η ολοκλήρωση μιας διαδικασίας (abnehmen = αδυνατίζω, abschließen = ολοκληρώνω).",
  },
  "um-": {
    label: "um-",
    meaning:
      "Αλλαγή κατεύθυνσης, μορφής ή κατάστασης — κάτι 'αναδιαμορφώνεται' (umsteigen = αλλάζω μέσο, umziehen = μετακομίζω).",
  },
  "unter-": {
    label: "unter-",
    meaning:
      "Χωρικά 'από κάτω', ή μια διεξοδική, προσεκτική εξέταση (untergehen = βυθίζομαι/δύω, untersuchen = εξετάζω).",
  },
  "über-": {
    label: "über-",
    meaning:
      "Χωρικά 'από πάνω', υπερβολή, ή η ανάληψη κάτι (übernehmen = αναλαμβάνω, überzeugen = πείθω).",
  },
  "durch-": {
    label: "durch-",
    meaning:
      "Κίνηση 'από την αρχή ως το τέλος', ή διεξοδική πληρότητα (durchlesen = διαβάζω ολόκληρο, durchführen = διεξάγω).",
  },
  "wider-": {
    label: "wider-",
    meaning:
      "Δηλώνει αντίσταση ή αντίθεση (widersprechen = αντιμιλάω, widerstehen = αντιστέκομαι).",
  },
  "wieder-": {
    label: "wieder-",
    meaning: "Επανάληψη μιας δράσης (wiederholen = επαναλαμβάνω, wiedersehen = ξανασυναντώ).",
  },
  "teil-": {
    label: "teil-",
    meaning: "Μερική συμμετοχή σε κάτι (teilnehmen = συμμετέχω).",
  },
  "weg-": {
    label: "weg-",
    meaning:
      "Κίνηση μακριά, απομάκρυνση από τον τρέχοντα τόπο (weggehen = φεύγω, wegnehmen = αφαιρώ).",
  },
};

export const PREFIX_MEANINGS_EN: Record<string, PrefixInfo> = {
  "-": {
    label: "Base form",
    meaning: "The unchanged meaning of the root, without a prefix.",
  },
  "be-": {
    label: "be-",
    meaning:
      "Often makes a verb transitive (taking a direct object) and directs the action straight at something/someone — e.g. suchen → besuchen (to visit).",
  },
  "ent-": {
    label: "ent-",
    meaning:
      "Indicates removal, separation, or reversal — something leaves, disappears, or is undone (entschließen = decide, entkommen = escape).",
  },
  "er-": {
    label: "er-",
    meaning:
      "Shows achieving a result or completing a process — bringing something to a successful outcome (erreichen = achieve, erfahren = learn/find out).",
  },
  "ge-": {
    label: "ge-",
    meaning: "Often has a collective or summarizing meaning, or is purely grammatical (Partizip II).",
  },
  "ver-": {
    label: "ver-",
    meaning:
      "Very versatile prefix: can express a change of state, a mistake/loss, or complete fulfillment of an action (verschließen = lock completely, versuchen = try).",
  },
  "zer-": {
    label: "zer-",
    meaning:
      "Indicates destruction or breaking apart — something breaks into pieces (zerstören = destroy, zerreißen = tear apart).",
  },
  "an-": {
    label: "an-",
    meaning:
      "Indicates approach, contact, or the start of an action (ankommen = arrive, anschließen = connect).",
  },
  "auf-": {
    label: "auf-",
    meaning:
      "Upward movement, opening, or the start of a process (aufgehen = rise, aufschließen = unlock).",
  },
  "aus-": {
    label: "aus-",
    meaning:
      "Outward movement or full completion of an action (ausschließen = exclude, aussuchen = choose).",
  },
  "ein-": {
    label: "ein-",
    meaning:
      "Inward movement or enclosing/including something inside another (einschließen = include, einsteigen = board/get in).",
  },
  "mit-": {
    label: "mit-",
    meaning: "Participation, shared action with others (mitkommen = come along, mitmachen = take part).",
  },
  "nach-": {
    label: "nach-",
    meaning:
      "Temporal or spatial sequence — something happens after or follows (nachdenken = think over, nachgehen = follow/pursue).",
  },
  "vor-": {
    label: "vor-",
    meaning:
      "Spatially or temporally 'in front' — often suggesting or presenting something (vorschlagen = suggest, vorstellen = introduce).",
  },
  "zu-": {
    label: "zu-",
    meaning:
      "Direction toward something, often increase or addition (zunehmen = increase, zuschließen = lock).",
  },
  "ab-": {
    label: "ab-",
    meaning:
      "Movement away, reduction, or completion of a process (abnehmen = decrease/lose weight, abschließen = conclude).",
  },
  "um-": {
    label: "um-",
    meaning:
      "Change of direction, form, or state — reshaping or switching (umsteigen = transfer, umziehen = move house).",
  },
  "unter-": {
    label: "unter-",
    meaning:
      "Spatially 'underneath', or thorough, careful examination (untergehen = sink/set, untersuchen = examine).",
  },
  "über-": {
    label: "über-",
    meaning:
      "Spatially 'over', excess, or taking something on (übernehmen = take over, überzeugen = convince).",
  },
  "durch-": {
    label: "durch-",
    meaning:
      "Movement 'from start to finish', or thorough completeness (durchlesen = read through, durchführen = carry out).",
  },
  "wider-": {
    label: "wider-",
    meaning:
      "Indicates resistance or opposition (widersprechen = contradict, widerstehen = resist).",
  },
  "wieder-": {
    label: "wieder-",
    meaning: "Repetition of an action (wiederholen = repeat, wiedersehen = see again).",
  },
  "teil-": {
    label: "teil-",
    meaning: "Partial participation in something (teilnehmen = participate).",
  },
  "weg-": {
    label: "weg-",
    meaning: "Movement away from the current place (weggehen = leave, wegnehmen = take away).",
  },
};
